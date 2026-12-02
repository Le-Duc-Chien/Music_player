import { AudioFormat, ShareTargetType, UserRole, type Song } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { getStorage } from '../storage/storage.factory.js';
import { generateRandomToken, sha256 } from '../utils/crypto.js';
import {
  BadRequestError,
  ForbiddenError,
  GoneError,
  NotFoundError,
} from '../utils/errors.js';
import { logSecurityEvent } from '../utils/securityLog.js';
import { isSafeStoredCoverUri } from '../utils/serializers.js';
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

function computeExpiresAt(
  actor: SafeUser,
  input: {
    expiresInHours?: number | null;
    expiresAt?: string | null;
  },
  isCreate: boolean
): Date | null | undefined {
  const isMember = actor.role !== UserRole.ADMIN;
  const maxMemberMs = env.MAX_MEMBER_SHARE_TTL_HOURS * 3600 * 1000;

  if (input.expiresAt === null || input.expiresInHours === null) {
    if (isMember) {
      throw new BadRequestError(
        `Tài khoản thành viên bắt buộc đặt thời hạn cho liên kết chia sẻ (tối đa ${env.MAX_MEMBER_SHARE_TTL_HOURS} giờ).`
      );
    }
    return null;
  }

  if (input.expiresAt !== undefined) {
    const parsed = new Date(input.expiresAt);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      throw new BadRequestError('Thời hạn hết hiệu lực phải nằm trong tương lai.');
    }
    if (isMember && parsed.getTime() - Date.now() > maxMemberMs) {
      throw new BadRequestError(
        `Thời hạn chia sẻ của thành viên không được vượt quá ${env.MAX_MEMBER_SHARE_TTL_HOURS} giờ.`
      );
    }
    return parsed;
  }

  if (input.expiresInHours !== undefined) {
    if (isMember && input.expiresInHours > env.MAX_MEMBER_SHARE_TTL_HOURS) {
      throw new BadRequestError(
        `Thời hạn chia sẻ của thành viên không được vượt quá ${env.MAX_MEMBER_SHARE_TTL_HOURS} giờ.`
      );
    }
    return new Date(Date.now() + input.expiresInHours * 3600 * 1000);
  }

  // On creation for MEMBER, default to safe bounded TTL instead of never-expiring
  if (isCreate && isMember) {
    return new Date(Date.now() + env.DEFAULT_MEMBER_SHARE_TTL_HOURS * 3600 * 1000);
  }

  return undefined;
}

function serializePublicSong(
  rawToken: string,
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
      ? `/api/shares/${rawToken}/cover/${song.id}`
      : isSafeStoredCoverUri(song.coverPath)
        ? song.coverPath
        : null,
    streamUrl: song.storagePath ? `/api/shares/${rawToken}/stream/${song.id}` : null,
  };
}

async function validateActiveShareToken(rawToken: string) {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
    throw new NotFoundError('Liên kết chia sẻ không tồn tại.');
  }

  // FIND-007: Lookup by SHA-256 hash — raw token is never stored in PostgreSQL
  const tokenHash = sha256(rawToken);
  const share = await prisma.shareLink.findUnique({
    where: { tokenHash },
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
  async listLinks(actor: SafeUser, scope: 'mine' | 'all' = 'mine') {
    if (scope === 'all' && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Chỉ Quản trị viên mới có quyền xem toàn bộ liên kết chia sẻ.');
    }

    const where = scope === 'all' ? {} : { ownerId: actor.id };
    const links = await prisma.shareLink.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { id: true, username: true, displayName: true } },
        song: { select: { id: true, title: true, artist: true, isDeleted: true } },
        playlist: { select: { id: true, name: true } },
      },
    });

    return links.map((link) => ({
      id: link.id,
      // FIND-007: Never return raw token on list queries — only safe prefix
      tokenPrefix: link.tokenPrefix,
      targetType: link.targetType,
      songId: link.songId,
      playlistId: link.playlistId,
      ownerId: link.ownerId,
      ownerUsername: link.owner.username,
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
    // FIND-004: Enforce active share link quota for MEMBER accounts
    if (actor.role !== UserRole.ADMIN) {
      const now = new Date();
      const activeCount = await prisma.shareLink.count({
        where: {
          ownerId: actor.id,
          isActive: true,
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      });
      if (activeCount >= env.MAX_ACTIVE_SHARES_PER_MEMBER) {
        throw new BadRequestError(
          `Bạn đã đạt giới hạn tối đa ${env.MAX_ACTIVE_SHARES_PER_MEMBER} liên kết chia sẻ đang hoạt động. Vui lòng thu hồi bớt liên kết cũ.`
        );
      }
    }

    const expiresAt = computeExpiresAt(actor, data, true);

    if (data.targetType === 'SONG') {
      const song = await prisma.song.findUnique({ where: { id: data.songId } });
      if (!song || song.isDeleted) {
        throw new NotFoundError('Không tìm thấy bài hát để chia sẻ.');
      }

      const rawToken = generateRandomToken(24);
      const tokenHash = sha256(rawToken);
      const tokenPrefix = rawToken.slice(0, 8);

      const created = await prisma.shareLink.create({
        data: {
          tokenHash,
          tokenPrefix,
          targetType: ShareTargetType.SONG,
          songId: song.id,
          ownerId: actor.id,
          isActive: true,
          expiresAt: expiresAt ?? null,
        },
      });

      logSecurityEvent('SHARE_CREATED', {
        actorUserId: actor.id,
        shareId: created.id,
        tokenPrefix,
        targetType: 'SONG',
      });

      return {
        id: created.id,
        // Raw token returned ONCE upon creation
        token: rawToken,
        tokenPrefix: created.tokenPrefix,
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

    const rawToken = generateRandomToken(24);
    const tokenHash = sha256(rawToken);
    const tokenPrefix = rawToken.slice(0, 8);

    const created = await prisma.shareLink.create({
      data: {
        tokenHash,
        tokenPrefix,
        targetType: ShareTargetType.PLAYLIST,
        playlistId: playlist.id,
        ownerId: actor.id,
        isActive: true,
        expiresAt: expiresAt ?? null,
      },
    });

    logSecurityEvent('SHARE_CREATED', {
      actorUserId: actor.id,
      shareId: created.id,
      tokenPrefix,
      targetType: 'PLAYLIST',
    });

    return {
      id: created.id,
      token: rawToken,
      tokenPrefix: created.tokenPrefix,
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
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền chỉnh sửa liên kết chia sẻ này.');
    }
    if (existing.revokedAt) {
      throw new BadRequestError('Liên kết chia sẻ đã bị thu hồi vĩnh viễn.');
    }

    const expiresAt = computeExpiresAt(actor, data, false);
    const updated = await prisma.shareLink.update({
      where: { id: shareId },
      data: {
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(expiresAt !== undefined ? { expiresAt } : {}),
      },
    });

    return {
      id: updated.id,
      tokenPrefix: updated.tokenPrefix,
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
    // FIND-004: Both owner and ADMIN can revoke share links
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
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

    logSecurityEvent('SHARE_REVOKED', {
      actorUserId: actor.id,
      shareId,
      tokenPrefix: existing.tokenPrefix,
      byAdmin: actor.role === UserRole.ADMIN && existing.ownerId !== actor.id,
    });

    return { id: shareId, revoked: true, revokedAt: now };
  },

  async resolvePublic(rawToken: string) {
    const share = await validateActiveShareToken(rawToken);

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
        token: rawToken,
        targetType: 'SONG' as const,
        sharedBy: share.owner.displayName,
        expiresAt: share.expiresAt,
        song: serializePublicSong(rawToken, song),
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
      token: rawToken,
      targetType: 'PLAYLIST' as const,
      sharedBy: share.owner.displayName,
      expiresAt: share.expiresAt,
      playlist: {
        id: playlist.id,
        name: playlist.name,
        description: playlist.description,
        coverPath: isSafeStoredCoverUri(playlist.coverPath) ? playlist.coverPath : null,
        accentColor: playlist.accentColor,
        songCount: playlist.items.length,
        songs: playlist.items.map((item) => serializePublicSong(rawToken, item.song)),
      },
    };
  },

  async resolveAuthorizedSongForShare(rawToken: string, songId: string) {
    const share = await validateActiveShareToken(rawToken);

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

  async getPublicStreamInfo(rawToken: string, songId: string) {
    const song = await this.resolveAuthorizedSongForShare(rawToken, songId);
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

  async getPublicCover(rawToken: string, songId: string) {
    const song = await this.resolveAuthorizedSongForShare(rawToken, songId);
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
