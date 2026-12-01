import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import type { Album, AudioFormat, PageId, PlaybackSettings, RepeatMode, Song } from '../types/music';
import { DEFAULT_USER_PREFERENCES } from '../services/mockUsers';
import { createAlbumCoverSvg, DEFAULT_SINGLE_COVER } from '../utils/artwork';
import { ApiError, apiRequest } from '../services/api';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';

interface ServerAlbumDto {
  id: string;
  name: string;
  description: string;
  coverPath: string | null;
  accentColor: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServerSongDto {
  id: string;
  title: string;
  artist: string;
  albumId: string | null;
  ownerId: string;
  duration: number;
  format: AudioFormat;
  fileName: string;
  fileSize: number;
  coverUrl?: string | null;
  hasManualCover?: boolean;
  hasEmbeddedCover?: boolean;
  playCount: number;
  lastPlayedAt: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  createdAt: string;
}

const ARTWORK_STYLES = ['prism', 'waves', 'vinyl', 'eclipse', 'aurora', 'grid'] as const;

function buildAlbumFallbackCover(album: ServerAlbumDto, idx: number): string {
  if (album.coverPath) return album.coverPath;
  const accent = album.accentColor || '#1DB954';
  return createAlbumCoverSvg({
    title: album.name,
    subtitle: 'MY MUSIC',
    from: '#18181b',
    via: accent,
    to: '#09090b',
    style: ARTWORK_STYLES[idx % ARTWORK_STYLES.length],
  });
}

function mapServerAlbum(dto: ServerAlbumDto, idx: number): Album {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description ?? '',
    coverUrl: buildAlbumFallbackCover(dto, idx),
    accentColor: dto.accentColor || '#1DB954',
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

function mapServerSong(dto: ServerSongDto, albumMap: Map<string, Album>): Song {
  const album = dto.albumId ? albumMap.get(dto.albumId) : undefined;
  return {
    id: dto.id,
    title: dto.title,
    artist: dto.artist,
    albumId: dto.albumId,
    duration: dto.duration,
    format: dto.format,
    fileSize: dto.fileSize,
    fileName: dto.fileName || `${dto.title}.${dto.format.toLowerCase()}`,
    coverUrl: dto.coverUrl || album?.coverUrl || DEFAULT_SINGLE_COVER,
    addedAt: dto.createdAt,
    lastPlayedAt: dto.lastPlayedAt ?? undefined,
    playCount: dto.playCount,
    isDeleted: dto.isDeleted,
    deletedAt: dto.deletedAt,
  };
}

export interface CreateAlbumInput {
  name: string;
  description: string;
  coverUrl: string;
  accentColor?: string;
}

export interface UpdateSongInput {
  title: string;
  artist: string;
  albumId: string | null;
}

export interface MusicContextValue {
  // Navigation
  activePage: PageId;
  selectedAlbumId: string | null;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  navigateTo: (page: PageId) => void;
  openAlbum: (albumId: string) => void;

  // Library Data (PostgreSQL via REST API)
  isLibraryLoading: boolean;
  albums: Album[];
  allSongs: Song[];
  songs: Song[];
  deletedSongs: Song[];
  likedSongIds: string[];
  toggleLikeSong: (songId: string) => void;
  getAlbumById: (albumId: string | null) => Album | undefined;
  getSongsByAlbum: (albumId: string) => Song[];
  createAlbum: (input: CreateAlbumInput) => Promise<Album | null>;
  updateAlbum: (albumId: string, input: Partial<CreateAlbumInput>) => Promise<void>;
  deleteAlbum: (albumId: string) => Promise<void>;
  updateSong: (songId: string, input: UpdateSongInput) => Promise<void>;
  moveSongToAlbum: (songId: string, albumId: string | null) => Promise<void>;
  deleteSong: (songId: string) => Promise<void>;
  registerUploadedSong: (dto: ServerSongDto) => void;
  addMockSongsToSession: (newSongs: Song[]) => Promise<void>;

  // Admin Controls
  restoreSong: (songId: string) => Promise<void>;
  restoreAllDeletedSongs: () => Promise<void>;
  permanentlyDeleteSong: (songId: string) => Promise<void>;
  emptyTrash: () => Promise<void>;

  // Player State (Simulated in Phase 2; real streaming in Phase 4)
  currentSong: Song | null;
  isPlaying: boolean;
  currentTime: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  queue: Song[];
  isQueueOpen: boolean;
  setIsQueueOpen: (open: boolean) => void;
  isMobilePlayerOpen: boolean;
  setIsMobilePlayerOpen: (open: boolean) => void;
  playSong: (songId: string, customQueueIds?: string[]) => void;
  playAlbum: (albumId: string, shuffle?: boolean) => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (songId: string) => void;
  removeFromQueue: (songId: string) => void;

  // Per-user Playback Settings
  playbackSettings: PlaybackSettings;
  updatePlaybackSettings: (partial: Partial<PlaybackSettings>) => void;
}

export const MusicContext = createContext<MusicContextValue | null>(null);

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const { currentUser, isAuthenticated, isAdmin, updateUserPlaybackSettings } = useAuth();
  const userId = currentUser?.id ?? 'anonymous';

  // Navigation
  const [activePage, setActivePage] = useState<PageId>('home');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  // Library Data from PostgreSQL API
  const [isLibraryLoading, setIsLibraryLoading] = useState(false);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [likedSongIds, setLikedSongIds] = useState<string[]>([]);

  const songs = useMemo(() => allSongs.filter((s) => !s.isDeleted), [allSongs]);
  const deletedSongs = useMemo(
    () =>
      allSongs
        .filter((s) => Boolean(s.isDeleted))
        .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '')),
    [allSongs]
  );

  // Player (Simulated)
  const [currentSongId, setCurrentSongId] = useState<string | null>(null);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolumeState] = useState(0.75);
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isMobilePlayerOpen, setIsMobilePlayerOpen] = useState(false);

  const loadLibrary = useCallback(async () => {
    if (!isAuthenticated) {
      setAlbums([]);
      setAllSongs([]);
      setQueueIds([]);
      setCurrentSongId(null);
      return;
    }

    setIsLibraryLoading(true);
    try {
      const [albumDtos, songDtos] = await Promise.all([
        apiRequest<ServerAlbumDto[]>('/albums?limit=100'),
        apiRequest<ServerSongDto[]>(
          isAdmin ? '/songs?limit=100&includeDeleted=true' : '/songs?limit=100'
        ),
      ]);

      const mappedAlbums = albumDtos.map(mapServerAlbum);
      const albumMap = new Map(mappedAlbums.map((a) => [a.id, a]));
      const mappedSongs = songDtos.map((dto) => mapServerSong(dto, albumMap));

      setAlbums(mappedAlbums);
      setAllSongs(mappedSongs);

      const visibleIds = mappedSongs.filter((s) => !s.isDeleted).map((s) => s.id);
      setQueueIds(visibleIds);
      setCurrentSongId((prev) => (prev && visibleIds.includes(prev) ? prev : visibleIds[0] ?? null));
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Không thể tải thư viện nhạc',
        message: err instanceof ApiError ? err.message : 'Vui lòng kiểm tra kết nối máy chủ.',
      });
    } finally {
      setIsLibraryLoading(false);
    }
  }, [isAdmin, isAuthenticated, showToast]);

  // Reload library whenever authenticated user changes
  useEffect(() => {
    setIsPlaying(false);
    setActivePage('home');
    setSelectedAlbumId(null);
    setGlobalSearchQuery('');
    setIsQueueOpen(false);
    setIsMobilePlayerOpen(false);
    setCurrentTime(0);
    setLikedSongIds([]);
    void loadLibrary();
  }, [userId, isAuthenticated, loadLibrary]);

  const playbackSettings: PlaybackSettings =
    currentUser?.preferences.playbackSettings ?? DEFAULT_USER_PREFERENCES.playbackSettings;

  const updatePlaybackSettings = useCallback(
    (partial: Partial<PlaybackSettings>) => {
      void updateUserPlaybackSettings(partial);
    },
    [updateUserPlaybackSettings]
  );

  const navigateTo = useCallback((page: PageId) => {
    setActivePage(page);
    if (page !== 'album-detail') {
      setSelectedAlbumId(null);
    }
  }, []);

  const openAlbum = useCallback((albumId: string) => {
    setSelectedAlbumId(albumId);
    setActivePage('album-detail');
  }, []);

  const getAlbumById = useCallback(
    (albumId: string | null) => {
      if (!albumId) return undefined;
      return albums.find((a) => a.id === albumId);
    },
    [albums]
  );

  const getSongsByAlbum = useCallback(
    (albumId: string) => songs.filter((s) => s.albumId === albumId),
    [songs]
  );

  const toggleLikeSong = useCallback((songId: string) => {
    setLikedSongIds((prev) =>
      prev.includes(songId) ? prev.filter((id) => id !== songId) : [...prev, songId]
    );
  }, []);

  const createAlbum = useCallback(
    async (input: CreateAlbumInput): Promise<Album | null> => {
      try {
        const created = await apiRequest<ServerAlbumDto>('/albums', {
          method: 'POST',
          body: {
            name: input.name.trim(),
            description: input.description.trim(),
            coverPath: input.coverUrl,
            accentColor: input.accentColor ?? currentUser?.preferences.accentColor ?? '#1DB954',
          },
        });
        const mapped = mapServerAlbum(created, albums.length);
        setAlbums((prev) => [mapped, ...prev]);
        showToast({
          type: 'success',
          title: `Đã tạo album "${mapped.name}"`,
          message: 'Đã lưu vào cơ sở dữ liệu PostgreSQL.',
        });
        return mapped;
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể tạo album',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
        return null;
      }
    },
    [albums.length, currentUser?.preferences.accentColor, showToast]
  );

  const updateAlbum = useCallback(
    async (albumId: string, input: Partial<CreateAlbumInput>) => {
      try {
        const updated = await apiRequest<ServerAlbumDto>(`/albums/${albumId}`, {
          method: 'PATCH',
          body: {
            ...(input.name !== undefined ? { name: input.name.trim() } : {}),
            ...(input.description !== undefined ? { description: input.description.trim() } : {}),
            ...(input.coverUrl !== undefined ? { coverPath: input.coverUrl } : {}),
            ...(input.accentColor !== undefined ? { accentColor: input.accentColor } : {}),
          },
        });
        const mapped = mapServerAlbum(updated, 0);
        setAlbums((prev) => prev.map((a) => (a.id === albumId ? mapped : a)));
        if (input.coverUrl) {
          setAllSongs((prev) =>
            prev.map((s) => (s.albumId === albumId ? { ...s, coverUrl: mapped.coverUrl } : s))
          );
        }
        showToast({
          type: 'success',
          title: 'Đã cập nhật album',
          message: 'Thay đổi đã được lưu vào PostgreSQL.',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể cập nhật album',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [showToast]
  );

  const deleteAlbum = useCallback(
    async (albumId: string) => {
      try {
        const target = albums.find((a) => a.id === albumId);
        await apiRequest(`/albums/${albumId}`, { method: 'DELETE' });
        setAlbums((prev) => prev.filter((a) => a.id !== albumId));
        setAllSongs((prev) =>
          prev.map((s) =>
            s.albumId === albumId ? { ...s, albumId: null, coverUrl: DEFAULT_SINGLE_COVER } : s
          )
        );
        if (selectedAlbumId === albumId) {
          setSelectedAlbumId(null);
          setActivePage('albums');
        }
        showToast({
          type: 'info',
          title: `Đã xóa album "${target?.name ?? ''}"`,
          message: 'Các bài hát vẫn được giữ nguyên (chuyển sang Chưa có album).',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể xóa album',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [albums, selectedAlbumId, showToast]
  );

  const updateSong = useCallback(
    async (songId: string, input: UpdateSongInput) => {
      try {
        const updated = await apiRequest<ServerSongDto>(`/songs/${songId}`, {
          method: 'PATCH',
          body: {
            title: input.title.trim(),
            artist: input.artist.trim(),
            albumId: input.albumId,
          },
        });
        const albumMap = new Map(albums.map((a) => [a.id, a]));
        const mapped = mapServerSong(updated, albumMap);
        setAllSongs((prev) => prev.map((s) => (s.id === songId ? mapped : s)));
        showToast({
          type: 'success',
          title: 'Đã cập nhật bài hát',
          message: `"${mapped.title}" đã được lưu vào PostgreSQL.`,
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể cập nhật bài hát',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [albums, showToast]
  );

  const moveSongToAlbum = useCallback(
    async (songId: string, albumId: string | null) => {
      try {
        const updated = await apiRequest<ServerSongDto>(`/songs/${songId}`, {
          method: 'PATCH',
          body: { albumId },
        });
        const albumMap = new Map(albums.map((a) => [a.id, a]));
        const mapped = mapServerSong(updated, albumMap);
        setAllSongs((prev) => prev.map((s) => (s.id === songId ? mapped : s)));
        const targetAlbum = albumId ? albumMap.get(albumId) : undefined;
        showToast({
          type: 'success',
          title: targetAlbum
            ? `Đã chuyển vào album "${targetAlbum.name}"`
            : 'Đã gỡ bài hát khỏi album',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể chuyển album',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [albums, showToast]
  );

  const deleteSong = useCallback(
    async (songId: string) => {
      try {
        const target = allSongs.find((s) => s.id === songId);
        await apiRequest(`/songs/${songId}`, { method: 'DELETE' });
        const now = new Date().toISOString();
        setAllSongs((prev) =>
          prev.map((s) => (s.id === songId ? { ...s, isDeleted: true, deletedAt: now } : s))
        );
        setQueueIds((prev) => prev.filter((id) => id !== songId));
        if (currentSongId === songId) {
          setIsPlaying(false);
          setCurrentTime(0);
          setCurrentSongId(null);
        }
        showToast({
          type: 'info',
          title: `Đã ẩn bài hát "${target?.title ?? 'bài hát'}"`,
          message: 'Bài hát đã chuyển vào Thùng rác Admin.',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể ẩn bài hát',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [allSongs, currentSongId, showToast]
  );

  const restoreSong = useCallback(
    async (songId: string) => {
      try {
        const restored = await apiRequest<ServerSongDto>(`/songs/${songId}/restore`, {
          method: 'POST',
        });
        const albumMap = new Map(albums.map((a) => [a.id, a]));
        const mapped = mapServerSong(restored, albumMap);
        setAllSongs((prev) => prev.map((s) => (s.id === songId ? mapped : s)));
        showToast({
          type: 'success',
          title: `Đã khôi phục "${mapped.title}"`,
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể khôi phục bài hát',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [albums, showToast]
  );

  const restoreAllDeletedSongs = useCallback(async () => {
    for (const s of deletedSongs) {
      await restoreSong(s.id);
    }
  }, [deletedSongs, restoreSong]);

  const permanentlyDeleteSong = useCallback(
    async (songId: string) => {
      try {
        const target = allSongs.find((s) => s.id === songId);
        await apiRequest(`/songs/${songId}?permanent=true`, { method: 'DELETE' });
        setAllSongs((prev) => prev.filter((s) => s.id !== songId));
        setQueueIds((prev) => prev.filter((id) => id !== songId));
        if (currentSongId === songId) {
          setIsPlaying(false);
          setCurrentTime(0);
          setCurrentSongId(null);
        }
        showToast({
          type: 'warning',
          title: `Đã xóa vĩnh viễn "${target?.title ?? 'bài hát'}"`,
          message: 'Bản ghi đã bị xóa khỏi PostgreSQL.',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể xóa vĩnh viễn',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [allSongs, currentSongId, showToast]
  );

  const emptyTrash = useCallback(async () => {
    for (const s of deletedSongs) {
      await permanentlyDeleteSong(s.id);
    }
  }, [deletedSongs, permanentlyDeleteSong]);

  const registerUploadedSong = useCallback(
    (dto: ServerSongDto) => {
      const albumMap = new Map(albums.map((a) => [a.id, a]));
      const mapped = mapServerSong(dto, albumMap);
      setAllSongs((prev) => [mapped, ...prev.filter((s) => s.id !== mapped.id)]);
      setQueueIds((prev) => [mapped.id, ...prev.filter((id) => id !== mapped.id)]);
    },
    [albums]
  );

  // Phase 2 fallback helper (kept for compatibility)
  const addMockSongsToSession = useCallback(
    async (newSongs: Song[]) => {
      const albumMap = new Map(albums.map((a) => [a.id, a]));
      const createdList: Song[] = [];
      for (const s of newSongs) {
        try {
          const created = await apiRequest<ServerSongDto>('/songs', {
            method: 'POST',
            body: {
              title: s.title,
              artist: s.artist,
              albumId: s.albumId,
              duration: s.duration,
              format: s.format,
              fileName: s.fileName,
              fileSize: s.fileSize,
              coverPath: s.coverUrl,
            },
          });
          createdList.push(mapServerSong(created, albumMap));
        } catch {
          // Skip individual failures
        }
      }
      if (createdList.length > 0) {
        setAllSongs((prev) => [...createdList, ...prev]);
        setQueueIds((prev) => [...createdList.map((s) => s.id), ...prev]);
      }
    },
    [albums]
  );

  const currentSong = useMemo(
    () => songs.find((s) => s.id === currentSongId) ?? null,
    [songs, currentSongId]
  );

  const queue = useMemo(() => {
    const map = new Map(songs.map((s) => [s.id, s]));
    return queueIds.map((id) => map.get(id)).filter((s): s is Song => Boolean(s));
  }, [songs, queueIds]);

  const playSong = useCallback(
    (songId: string, customQueueIds?: string[]) => {
      if (customQueueIds && customQueueIds.length > 0) {
        setQueueIds(customQueueIds);
      } else if (!queueIds.includes(songId)) {
        setQueueIds((prev) => [songId, ...prev]);
      }
      if (currentSongId === songId) {
        setIsPlaying(true);
        return;
      }
      setCurrentSongId(songId);
      setCurrentTime(0);
      setIsPlaying(true);
    },
    [currentSongId, queueIds]
  );

  const playAlbum = useCallback(
    (albumId: string, shuffle = false) => {
      const albumSongs = songs.filter((s) => s.albumId === albumId);
      if (albumSongs.length === 0) {
        showToast({
          type: 'warning',
          title: 'Album chưa có bài hát',
          message: 'Hãy thêm bài hát vào album này để phát.',
        });
        return;
      }
      const ids = albumSongs.map((s) => s.id);
      const ordered = shuffle ? [...ids].sort(() => Math.random() - 0.5) : ids;
      setIsShuffle(shuffle);
      setQueueIds(ordered);
      setCurrentSongId(ordered[0]);
      setCurrentTime(0);
      setIsPlaying(true);
    },
    [showToast, songs]
  );

  const togglePlay = useCallback(() => {
    if (!currentSong && songs.length > 0) {
      playSong(songs[0].id);
      return;
    }
    setIsPlaying((prev) => !prev);
  }, [currentSong, playSong, songs]);

  const nextTrack = useCallback(() => {
    if (queue.length === 0) return;
    const idx = queue.findIndex((s) => s.id === currentSongId);
    if (isShuffle && queue.length > 1) {
      let randIdx = Math.floor(Math.random() * queue.length);
      if (randIdx === idx) {
        randIdx = (idx + 1) % queue.length;
      }
      const next = queue[randIdx];
      setCurrentSongId(next.id);
      setCurrentTime(0);
      setIsPlaying(true);
      return;
    }

    if (idx === -1 || idx + 1 >= queue.length) {
      if (repeatMode === 'all' || playbackSettings.autoPlay) {
        const first = queue[0];
        setCurrentSongId(first.id);
        setCurrentTime(0);
        setIsPlaying(true);
      } else {
        setIsPlaying(false);
        setCurrentTime(0);
      }
      return;
    }

    const next = queue[idx + 1];
    setCurrentSongId(next.id);
    setCurrentTime(0);
    setIsPlaying(true);
  }, [currentSongId, isShuffle, playbackSettings.autoPlay, queue, repeatMode]);

  const prevTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (currentTime > 3) {
      setCurrentTime(0);
      return;
    }
    const idx = queue.findIndex((s) => s.id === currentSongId);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    const prevSong = queue[prevIdx];
    setCurrentSongId(prevSong.id);
    setCurrentTime(0);
    setIsPlaying(true);
  }, [currentSongId, currentTime, queue]);

  const seekTo = useCallback(
    (seconds: number) => {
      if (!currentSong) return;
      const clamped = Math.max(0, Math.min(seconds, currentSong.duration));
      setCurrentTime(clamped);
    },
    [currentSong]
  );

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => setIsMuted((prev) => !prev), []);
  const toggleShuffle = useCallback(() => setIsShuffle((prev) => !prev), []);
  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const addToQueue = useCallback(
    (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      setQueueIds((prev) => (prev.includes(songId) ? prev : [...prev, songId]));
      showToast({
        type: 'info',
        title: 'Đã thêm vào hàng đợi',
        message: target ? `${target.title} — ${target.artist}` : undefined,
      });
    },
    [showToast, songs]
  );

  const removeFromQueue = useCallback((songId: string) => {
    setQueueIds((prev) => prev.filter((id) => id !== songId));
  }, []);

  // Simulated playback timer (real HTML5 Audio streaming in Phase 4)
  useEffect(() => {
    if (!isPlaying || !currentSong) return;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        if (prev + 1 >= currentSong.duration) {
          if (repeatMode === 'one') return 0;
          window.setTimeout(() => nextTrack(), 0);
          return currentSong.duration;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentSong, isPlaying, nextTrack, repeatMode]);

  const value: MusicContextValue = {
    activePage,
    selectedAlbumId,
    globalSearchQuery,
    setGlobalSearchQuery,
    navigateTo,
    openAlbum,
    isLibraryLoading,
    albums,
    allSongs,
    songs,
    deletedSongs,
    likedSongIds,
    toggleLikeSong,
    getAlbumById,
    getSongsByAlbum,
    createAlbum,
    updateAlbum,
    deleteAlbum,
    updateSong,
    moveSongToAlbum,
    deleteSong,
    registerUploadedSong,
    addMockSongsToSession,
    restoreSong,
    restoreAllDeletedSongs,
    permanentlyDeleteSong,
    emptyTrash,
    currentSong,
    isPlaying,
    currentTime,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    queue,
    isQueueOpen,
    setIsQueueOpen,
    isMobilePlayerOpen,
    setIsMobilePlayerOpen,
    playSong,
    playAlbum,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    addToQueue,
    removeFromQueue,
    playbackSettings,
    updatePlaybackSettings,
  };

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
}
