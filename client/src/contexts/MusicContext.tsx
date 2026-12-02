import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Album,
  AudioFormat,
  PageId,
  PlaybackRate,
  PlaybackSettings,
  RepeatMode,
  Song,
} from '../types/music';
import { DEFAULT_USER_PREFERENCES } from '../services/mockUsers';
import { createAlbumCoverSvg, DEFAULT_SINGLE_COVER } from '../utils/artwork';
import { ApiError, apiRequest } from '../services/api';
import { audioEngine } from '../services/audioEngine';
import {
  clearUpcomingQueue,
  insertPlayNext,
  reorderQueueIds,
  shuffleQueueKeepingCurrent,
} from '../utils/queueUtils';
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
  hasAudioFile?: boolean;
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
    hasAudioFile: Boolean(dto.hasAudioFile),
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

  // Real HTML5 Audio Player State (Phase 4)
  currentSong: Song | null;
  isPlaying: boolean;
  isBuffering: boolean;
  playbackError: string | null;
  currentTime: number;
  audioDuration: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  playbackRate: PlaybackRate;
  queue: Song[];
  isQueueOpen: boolean;
  setIsQueueOpen: (open: boolean) => void;
  isMobilePlayerOpen: boolean;
  setIsMobilePlayerOpen: (open: boolean) => void;
  playSong: (songId: string, customQueueIds?: string[]) => void;
  playAlbum: (albumId: string, shuffle?: boolean) => void;
  togglePlay: () => void;
  retryPlayback: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setPlaybackRate: (rate: PlaybackRate) => void;
  playNext: (songId: string) => void;
  addToQueue: (songId: string) => void;
  removeFromQueue: (songId: string) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;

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

  // Real HTML5 Audio Player & Queue State
  const [currentSongId, setCurrentSongId] = useState<string | null>(null);
  const [originalQueueIds, setOriginalQueueIds] = useState<string[]>([]);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [playbackRate, setPlaybackRateState] = useState<PlaybackRate>(1);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isMobilePlayerOpen, setIsMobilePlayerOpen] = useState(false);

  // Track whether playCount has been recorded for the current playback session of a song
  const playRecordedForSongRef = useRef<string | null>(null);
  const songsRef = useRef<Song[]>(songs);
  const currentSongRef = useRef<Song | null>(null);
  const repeatModeRef = useRef<RepeatMode>(repeatMode);
  const nextTrackRef = useRef<() => void>(() => {});

  const currentSong = useMemo(
    () => songs.find((s) => s.id === currentSongId) ?? null,
    [songs, currentSongId]
  );

  useEffect(() => {
    songsRef.current = songs;
    currentSongRef.current = currentSong;
    repeatModeRef.current = repeatMode;
  }, [songs, currentSong, repeatMode]);

  const queue = useMemo(() => {
    const map = new Map(songs.map((s) => [s.id, s]));
    return queueIds.map((id) => map.get(id)).filter((s): s is Song => Boolean(s));
  }, [songs, queueIds]);

  const loadLibrary = useCallback(async () => {
    if (!isAuthenticated) {
      audioEngine.stop();
      setAlbums([]);
      setAllSongs([]);
      setOriginalQueueIds([]);
      setQueueIds([]);
      setCurrentSongId(null);
      setIsPlaying(false);
      setIsBuffering(false);
      setPlaybackError(null);
      setCurrentTime(0);
      setAudioDuration(0);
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

      const visibleSongs = mappedSongs.filter((s) => !s.isDeleted);
      const visibleIds = visibleSongs.map((s) => s.id);
      setOriginalQueueIds(visibleIds);
      setQueueIds(visibleIds);

      // Default select first playable song (with real audio file) if available
      const firstPlayable = visibleSongs.find((s) => s.hasAudioFile) ?? visibleSongs[0] ?? null;
      setCurrentSongId((prev) =>
        prev && visibleIds.includes(prev) ? prev : firstPlayable?.id ?? null
      );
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
    audioEngine.stop();
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError(null);
    setActivePage('home');
    setSelectedAlbumId(null);
    setGlobalSearchQuery('');
    setIsQueueOpen(false);
    setIsMobilePlayerOpen(false);
    setCurrentTime(0);
    setAudioDuration(0);
    setLikedSongIds([]);
    playRecordedForSongRef.current = null;
    void loadLibrary();
  }, [userId, isAuthenticated, loadLibrary]);

  // Sync audio element volume, mute, playbackRate
  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    audioEngine.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    audioEngine.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  // Helper to start real HTML5 Audio playback for a given Song
  const startAudioForSong = useCallback(
    async (song: Song) => {
      setPlaybackError(null);
      playRecordedForSongRef.current = null;

      if (!song.hasAudioFile) {
        audioEngine.stop();
        setIsPlaying(false);
        setIsBuffering(false);
        setCurrentTime(0);
        setAudioDuration(song.duration);
        const msg =
          'Bài hát mẫu này chưa có file âm thanh vật lý. Hãy chọn bài đã tải lên (ví dụ album TIX3) hoặc tải nhạc lên ở mục Tải nhạc.';
        setPlaybackError(msg);
        showToast({ type: 'warning', title: 'Chưa có file âm thanh', message: msg });
        return;
      }

      const support = audioEngine.canPlayFormat(song.format);
      if (support === '') {
        audioEngine.stop();
        setIsPlaying(false);
        setIsBuffering(false);
        const msg = `Trình duyệt hiện tại không hỗ trợ giải mã định dạng ${song.format}.`;
        setPlaybackError(msg);
        showToast({ type: 'error', title: 'Định dạng không hỗ trợ', message: msg });
        return;
      }

      const streamUrl = `/api/songs/${song.id}/stream`;
      setIsBuffering(true);
      setCurrentTime(0);
      setAudioDuration(song.duration);
      audioEngine.loadSource(streamUrl);
      audioEngine.setVolume(volume);
      audioEngine.setMuted(isMuted);
      audioEngine.setPlaybackRate(playbackRate);

      try {
        await audioEngine.play();
        // Only mark playing AFTER play() promise resolves
        setIsPlaying(true);
        setIsBuffering(false);
      } catch (err: unknown) {
        setIsPlaying(false);
        setIsBuffering(false);
        const errName = (err as { name?: string })?.name;
        if (errName === 'NotAllowedError') {
          const msg = 'Trình duyệt chặn tự động phát. Hãy nhấn nút Phát để tiếp tục.';
          setPlaybackError(msg);
          showToast({ type: 'warning', title: 'Cần thao tác để phát', message: msg });
        } else if (errName === 'AbortError') {
          // User skipped rapidly during load — ignore gracefully
        } else {
          const msg = 'Không thể phát bài hát này. Kiểm tra kết nối mạng hoặc thử bài khác.';
          setPlaybackError(msg);
        }
      }
    },
    [isMuted, playbackRate, showToast, volume]
  );

  // Record playCount once playback crosses threshold (30s or 50% of short track)
  const maybeRecordPlayThreshold = useCallback((song: Song, elapsed: number, totalDur: number) => {
    if (playRecordedForSongRef.current === song.id) return;
    const effectiveDur = totalDur > 0 ? totalDur : song.duration;
    const threshold = effectiveDur > 0 ? Math.min(30, Math.max(3, Math.floor(effectiveDur * 0.5))) : 30;
    if (elapsed >= threshold) {
      playRecordedForSongRef.current = song.id;
      void apiRequest<ServerSongDto>(`/songs/${song.id}/play`, { method: 'POST' })
        .then((updated) => {
          setAllSongs((prev) =>
            prev.map((s) =>
              s.id === song.id
                ? {
                    ...s,
                    playCount: updated.playCount,
                    lastPlayedAt: updated.lastPlayedAt ?? s.lastPlayedAt,
                  }
                : s
            )
          );
        })
        .catch(() => {
          // Non-fatal metric error
        });
    }
  }, []);

  // Bind single shared HTMLAudioElement lifecycle events ONCE
  useEffect(() => {
    const el = audioEngine.getElement();

    const onTimeUpdate = () => {
      const t = el.currentTime || 0;
      setCurrentTime(t);
      const activeSong = currentSongRef.current;
      if (activeSong && !el.paused) {
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : activeSong.duration;
        maybeRecordPlayThreshold(activeSong, t, dur);
      }
    };

    const onLoadedMetadata = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setAudioDuration(el.duration);
      }
    };

    const onPlay = () => {
      setIsPlaying(true);
      setPlaybackError(null);
    };

    const onPause = () => {
      setIsPlaying(false);
    };

    const onWaiting = () => {
      setIsBuffering(true);
    };

    const onCanPlay = () => {
      setIsBuffering(false);
    };

    const onEnded = () => {
      setIsPlaying(false);
      if (repeatModeRef.current === 'one') {
        audioEngine.seek(0);
        void audioEngine.play().catch(() => {});
        return;
      }
      nextTrackRef.current();
    };

    const onError = () => {
      // Ignore error fired when stopping/clearing src intentionally
      if (!audioEngine.getCurrentSrc()) return;
      setIsPlaying(false);
      setIsBuffering(false);
      const code = el.error?.code;
      const msg =
        code === MediaError.MEDIA_ERR_DECODE
          ? 'File âm thanh bị lỗi hoặc trình duyệt không giải mã được.'
          : code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
            ? 'Không thể tải luồng âm thanh (file không tồn tại, phiên hết hạn hoặc định dạng không hỗ trợ).'
            : 'Mất kết nối khi phát nhạc. Vui lòng thử lại.';
      setPlaybackError(msg);
    };

    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('loadedmetadata', onLoadedMetadata);
    el.addEventListener('durationchange', onLoadedMetadata);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('waiting', onWaiting);
    el.addEventListener('canplay', onCanPlay);
    el.addEventListener('playing', onCanPlay);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);

    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('loadedmetadata', onLoadedMetadata);
      el.removeEventListener('durationchange', onLoadedMetadata);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('waiting', onWaiting);
      el.removeEventListener('canplay', onCanPlay);
      el.removeEventListener('playing', onCanPlay);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onError);
    };
  }, [maybeRecordPlayThreshold]);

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
        const updated = await apiRequest<ServerSongDto>(`/songs/${songId}/album`, {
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
        setOriginalQueueIds((prev) => prev.filter((id) => id !== songId));
        setQueueIds((prev) => prev.filter((id) => id !== songId));
        if (currentSongId === songId) {
          audioEngine.stop();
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
        showToast({ type: 'success', title: `Đã khôi phục "${mapped.title}"` });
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
        setOriginalQueueIds((prev) => prev.filter((id) => id !== songId));
        setQueueIds((prev) => prev.filter((id) => id !== songId));
        if (currentSongId === songId) {
          audioEngine.stop();
          setIsPlaying(false);
          setCurrentTime(0);
          setCurrentSongId(null);
        }
        showToast({
          type: 'warning',
          title: `Đã xóa vĩnh viễn "${target?.title ?? 'bài hát'}"`,
          message: 'Bản ghi và file vật lý đã bị xóa hoàn toàn.',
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
      setOriginalQueueIds((prev) => [mapped.id, ...prev.filter((id) => id !== mapped.id)]);
      setQueueIds((prev) => [mapped.id, ...prev.filter((id) => id !== mapped.id)]);
    },
    [albums]
  );

  const addMockSongsToSession = useCallback(async (_newSongs: Song[]) => {
    // Deprecated Phase 1 helper kept for interface compatibility
  }, []);

  // Playback Actions
  const playSong = useCallback(
    (songId: string, customQueueIds?: string[]) => {
      const target = songs.find((s) => s.id === songId);
      if (!target) return;

      if (customQueueIds && customQueueIds.length > 0) {
        setOriginalQueueIds(customQueueIds);
        setQueueIds(
          isShuffle ? shuffleQueueKeepingCurrent(customQueueIds, songId) : customQueueIds
        );
      } else if (!queueIds.includes(songId)) {
        setOriginalQueueIds((prev) => [songId, ...prev]);
        setQueueIds((prev) => [songId, ...prev]);
      }

      if (currentSongId === songId && audioEngine.getCurrentSrc() === `/api/songs/${songId}/stream`) {
        void audioEngine.play().catch(() => {});
        return;
      }

      setCurrentSongId(songId);
      void startAudioForSong(target);
    },
    [currentSongId, isShuffle, queueIds, songs, startAudioForSong]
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
      setOriginalQueueIds(ids);
      setIsShuffle(shuffle);
      const ordered = shuffle ? shuffleQueueKeepingCurrent(ids, null) : ids;
      setQueueIds(ordered);
      const firstSong = albumSongs.find((s) => s.id === ordered[0]) ?? albumSongs[0];
      setCurrentSongId(firstSong.id);
      void startAudioForSong(firstSong);
    },
    [showToast, songs, startAudioForSong]
  );

  const togglePlay = useCallback(() => {
    if (!currentSong) {
      const first = songs.find((s) => s.hasAudioFile) ?? songs[0];
      if (first) playSong(first.id);
      return;
    }

    const expectedSrc = `/api/songs/${currentSong.id}/stream`;
    if (audioEngine.getCurrentSrc() !== expectedSrc) {
      void startAudioForSong(currentSong);
      return;
    }

    if (isPlaying) {
      audioEngine.pause();
    } else {
      setPlaybackError(null);
      void audioEngine.play().catch((err: unknown) => {
        const msg =
          (err as { name?: string })?.name === 'NotAllowedError'
            ? 'Trình duyệt chặn phát tự động. Vui lòng nhấn lại.'
            : 'Không thể tiếp tục phát nhạc.';
        setPlaybackError(msg);
      });
    }
  }, [currentSong, isPlaying, playSong, songs, startAudioForSong]);

  const retryPlayback = useCallback(() => {
    if (!currentSong) return;
    audioEngine.stop();
    void startAudioForSong(currentSong);
  }, [currentSong, startAudioForSong]);

  const nextTrack = useCallback(() => {
    if (queue.length === 0) return;
    const idx = queue.findIndex((s) => s.id === currentSongId);

    if (idx === -1 || idx + 1 >= queue.length) {
      if (repeatMode === 'all') {
        const first = queue[0];
        setCurrentSongId(first.id);
        void startAudioForSong(first);
      } else {
        audioEngine.pause();
        setIsPlaying(false);
      }
      return;
    }

    const next = queue[idx + 1];
    setCurrentSongId(next.id);
    void startAudioForSong(next);
  }, [currentSongId, queue, repeatMode, startAudioForSong]);

  useEffect(() => {
    nextTrackRef.current = nextTrack;
  }, [nextTrack]);

  const prevTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (currentTime > 3) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    const idx = queue.findIndex((s) => s.id === currentSongId);
    if (idx <= 0) {
      if (repeatMode === 'all' && queue.length > 1) {
        const last = queue[queue.length - 1];
        setCurrentSongId(last.id);
        void startAudioForSong(last);
      } else {
        audioEngine.seek(0);
        setCurrentTime(0);
      }
      return;
    }
    const prevSong = queue[idx - 1];
    setCurrentSongId(prevSong.id);
    void startAudioForSong(prevSong);
  }, [currentSongId, currentTime, queue, repeatMode, startAudioForSong]);

  const seekTo = useCallback((seconds: number) => {
    audioEngine.seek(seconds);
    setCurrentTime(seconds);
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => setIsMuted((prev) => !prev), []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => {
      const next = !prev;
      if (next) {
        setQueueIds((curr) => shuffleQueueKeepingCurrent(curr, currentSongId));
      } else {
        // Restore original queue order without interrupting current song
        setQueueIds((curr) => (originalQueueIds.length > 0 ? originalQueueIds : curr));
      }
      return next;
    });
  }, [currentSongId, originalQueueIds]);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const setPlaybackRate = useCallback((rate: PlaybackRate) => {
    setPlaybackRateState(rate);
  }, []);

  // Queue Management
  const playNext = useCallback(
    (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      setQueueIds((prev) => insertPlayNext(prev, currentSongId, songId));
      setOriginalQueueIds((prev) => insertPlayNext(prev, currentSongId, songId));
      showToast({
        type: 'info',
        title: 'Sẽ phát tiếp theo',
        message: target ? `${target.title} — ${target.artist}` : undefined,
      });
    },
    [currentSongId, showToast, songs]
  );

  const addToQueue = useCallback(
    (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      setQueueIds((prev) => (prev.includes(songId) ? prev : [...prev, songId]));
      setOriginalQueueIds((prev) => (prev.includes(songId) ? prev : [...prev, songId]));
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
    setOriginalQueueIds((prev) => prev.filter((id) => id !== songId));
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueueIds((prev) => reorderQueueIds(prev, fromIndex, toIndex));
  }, []);

  const clearQueue = useCallback(() => {
    setQueueIds((prev) => clearUpcomingQueue(prev, currentSongId));
    setOriginalQueueIds((prev) => clearUpcomingQueue(prev, currentSongId));
    showToast({ type: 'info', title: 'Đã xóa các bài sắp phát trong hàng đợi' });
  }, [currentSongId, showToast]);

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
    isBuffering,
    playbackError,
    currentTime,
    audioDuration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    playbackRate,
    queue,
    isQueueOpen,
    setIsQueueOpen,
    isMobilePlayerOpen,
    setIsMobilePlayerOpen,
    playSong,
    playAlbum,
    togglePlay,
    retryPlayback,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    setPlaybackRate,
    playNext,
    addToQueue,
    removeFromQueue,
    reorderQueue,
    clearQueue,
    playbackSettings,
    updatePlaybackSettings,
  };

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
}
