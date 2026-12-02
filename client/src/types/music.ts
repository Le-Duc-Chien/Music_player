export type AudioFormat = 'MP3' | 'WAV' | 'FLAC' | 'M4A';

export type UserRole = 'admin' | 'user';
export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface UserPreferences {
  accentColor: string;
  compactMode: boolean;
  playbackSettings: PlaybackSettings;
}

export interface AuthUser {
  id: string;
  username: string;
  email?: string;
  displayName: string;
  bio: string;
  role: UserRole;
  status?: UserStatus;
  avatarColor: string;
  avatarUrl?: string;
  description: string;
  preferences: UserPreferences;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type PlaybackRate = 0.5 | 0.75 | 1 | 1.25 | 1.5;

export const PLAYBACK_RATES: PlaybackRate[] = [0.5, 0.75, 1, 1.25, 1.5];

export type PageId =
  | 'home'
  | 'search'
  | 'songs'
  | 'albums'
  | 'album-detail'
  | 'playlists'
  | 'playlist-detail'
  | 'favorites'
  | 'history'
  | 'upload'
  | 'settings'
  | 'profile'
  | 'admin';

export type SongSortField = 'title' | 'artist' | 'album' | 'duration' | 'addedAt';
export type SortDirection = 'asc' | 'desc';

export interface Album {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  albumId: string | null;
  duration: number; // seconds
  format: AudioFormat;
  fileSize: number; // bytes
  fileName: string;
  coverUrl: string;
  addedAt: string; // ISO string
  lastPlayedAt?: string; // ISO string
  playCount: number;
  isDeleted?: boolean; // Soft delete (hidden from normal user)
  deletedAt?: string | null; // ISO string when hidden
  hasAudioFile?: boolean; // True when physical audio file exists in Cloud Storage
}

export interface UploadDraftItem {
  id: string;
  fileName: string;
  fileSize: number;
  format: AudioFormat;
  title: string;
  artist: string;
  albumId: string | null;
  coverUrl: string;
  coverSource: 'embedded' | 'manual' | 'default';
  isDuplicate: boolean;
  duplicateReason?: string;
  status: 'pending' | 'simulating' | 'simulated';
  progress: number;
}

export interface PlaybackSettings {
  autoPlay: boolean;
  crossfadeSeconds: number;
  normalizeVolume: boolean;
  highQualityStreaming: boolean;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  rawCoverPath: string | null;
  accentColor: string;
  ownerId: string;
  songCount: number;
  songIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FavoriteEntry {
  id: string;
  songId: string;
  favoritedAt: string;
}

export interface ListeningHistoryEntry {
  id: string;
  songId: string;
  playedAt: string;
  playedSeconds: number;
  albumName: string | null;
  song: Song;
}

export type ShareTargetType = 'SONG' | 'PLAYLIST';

export interface ShareLinkItem {
  id: string;
  token?: string;
  tokenPrefix?: string;
  targetType: ShareTargetType;
  songId: string | null;
  playlistId: string | null;
  targetTitle: string;
  targetSubtitle: string;
  isActive: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  isExpired: boolean;
  accessCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicShareSong {
  id: string;
  title: string;
  artist: string;
  albumName: string | null;
  duration: number;
  format: AudioFormat;
  hasAudioFile: boolean;
  coverUrl: string | null;
  streamUrl: string | null;
}

export interface PublicShareData {
  token: string;
  targetType: ShareTargetType;
  sharedBy: string;
  expiresAt: string | null;
  song?: PublicShareSong;
  playlist?: {
    id: string;
    name: string;
    description: string;
    coverPath: string | null;
    accentColor: string;
    songCount: number;
    songs: PublicShareSong[];
  };
}
