import { AudioFormat, ShareTargetType, type Song } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { getStorage } from '../storage/storage.factory.js';
import { generateRandomToken } from '../utils/crypto.js';
import {
  BadRequestError,
  ForbiddenError,
  GoneError,
  NotFoundError,
} from '../utils/errors.js';
import type { SafeUser } from '../types/express.js';

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const FORMAT_TO_AUDIO_MIME: Record<AudioFormat, string> = {
  MP3: 'audio/mpeg',
  WAV: 'audio/wav',
  FLAC: 'audio/flac',
  M4A: 'audio/mp4',
};

function computeExpiresAt(input: {
  expiresInHours?: number | null;
  expiresAt?: string | null;
}): Date | null | undefined {
  if (input.expiresAt === null || input.expiresInHours === null) {
    return null;
  }
  if (input.expiresAt !== undefined) {
    const parsed = new Date(input.expiresAt);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      throw new BadRequestError('Thời hạn hết hiệu lực phải nằm trong tương lai.');
    }
    return parsed;
  }
  if (input.expiresInHours !== undefined) {
    return new Date(Date.now() + input.expiresInHours * 3600 * 1000);
  }
  return undefined;
}

function serializePublicSong(
  token: string,
  song: Song & { album?: { name: string } | null }
) {
  const hasStoredCover = Boolean(song.manualCoverPath || song.embeddedCoverPath);
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    albumName: song.album?.name ?? null,
    duration: song.duration,
    format: song.format,
    hasAudioFile: Boolean(song.storagePath),
    coverUrl: hasStoredCover
      ? `/api/shares/${token}/cover/${song.id}`
      : song.coverPath ?? null,
    streamUrl: song.storagePath ? `/api/shares/${token}/stream/${song.id}` : null,
  };
}

async function validateActiveShareToken(token: string) {
  const share = await prisma.shareLink.findUnique({
    where: { token },
    include: {
      owner: { select: { displayName: true } },
    },
  });

  if (!share) {
    throw new NotFoundError('Liên kết chia sẻ không tồn tại.');
  }
  if (share.revokedAt || !share.isActive) {
    throw new GoneError('Liên kết chia sẻ đã bị thu hồi hoặc tạm tắt.');
  }
  if (share.expiresAt && share.expiresAt.getTime() <= Date.now()) {
    throw new GoneError('Liên kết chia sẻ đã hết hạn.');
  }

  return share;
}

export const shareService = {
  async listMine(actor: SafeUser) {
    const links = await prisma.shareLink.findMany({
      where: { ownerId: actor.id },
      orderBy: { createdAt: 'desc' },
      include: {
        song: { select: { id: true, title: true, artist: true, isDeleted: true } },
        playlist: { select: { id: true, name: true } },
      },
    });

    return links.map((link) => ({
      id: link.id,
      token: link.token,
      targetType: link.targetType,
      songId: link.songId,
      playlistId: link.playlistId,
      targetTitle:
        link.targetType === ShareTargetType.SONG
          ? link.song?.title ?? 'Bài hát đã xóa'
          : link.playlist?.name ?? 'Playlist đã xóa',
      targetSubtitle:
        link.targetType === ShareTargetType.SONG ? link.song?.artist ?? '' : 'Playlist',
      isActive: link.isActive,
      expiresAt: link.expiresAt,
      revokedAt: link.revokedAt,
      isExpired: Boolean(link.expiresAt && link.expiresAt.getTime() <= Date.now()),
      accessCount: link.accessCount,
      createdAt: link.createdAt,
      updatedAt: link.updatedAt,
    }));
  },

  async create(
    actor: SafeUser,
    data: {
      targetType: 'SONG' | 'PLAYLIST';
      songId?: string;
      playlistId?: string;
      expiresInHours?: number | null;
      expiresAt?: string | null;
    }
  ) {
    const expiresAt = computeExpiresAt(data);

    if (data.targetType === 'SONG') {
      const song = await prisma.song.findUnique({ where: { id: data.songId } });
      if (!song || song.isDeleted) {
        throw new NotFoundError('Không tìm thấy bài hát để chia sẻ.');
      }

      const token = generateRandomToken(24);
      const created = await prisma.shareLink.create({
        data: {
          token,
          targetType: ShareTargetType.SONG,
          songId: song.id,
          ownerId: actor.id,
          isActive: true,
          expiresAt: expiresAt ?? null,
        },
      });

      return {
        id: created.id,
        token: created.token,
        targetType: created.targetType,
        songId: created.songId,
        playlistId: null,
        targetTitle: song.title,
        targetSubtitle: song.artist,
        isActive: created.isActive,
        expiresAt: created.expiresAt,
        revokedAt: created.revokedAt,
        isExpired: false,
        accessCount: created.accessCount,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      };
    }

    // PLAYLIST share — strictly owner only!
    const playlist = await prisma.playlist.findUnique({ where: { id: data.playlistId } });
    if (!playlist) {
      throw new NotFoundError('Không tìm thấy playlist để chia sẻ.');
    }
    if (playlist.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn chỉ có thể chia sẻ playlist do chính mình tạo.');
    }

    const token = generateRandomToken(24);
    const created = await prisma.shareLink.create({
      data: {
        token,
        targetType: ShareTargetType.PLAYLIST,
        playlistId: playlist.id,
        ownerId: actor.id,
        isActive: true,
        expiresAt: expiresAt ?? null,
      },
    });

    return {
      id: created.id,
      token: created.token,
      targetType: created.targetType,
      songId: null,
      playlistId: created.playlistId,
      targetTitle: playlist.name,
      targetSubtitle: 'Playlist',
      isActive: created.isActive,
      expiresAt: created.expiresAt,
      revokedAt: created.revokedAt,
      isExpired: false,
      accessCount: created.accessCount,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  },

  async update(
    actor: SafeUser,
    shareId: string,
    data: {
      isActive?: boolean;
      expiresInHours?: number | null;
      expiresAt?: string | null;
    }
  ) {
    const existing = await prisma.shareLink.findUnique({ where: { id: shareId } });
    if (!existing) {
      throw new NotFoundError('Không tìm thấy liên kết chia sẻ.');
    }
    if (existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền chỉnh sửa liên kết chia sẻ này.');
    }
    if (existing.revokedAt) {
      throw new BadRequestError('Liên kết chia sẻ đã bị thu hồi vĩnh viễn.');
    }

    const expiresAt = computeExpiresAt(data);
    const updated = await prisma.shareLink.update({
      where: { id: shareId },
      data: {
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(expiresAt !== undefined ? { expiresAt } : {}),
      },
    });

    return {
      id: updated.id,
      token: updated.token,
      targetType: updated.targetType,
      isActive: updated.isActive,
      expiresAt: updated.expiresAt,
      revokedAt: updated.revokedAt,
      accessCount: updated.accessCount,
    };
  },

  async revoke(actor: SafeUser, shareId: string) {
    const existing = await prisma.shareLink.findUnique({ where: { id: shareId } });
    if (!existing) {
      throw new NotFoundError('Không tìm thấy liên kết chia sẻ.');
    }
    if (existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền thu hồi liên kết chia sẻ này.');
    }

    const now = new Date();
    await prisma.shareLink.update({
      where: { id: shareId },
      data: {
        isActive: false,
        revokedAt: now,
      },
    });

    return { id: shareId, revoked: true, revokedAt: now };
  },

  async resolvePublic(token: string) {
    const share = await validateActiveShareToken(token);

    if (share.targetType === ShareTargetType.SONG) {
      if (!share.songId) {
        throw new NotFoundError('Nội dung chia sẻ không còn tồn tại.');
      }
      const song = await prisma.song.findUnique({
        where: { id: share.songId },
        include: { album: { select: { name: true } } },
      });
      if (!song || song.isDeleted) {
        throw new NotFoundError('Bài hát được chia sẻ không còn tồn tại.');
      }

      await prisma.shareLink.update({
        where: { id: share.id },
        data: { accessCount: { increment: 1 } },
      });

      return {
        token: share.token,
        targetType: 'SONG' as const,
        sharedBy: share.owner.displayName,
        expiresAt: share.expiresAt,
        song: serializePublicSong(token, song),
      };
    }

    // PLAYLIST share
    if (!share.playlistId) {
      throw new NotFoundError('Playlist được chia sẻ không còn tồn tại.');
    }
    const playlist = await prisma.playlist.findUnique({
      where: { id: share.playlistId },
      include: {
        items: {
          where: { song: { isDeleted: false } },
          orderBy: { position: 'asc' },
          include: {
            song: {
              include: { album: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (!playlist) {
      throw new NotFoundError('Playlist được chia sẻ không còn tồn tại.');
    }

    await prisma.shareLink.update({
      where: { id: share.id },
      data: { accessCount: { increment: 1 } },
    });

    return {
      token: share.token,
      targetType: 'PLAYLIST' as const,
      sharedBy: share.owner.displayName,
      expiresAt: share.expiresAt,
      playlist: {
        id: playlist.id,
        name: playlist.name,
        description: playlist.description,
        coverPath: playlist.coverPath,
        accentColor: playlist.accentColor,
        songCount: playlist.items.length,
        songs: playlist.items.map((item) => serializePublicSong(token, item.song)),
      },
    };
  },

  async resolveAuthorizedSongForShare(token: string, songId: string) {
    const share = await validateActiveShareToken(token);

    if (share.targetType === ShareTargetType.SONG) {
      if (share.songId !== songId) {
        throw new ForbiddenError('Bài hát này không thuộc liên kết chia sẻ.');
      }
    } else {
      if (!share.playlistId) {
        throw new NotFoundError('Playlist chia sẻ không tồn tại.');
      }
      const membership = await prisma.playlistSong.findUnique({
        where: {
          playlistId_songId: {
            playlistId: share.playlistId,
            songId,
          },
        },
      });
      if (!membership) {
        throw new ForbiddenError('Bài hát này không thuộc playlist được chia sẻ.');
      }
    }

    const song = await prisma.song.findUnique({ where: { id: songId } });
    if (!song || song.isDeleted) {
      throw new NotFoundError('Bài hát không tồn tại.');
    }
    return song;
  },

  async getPublicStreamInfo(token: string, songId: string) {
    const song = await this.resolveAuthorizedSongForShare(token, songId);
    if (!song.storagePath) {
      throw new NotFoundError('Bài hát này chưa có file âm thanh trên lưu trữ.');
    }

    const storage = getStorage();
    const exists = await storage.exists(song.storagePath);
    if (!exists) {
      throw new NotFoundError('Không tìm thấy file âm thanh trên lưu trữ.');
    }
    const stat = await storage.getFileStat(song.storagePath);

    return {
      storageKey: song.storagePath,
      size: stat.size,
      contentType: FORMAT_TO_AUDIO_MIME[song.format] ?? 'application/octet-stream',
    };
  },

  async getPublicCover(token: string, songId: string) {
    const song = await this.resolveAuthorizedSongForShare(token, songId);
    const key = song.manualCoverPath ?? song.embeddedCoverPath;
    if (!key) {
      throw new NotFoundError('Bài hát chưa có ảnh bìa.');
    }

    const storage = getStorage();
    const exists = await storage.exists(key);
    if (!exists) {
      throw new NotFoundError('Không tìm thấy file ảnh bìa.');
    }

    const buffer = await storage.readBuffer(key);
    const ext = key.split('.').pop()?.toLowerCase() ?? 'jpg';
    const mime = EXT_TO_MIME[ext] ?? 'image/jpeg';
    return { buffer, mime };
  },
};
