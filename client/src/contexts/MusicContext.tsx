import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import type { Album, PageId, PlaybackSettings, RepeatMode, Song } from '../types/music';
import { INITIAL_ALBUMS, INITIAL_SONGS } from '../services/mockData';
import { DEFAULT_USER_PREFERENCES } from '../services/mockUsers';
import { DEFAULT_SINGLE_COVER } from '../utils/artwork';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';

const SYSTEM_SONGS_KEY = 'my_music_system_songs_v1';
const WORKSPACES_KEY = 'my_music_user_workspaces_v1';

interface UserWorkspace {
  albums: Album[];
  songAlbumOverrides: Record<string, string | null>;
  songMetaOverrides: Record<string, { title: string; artist: string }>;
  hiddenSongIds: Record<string, string>; // songId -> hiddenAt ISO
  playHistory: Record<string, { lastPlayedAt: string; playCount: number }>;
  likedSongIds: string[];
}

function createDefaultWorkspace(): UserWorkspace {
  return {
    albums: INITIAL_ALBUMS,
    songAlbumOverrides: {},
    songMetaOverrides: {},
    hiddenSongIds: {},
    playHistory: {},
    likedSongIds: [],
  };
}

function loadSystemSongs(): Song[] {
  try {
    const raw = window.localStorage.getItem(SYSTEM_SONGS_KEY);
    if (!raw) return INITIAL_SONGS;
    const parsed = JSON.parse(raw) as Song[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SONGS;
  } catch {
    return INITIAL_SONGS;
  }
}

function saveSystemSongs(songs: Song[]) {
  try {
    window.localStorage.setItem(SYSTEM_SONGS_KEY, JSON.stringify(songs));
  } catch {
    // Ignore storage errors
  }
}

function loadWorkspaces(): Record<string, UserWorkspace> {
  try {
    const raw = window.localStorage.getItem(WORKSPACES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, UserWorkspace>;
  } catch {
    return {};
  }
}

function saveWorkspaces(workspaces: Record<string, UserWorkspace>) {
  try {
    window.localStorage.setItem(WORKSPACES_KEY, JSON.stringify(workspaces));
  } catch {
    // Ignore storage errors
  }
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

  // Library Data (Per-user isolated workspace over system audio files)
  albums: Album[];
  allSongs: Song[]; // All system files (Admin view & duplicate check)
  songs: Song[]; // Visible songs for current user
  deletedSongs: Song[]; // Soft-deleted / hidden songs (for Admin Trash)
  likedSongIds: string[];
  toggleLikeSong: (songId: string) => void;
  getAlbumById: (albumId: string | null) => Album | undefined;
  getSongsByAlbum: (albumId: string) => Song[];
  createAlbum: (input: CreateAlbumInput) => Album;
  updateAlbum: (albumId: string, input: Partial<CreateAlbumInput>) => void;
  deleteAlbum: (albumId: string) => void;
  updateSong: (songId: string, input: UpdateSongInput) => void;
  moveSongToAlbum: (songId: string, albumId: string | null) => void;
  deleteSong: (songId: string) => void; // Soft delete (hide for current user)
  addMockSongsToSession: (newSongs: Song[]) => void;

  // Admin Controls
  restoreSong: (songId: string) => void;
  restoreAllDeletedSongs: () => void;
  permanentlyDeleteSong: (songId: string) => void;
  emptyTrash: () => void;

  // Player State (Simulated)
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
  const { currentUser, updateUserPlaybackSettings } = useAuth();
  const userId = currentUser?.id ?? 'anonymous';

  // Navigation
  const [activePage, setActivePage] = useState<PageId>('home');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  // Shared system audio files + per-user workspaces
  const [systemSongs, setSystemSongs] = useState<Song[]>(loadSystemSongs);
  const [workspaces, setWorkspaces] = useState<Record<string, UserWorkspace>>(loadWorkspaces);

  const currentWorkspace: UserWorkspace = useMemo(
    () => workspaces[userId] ?? createDefaultWorkspace(),
    [workspaces, userId]
  );

  const updateCurrentWorkspace = useCallback(
    (updater: (ws: UserWorkspace) => UserWorkspace) => {
      setWorkspaces((prev) => {
        const existing = prev[userId] ?? createDefaultWorkspace();
        const next = { ...prev, [userId]: updater(existing) };
        saveWorkspaces(next);
        return next;
      });
    },
    [userId]
  );

  const albums = currentWorkspace.albums;

  // Resolve songs personalized for the current user
  const personalizedSongs = useMemo<Song[]>(() => {
    const albumMap = new Map(albums.map((a) => [a.id, a]));
    return systemSongs.map((song) => {
      const hasAlbumOverride = Object.prototype.hasOwnProperty.call(
        currentWorkspace.songAlbumOverrides,
        song.id
      );
      const effectiveAlbumId = hasAlbumOverride
        ? currentWorkspace.songAlbumOverrides[song.id]
        : song.albumId;
      const effectiveAlbum = effectiveAlbumId ? albumMap.get(effectiveAlbumId) : undefined;
      const metaOverride = currentWorkspace.songMetaOverrides[song.id];
      const historyOverride = currentWorkspace.playHistory[song.id];
      const hiddenAt = currentWorkspace.hiddenSongIds[song.id];

      return {
        ...song,
        title: metaOverride?.title ?? song.title,
        artist: metaOverride?.artist ?? song.artist,
        albumId: effectiveAlbum ? effectiveAlbum.id : null,
        coverUrl: effectiveAlbum ? effectiveAlbum.coverUrl : hasAlbumOverride ? DEFAULT_SINGLE_COVER : song.coverUrl,
        lastPlayedAt: historyOverride?.lastPlayedAt ?? song.lastPlayedAt,
        playCount: historyOverride?.playCount ?? song.playCount,
        isDeleted: Boolean(song.isDeleted || hiddenAt),
        deletedAt: hiddenAt ?? song.deletedAt ?? null,
      };
    });
  }, [albums, currentWorkspace, systemSongs]);

  // Visible songs for current user
  const songs = useMemo(
    () => personalizedSongs.filter((s) => !s.isDeleted),
    [personalizedSongs]
  );

  // Admin view: all system songs + aggregate hidden status across any user workspace
  const allSongs = useMemo(() => {
    return systemSongs.map((song) => {
      let latestHiddenAt = song.deletedAt ?? null;
      let isHiddenAnywhere = Boolean(song.isDeleted);

      Object.values(workspaces).forEach((ws) => {
        const hiddenAt = ws.hiddenSongIds[song.id];
        if (hiddenAt) {
          isHiddenAnywhere = true;
          if (!latestHiddenAt || hiddenAt > latestHiddenAt) {
            latestHiddenAt = hiddenAt;
          }
        }
      });

      return {
        ...song,
        isDeleted: isHiddenAnywhere,
        deletedAt: latestHiddenAt,
      };
    });
  }, [systemSongs, workspaces]);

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

  // Reset active session state when switching user accounts
  useEffect(() => {
    setIsPlaying(false);
    setActivePage('home');
    setSelectedAlbumId(null);
    setGlobalSearchQuery('');
    setIsQueueOpen(false);
    setIsMobilePlayerOpen(false);
    const visibleIds = songs.map((s) => s.id);
    setQueueIds(visibleIds);
    setCurrentSongId(visibleIds[0] ?? null);
    setCurrentTime(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const playbackSettings: PlaybackSettings =
    currentUser?.preferences.playbackSettings ?? DEFAULT_USER_PREFERENCES.playbackSettings;

  const updatePlaybackSettings = useCallback(
    (partial: Partial<PlaybackSettings>) => {
      updateUserPlaybackSettings(partial);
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

  const toggleLikeSong = useCallback(
    (songId: string) => {
      updateCurrentWorkspace((ws) => {
        const exists = ws.likedSongIds.includes(songId);
        return {
          ...ws,
          likedSongIds: exists
            ? ws.likedSongIds.filter((id) => id !== songId)
            : [...ws.likedSongIds, songId],
        };
      });
    },
    [updateCurrentWorkspace]
  );

  const createAlbum = useCallback(
    (input: CreateAlbumInput): Album => {
      const now = new Date().toISOString();
      const newAlbum: Album = {
        id: `alb-${Date.now()}`,
        name: input.name.trim(),
        description: input.description.trim(),
        coverUrl: input.coverUrl,
        accentColor: input.accentColor ?? currentUser?.preferences.accentColor ?? '#1DB954',
        createdAt: now,
        updatedAt: now,
      };
      updateCurrentWorkspace((ws) => ({
        ...ws,
        albums: [newAlbum, ...ws.albums],
      }));
      showToast({
        type: 'success',
        title: `Đã tạo album "${newAlbum.name}"`,
        message: 'Album được lưu riêng trong không gian tài khoản của bạn.',
      });
      return newAlbum;
    },
    [currentUser?.preferences.accentColor, showToast, updateCurrentWorkspace]
  );

  const updateAlbum = useCallback(
    (albumId: string, input: Partial<CreateAlbumInput>) => {
      const now = new Date().toISOString();
      updateCurrentWorkspace((ws) => ({
        ...ws,
        albums: ws.albums.map((alb) =>
          alb.id === albumId
            ? {
                ...alb,
                name: input.name !== undefined ? input.name.trim() : alb.name,
                description:
                  input.description !== undefined ? input.description.trim() : alb.description,
                coverUrl: input.coverUrl !== undefined ? input.coverUrl : alb.coverUrl,
                accentColor: input.accentColor ?? alb.accentColor,
                updatedAt: now,
              }
            : alb
        ),
      }));
      showToast({
        type: 'success',
        title: 'Đã cập nhật thông tin album',
        message: 'Thay đổi áp dụng riêng cho tài khoản hiện tại.',
      });
    },
    [showToast, updateCurrentWorkspace]
  );

  // Business Rule #8: Xóa album không được xóa file nhạc -> chuyển albumId về null (riêng cho user này)
  const deleteAlbum = useCallback(
    (albumId: string) => {
      const target = albums.find((a) => a.id === albumId);
      updateCurrentWorkspace((ws) => {
        const nextOverrides = { ...ws.songAlbumOverrides };
        songs.forEach((s) => {
          if (s.albumId === albumId) {
            nextOverrides[s.id] = null;
          }
        });
        return {
          ...ws,
          albums: ws.albums.filter((a) => a.id !== albumId),
          songAlbumOverrides: nextOverrides,
        };
      });
      if (selectedAlbumId === albumId) {
        setSelectedAlbumId(null);
        setActivePage('albums');
      }
      showToast({
        type: 'info',
        title: `Đã xóa album "${target?.name ?? ''}"`,
        message: 'Các bài hát vẫn được giữ nguyên (chuyển sang Chưa có album).',
      });
    },
    [albums, selectedAlbumId, showToast, songs, updateCurrentWorkspace]
  );

  const updateSong = useCallback(
    (songId: string, input: UpdateSongInput) => {
      updateCurrentWorkspace((ws) => ({
        ...ws,
        songMetaOverrides: {
          ...ws.songMetaOverrides,
          [songId]: { title: input.title.trim(), artist: input.artist.trim() },
        },
        songAlbumOverrides: {
          ...ws.songAlbumOverrides,
          [songId]: input.albumId,
        },
      }));
      showToast({
        type: 'success',
        title: 'Đã cập nhật bài hát',
        message: `"${input.title.trim()}" đã được lưu cho tài khoản của bạn.`,
      });
    },
    [showToast, updateCurrentWorkspace]
  );

  const moveSongToAlbum = useCallback(
    (songId: string, albumId: string | null) => {
      const targetAlbum = albums.find((a) => a.id === albumId);
      updateCurrentWorkspace((ws) => ({
        ...ws,
        songAlbumOverrides: {
          ...ws.songAlbumOverrides,
          [songId]: albumId,
        },
      }));
      showToast({
        type: 'success',
        title: targetAlbum
          ? `Đã chuyển vào album "${targetAlbum.name}"`
          : 'Đã gỡ bài hát khỏi album',
        message: 'File nhạc gốc không bị thay đổi.',
      });
    },
    [albums, showToast, updateCurrentWorkspace]
  );

  // User Delete = Soft Delete (Hide from current user's library only; Admin sees it in Trash)
  const deleteSong = useCallback(
    (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      const now = new Date().toISOString();
      updateCurrentWorkspace((ws) => ({
        ...ws,
        hiddenSongIds: {
          ...ws.hiddenSongIds,
          [songId]: now,
        },
      }));
      setQueueIds((prev) => prev.filter((id) => id !== songId));
      if (currentSongId === songId) {
        setIsPlaying(false);
        setCurrentTime(0);
        setCurrentSongId(null);
      }
      showToast({
        type: 'info',
        title: `Đã ẩn bài hát "${target?.title ?? 'bài hát'}"`,
        message: 'Bài hát đã bị ẩn khỏi tài khoản của bạn. Chỉ Admin mới có thể xóa vĩnh viễn.',
      });
    },
    [currentSongId, showToast, songs, updateCurrentWorkspace]
  );

  // Admin: Restore hidden song across system & all user workspaces
  const restoreSong = useCallback(
    (songId: string) => {
      const target = systemSongs.find((s) => s.id === songId);
      setSystemSongs((prev) => {
        const next = prev.map((s) =>
          s.id === songId ? { ...s, isDeleted: false, deletedAt: null } : s
        );
        saveSystemSongs(next);
        return next;
      });
      setWorkspaces((prev) => {
        const next: Record<string, UserWorkspace> = {};
        Object.entries(prev).forEach(([uid, ws]) => {
          const rest = { ...ws.hiddenSongIds };
          delete rest[songId];
          next[uid] = { ...ws, hiddenSongIds: rest };
        });
        saveWorkspaces(next);
        return next;
      });
      showToast({
        type: 'success',
        title: `Đã khôi phục "${target?.title ?? 'bài hát'}"`,
        message: 'Bài hát đã hiển thị trở lại trong thư viện người dùng.',
      });
    },
    [showToast, systemSongs]
  );

  const restoreAllDeletedSongs = useCallback(() => {
    const count = deletedSongs.length;
    if (count === 0) return;
    setSystemSongs((prev) => {
      const next = prev.map((s) => ({ ...s, isDeleted: false, deletedAt: null }));
      saveSystemSongs(next);
      return next;
    });
    setWorkspaces((prev) => {
      const next: Record<string, UserWorkspace> = {};
      Object.entries(prev).forEach(([uid, ws]) => {
        next[uid] = { ...ws, hiddenSongIds: {} };
      });
      saveWorkspaces(next);
      return next;
    });
    showToast({
      type: 'success',
      title: `Đã khôi phục ${count} bài hát`,
      message: 'Tất cả bài hát đã ẩn đều hiển thị trở lại.',
    });
  }, [deletedSongs.length, showToast]);

  // Admin-only: Permanent Delete from system
  const permanentlyDeleteSong = useCallback(
    (songId: string) => {
      const target = systemSongs.find((s) => s.id === songId);
      setSystemSongs((prev) => {
        const next = prev.filter((s) => s.id !== songId);
        saveSystemSongs(next);
        return next;
      });
      setWorkspaces((prev) => {
        const next: Record<string, UserWorkspace> = {};
        Object.entries(prev).forEach(([uid, ws]) => {
          const restHidden = { ...ws.hiddenSongIds };
          delete restHidden[songId];
          next[uid] = { ...ws, hiddenSongIds: restHidden };
        });
        saveWorkspaces(next);
        return next;
      });
      setQueueIds((prev) => prev.filter((id) => id !== songId));
      if (currentSongId === songId) {
        setIsPlaying(false);
        setCurrentTime(0);
        setCurrentSongId(null);
      }
      showToast({
        type: 'warning',
        title: `Đã xóa vĩnh viễn "${target?.title ?? 'bài hát'}"`,
        message: 'File nhạc đã bị xóa hoàn toàn khỏi hệ thống (mô phỏng Phase 1).',
      });
    },
    [currentSongId, showToast, systemSongs]
  );

  const emptyTrash = useCallback(() => {
    const trashIds = new Set(deletedSongs.map((s) => s.id));
    if (trashIds.size === 0) return;
    setSystemSongs((prev) => {
      const next = prev.filter((s) => !trashIds.has(s.id));
      saveSystemSongs(next);
      return next;
    });
    setWorkspaces((prev) => {
      const next: Record<string, UserWorkspace> = {};
      Object.entries(prev).forEach(([uid, ws]) => {
        next[uid] = { ...ws, hiddenSongIds: {} };
      });
      saveWorkspaces(next);
      return next;
    });
    showToast({
      type: 'warning',
      title: `Đã xóa vĩnh viễn ${trashIds.size} file trong thùng rác`,
      message: 'Thao tác này không thể hoàn tác (mô phỏng Phase 1).',
    });
  }, [deletedSongs, showToast]);

  const addMockSongsToSession = useCallback((newSongs: Song[]) => {
    setSystemSongs((prev) => {
      const next = [...newSongs, ...prev];
      saveSystemSongs(next);
      return next;
    });
    setQueueIds((prev) => [...newSongs.map((s) => s.id), ...prev]);
  }, []);

  const currentSong = useMemo(
    () => songs.find((s) => s.id === currentSongId) ?? null,
    [songs, currentSongId]
  );

  const queue = useMemo(() => {
    const map = new Map(songs.map((s) => [s.id, s]));
    return queueIds.map((id) => map.get(id)).filter((s): s is Song => Boolean(s));
  }, [songs, queueIds]);

  const markSongPlayed = useCallback(
    (songId: string) => {
      const now = new Date().toISOString();
      updateCurrentWorkspace((ws) => {
        const existing = ws.playHistory[songId];
        return {
          ...ws,
          playHistory: {
            ...ws.playHistory,
            [songId]: {
              lastPlayedAt: now,
              playCount: (existing?.playCount ?? 0) + 1,
            },
          },
        };
      });
    },
    [updateCurrentWorkspace]
  );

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
      markSongPlayed(songId);
    },
    [currentSongId, markSongPlayed, queueIds]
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
      markSongPlayed(ordered[0]);
    },
    [markSongPlayed, showToast, songs]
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
      markSongPlayed(next.id);
      return;
    }

    if (idx === -1 || idx + 1 >= queue.length) {
      if (repeatMode === 'all' || playbackSettings.autoPlay) {
        const first = queue[0];
        setCurrentSongId(first.id);
        setCurrentTime(0);
        setIsPlaying(true);
        markSongPlayed(first.id);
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
    markSongPlayed(next.id);
  }, [currentSongId, isShuffle, markSongPlayed, playbackSettings.autoPlay, queue, repeatMode]);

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
    markSongPlayed(prevSong.id);
  }, [currentSongId, currentTime, markSongPlayed, queue]);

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

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => !prev);
  }, []);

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

  // Simulated playback timer (Phase 1 mock player)
  useEffect(() => {
    if (!isPlaying || !currentSong) return;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        if (prev + 1 >= currentSong.duration) {
          if (repeatMode === 'one') {
            return 0;
          }
          window.setTimeout(() => {
            nextTrack();
          }, 0);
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
    albums,
    allSongs,
    songs,
    deletedSongs,
    likedSongIds: currentWorkspace.likedSongIds,
    toggleLikeSong,
    getAlbumById,
    getSongsByAlbum,
    createAlbum,
    updateAlbum,
    deleteAlbum,
    updateSong,
    moveSongToAlbum,
    deleteSong,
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
