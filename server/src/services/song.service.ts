import { AudioFormat, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { getStorage } from '../storage/storage.factory.js';
import { validateDataUriImage, validateImageBuffer } from '../utils/fileValidation.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { logSecurityEvent } from '../utils/securityLog.js';
import { serializeSong } from '../utils/serializers.js';
import type { SafeUser } from '../types/express.js';

// FIND-017: Cooldown per (userId, songId) to prevent playCount manipulation spam
const PLAY_RECORD_COOLDOWN_MS = 60_000;
const lastPlayRecordMap = new Map<string, number>();

async function validateAlbumAccess(actor: SafeUser, albumId: string | null | undefined) {
  if (!albumId) return;
  const album = await prisma.album.findUnique({ where: { id: albumId } });
  if (!album) {
    throw new BadRequestError('Album được chọn không tồn tại.');
  }
  if (actor.role !== UserRole.ADMIN && album.ownerId !== actor.id) {
    throw new ForbiddenError('Bạn không có quyền gán bài hát vào album của người khác.');
  }
}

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

export const songService = {
  async list(
    actor: SafeUser,
    params: {
      search?: string;
      albumId?: string;
      includeDeleted?: boolean;
      sortBy: 'title' | 'artist' | 'duration' | 'createdAt' | 'playCount';
      sortOrder: 'asc' | 'desc';
      page: number;
      limit: number;
    }
  ) {
    const canViewDeleted = actor.role === UserRole.ADMIN && Boolean(params.includeDeleted);

    const where: Prisma.SongWhereInput = {
      ...(canViewDeleted ? {} : { isDeleted: false }),
      ...(params.albumId === 'unassigned'
        ? { albumId: null }
        : params.albumId
          ? { albumId: params.albumId }
          : {}),
      ...(params.search
        ? {
            OR: [
              { title: { contains: params.search, mode: 'insensitive' } },
              { artist: { contains: params.search, mode: 'insensitive' } },
              { fileName: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (params.page - 1) * params.limit;
    const [total, songs] = await Promise.all([
      prisma.song.count({ where }),
      prisma.song.findMany({
        where,
        orderBy: { [params.sortBy]: params.sortOrder },
        skip,
        take: params.limit,
      }),
    ]);

    return {
      items: songs.map(serializeSong),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async getById(actor: SafeUser, songId: string) {
    const song = await prisma.song.findUnique({ where: { id: songId } });
    if (!song) throw new NotFoundError('Không tìm thấy bài hát.');
    if (actor.role !== UserRole.ADMIN && song.isDeleted) {
      throw new NotFoundError('Không tìm thấy bài hát.');
    }
    return serializeSong(song);
  },

  async create(
    actor: SafeUser,
    data: {
      title: string;
      artist?: string;
      albumId?: string | null;
      duration?: number;
      format?: AudioFormat;
      fileName?: string;
      fileSize?: number;
      coverPath?: string | null;
    }
  ) {
    await validateAlbumAccess(actor, data.albumId);

    const validatedCover =
      data.coverPath && data.coverPath.trim() !== ''
        ? await validateDataUriImage(data.coverPath)
        : null;

    const created = await prisma.song.create({
      data: {
        title: data.title,
        artist: data.artist ?? 'Unknown Artist',
        albumId: data.albumId ?? null,
        ownerId: actor.id,
        duration: data.duration ?? 0,
        format: data.format ?? AudioFormat.MP3,
        fileName: data.fileName ?? '',
        fileSize: data.fileSize ?? 0,
        coverPath: validatedCover,
        storagePath: null,
        checksum: null,
      },
    });
    return serializeSong(created);
  },

  async update(
    actor: SafeUser,
    songId: string,
    data: {
      title?: string;
      artist?: string;
      albumId?: string | null;
      duration?: number;
      format?: AudioFormat;
      coverPath?: string | null;
    }
  ) {
    const existing = await prisma.song.findUnique({ where: { id: songId } });
    if (!existing) throw new NotFoundError('Không tìm thấy bài hát.');
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền chỉnh sửa bài hát này.');
    }

    if (data.albumId !== undefined) {
      await validateAlbumAccess(actor, data.albumId);
    }

    let validatedCover: string | null | undefined = undefined;
    if (data.coverPath !== undefined) {
      validatedCover =
        data.coverPath && data.coverPath.trim() !== ''
          ? await validateDataUriImage(data.coverPath)
          : null;
    }

    const updated = await prisma.song.update({
      where: { id: songId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.artist !== undefined ? { artist: data.artist } : {}),
        ...(data.albumId !== undefined ? { albumId: data.albumId } : {}),
        ...(data.duration !== undefined ? { duration: data.duration } : {}),
        ...(data.format !== undefined ? { format: data.format } : {}),
        ...(validatedCover !== undefined ? { coverPath: validatedCover } : {}),
      },
    });
    return serializeSong(updated);
  },

  async updateAlbumAssignment(actor: SafeUser, songId: string, albumId: string | null) {
    return this.update(actor, songId, { albumId });
  },

  async getStreamInfo(
    _actor: SafeUser,
    songId: string
  ): Promise<{ storageKey: string; size: number; contentType: string }> {
    const song = await prisma.song.findUnique({ where: { id: songId } });
    if (!song) {
      throw new NotFoundError('Không tìm thấy bài hát.');
    }
    if (song.isDeleted) {
      throw new NotFoundError('Bài hát đã bị ẩn hoặc xóa và không thể phát.');
    }
    if (!song.storagePath) {
      throw new NotFoundError('Bài hát này chưa có file âm thanh vật lý trên bộ nhớ.');
    }

    const storage = getStorage();
    const exists = await storage.exists(song.storagePath);
    if (!exists) {
      throw new NotFoundError('File âm thanh không tồn tại trên bộ nhớ.');
    }

    const { size } = await storage.getFileStat(song.storagePath);
    const contentType = FORMAT_TO_AUDIO_MIME[song.format] ?? 'application/octet-stream';

    return {
      storageKey: song.storagePath,
      size,
      contentType,
    };
  },

  async recordPlay(actor: SafeUser, songId: string) {
    const song = await prisma.song.findUnique({ where: { id: songId } });
    if (!song || song.isDeleted) {
      throw new NotFoundError('Không tìm thấy bài hát.');
    }

    const key = `${actor.id}:${songId}`;
    const now = Date.now();
    const lastRecorded = lastPlayRecordMap.get(key);
    if (lastRecorded && now - lastRecorded < PLAY_RECORD_COOLDOWN_MS) {
      return serializeSong(song);
    }
    lastPlayRecordMap.set(key, now);

    const updated = await prisma.song.update({
      where: { id: songId },
      data: {
        playCount: { increment: 1 },
        lastPlayedAt: new Date(now),
      },
    });
    return serializeSong(updated);
  },

  async getCover(actor: SafeUser, songId: string): Promise<{ buffer: Buffer; mime: string }> {
    const song = await prisma.song.findUnique({ where: { id: songId } });
    if (!song) throw new NotFoundError('Không tìm thấy bài hát.');
    if (actor.role !== UserRole.ADMIN && song.isDeleted) {
      throw new NotFoundError('Không tìm thấy bài hát.');
    }

    // Display priority: Manual artwork > Embedded artwork
    const coverKey = song.manualCoverPath || song.embeddedCoverPath;
    if (!coverKey) {
      throw new NotFoundError('Bài hát chưa có ảnh bìa lưu trữ.');
    }

    const storage = getStorage();
    const exists = await storage.exists(coverKey);
    if (!exists) {
      throw new NotFoundError('Không tìm thấy file ảnh bìa trên bộ nhớ.');
    }

    const buffer = await storage.readBuffer(coverKey);
    const ext = coverKey.split('.').pop()?.toLowerCase() ?? 'jpg';
    const mime = EXT_TO_MIME[ext] ?? 'image/jpeg';
    return { buffer, mime };
  },

  async uploadManualCover(actor: SafeUser, songId: string, buffer: Buffer) {
    const existing = await prisma.song.findUnique({ where: { id: songId } });
    if (!existing) throw new NotFoundError('Không tìm thấy bài hát.');
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền thay ảnh bìa bài hát này.');
    }

    const validImg = await validateImageBuffer(buffer);
    const storage = getStorage();
    const newCoverKey = await storage.saveBufferToBucket(buffer, 'covers/manual', validImg.ext);

    try {
      const updated = await prisma.song.update({
        where: { id: songId },
        data: { manualCoverPath: newCoverKey },
      });

      // Safely remove previous manual cover if not referenced by any other song
      if (existing.manualCoverPath && existing.manualCoverPath !== newCoverKey) {
        const refCount = await prisma.song.count({
          where: { manualCoverPath: existing.manualCoverPath },
        });
        if (refCount === 0) {
          await storage.deleteKey(existing.manualCoverPath).catch(() => {});
        }
      }

      return serializeSong(updated);
    } catch (err) {
      await storage.deleteKey(newCoverKey).catch(() => {});
      throw err;
    }
  },

  async removeManualCover(actor: SafeUser, songId: string) {
    const existing = await prisma.song.findUnique({ where: { id: songId } });
    if (!existing) throw new NotFoundError('Không tìm thấy bài hát.');
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền xóa ảnh bìa bài hát này.');
    }

    const oldManualKey = existing.manualCoverPath;
    const updated = await prisma.song.update({
      where: { id: songId },
      data: { manualCoverPath: null },
    });

    if (oldManualKey) {
      const refCount = await prisma.song.count({ where: { manualCoverPath: oldManualKey } });
      if (refCount === 0) {
        await getStorage().deleteKey(oldManualKey).catch(() => {});
      }
    }

    return serializeSong(updated);
  },

  async remove(actor: SafeUser, songId: string, permanent = false) {
    const existing = await prisma.song.findUnique({ where: { id: songId } });
    if (!existing) throw new NotFoundError('Không tìm thấy bài hát.');
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền xóa bài hát này.');
    }

    const storage = getStorage();

    if (permanent) {
      if (actor.role !== UserRole.ADMIN) {
        throw new ForbiddenError('Chỉ Admin mới có quyền xóa vĩnh viễn bài hát.');
      }

      // Delete DB record first, then clean up physical files ONLY if unreferenced
      await prisma.song.delete({ where: { id: songId } });

      if (existing.storagePath) {
        const audioRefs = await prisma.song.count({
          where: { storagePath: existing.storagePath },
        });
        if (audioRefs === 0) {
          await storage.deleteKey(existing.storagePath).catch(() => {});
        }
      }

      if (existing.embeddedCoverPath) {
        const embRefs = await prisma.song.count({
          where: { embeddedCoverPath: existing.embeddedCoverPath },
        });
        if (embRefs === 0) {
          await storage.deleteKey(existing.embeddedCoverPath).catch(() => {});
        }
      }

      if (existing.manualCoverPath) {
        const manRefs = await prisma.song.count({
          where: { manualCoverPath: existing.manualCoverPath },
        });
        if (manRefs === 0) {
          await storage.deleteKey(existing.manualCoverPath).catch(() => {});
        }
      }

      logSecurityEvent('SONG_PERMANENT_DELETE', {
        actorUserId: actor.id,
        songId,
      });

      return { permanent: true };
    }

    // Soft delete: move physical file safely to storage/trash/ (never destroy!)
    let nextStoragePath = existing.storagePath;
    if (existing.storagePath) {
      nextStoragePath = await storage.moveKeyToTrash(existing.storagePath);
    }

    await prisma.song.update({
      where: { id: songId },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        storagePath: nextStoragePath,
      },
    });
    return { permanent: false };
  },

  async restore(actor: SafeUser, songId: string) {
    if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Chỉ Admin mới có quyền khôi phục bài hát.');
    }
    const existing = await prisma.song.findUnique({ where: { id: songId } });
    if (!existing) throw new NotFoundError('Không tìm thấy bài hát.');

    const storage = getStorage();
    let restoredPath = existing.storagePath;
    if (existing.storagePath && existing.storagePath.startsWith('trash/')) {
      restoredPath = await storage.restoreKeyFromTrash(existing.storagePath);
    }

    const restored = await prisma.song.update({
      where: { id: songId },
      data: {
        isDeleted: false,
        deletedAt: null,
        storagePath: restoredPath,
      },
    });
    return serializeSong(restored);
  },
};
