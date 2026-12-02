import type { Song, User } from '@prisma/client';
import type { SafeUser } from '../types/express.js';

/**
 * Strips all authentication & MFA secrets before returning user objects over API.
 */
export function serializeUser(user: User): SafeUser {
  const {
    passwordHash: _pw,
    mfaSecretEnc: _mfaSec,
    mfaPendingSecretEnc: _mfaPending,
    mfaLastUsedStep: _mfaStep,
    ...safe
  } = user;
  return safe;
}

export interface SafeSongDto {
  id: string;
  title: string;
  artist: string;
  albumId: string | null;
  ownerId: string;
  duration: number;
  format: Song['format'];
  bitrate: number | null;
  sampleRate: number | null;
  originalAlbumTitle: string | null;
  albumArtist: string | null;
  fileName: string;
  fileSize: number;
  checksum: string | null;
  playCount: number;
  lastPlayedAt: Date | null;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  hasManualCover: boolean;
  hasEmbeddedCover: boolean;
  hasAudioFile: boolean;
  coverUrl: string | null;
}

const SAFE_DATA_IMAGE_PREFIX = /^data:image\/(jpeg|png|webp);base64,/i;

export function isSafeStoredCoverUri(value: string | null | undefined): boolean {
  if (!value) return false;
  return SAFE_DATA_IMAGE_PREFIX.test(value);
}

/**
 * Strips physical filesystem paths (storagePath, embeddedCoverPath, manualCoverPath)
 * so raw storage locations are NEVER disclosed through API responses.
 */
export function serializeSong(song: Song): SafeSongDto {
  const hasManualCover = Boolean(song.manualCoverPath);
  const hasEmbeddedCover = Boolean(song.embeddedCoverPath);
  const hasAudioFile = Boolean(song.storagePath);
  const coverUrl =
    hasManualCover || hasEmbeddedCover
      ? `/api/songs/${song.id}/cover`
      : isSafeStoredCoverUri(song.coverPath)
        ? song.coverPath
        : null;

  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    albumId: song.albumId,
    ownerId: song.ownerId,
    duration: song.duration,
    format: song.format,
    bitrate: song.bitrate,
    sampleRate: song.sampleRate,
    originalAlbumTitle: song.originalAlbumTitle,
    albumArtist: song.albumArtist,
    fileName: song.fileName,
    fileSize: song.fileSize,
    checksum: song.checksum,
    playCount: song.playCount,
    lastPlayedAt: song.lastPlayedAt,
    isDeleted: song.isDeleted,
    deletedAt: song.deletedAt,
    createdAt: song.createdAt,
    updatedAt: song.updatedAt,
    hasManualCover,
    hasEmbeddedCover,
    hasAudioFile,
    coverUrl,
  };
}
