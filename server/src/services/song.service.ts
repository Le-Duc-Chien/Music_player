import { AudioFormat, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { SafeUser } from '../types/express.js';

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
      ...(actor.role === UserRole.ADMIN ? {} : { ownerId: actor.id }),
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
      items: songs,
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
    if (actor.role !== UserRole.ADMIN && (song.ownerId !== actor.id || song.isDeleted)) {
      throw new ForbiddenError('Bạn không có quyền truy cập bài hát này.');
    }
    return song;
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

    return prisma.song.create({
      data: {
        title: data.title,
        artist: data.artist ?? 'Unknown Artist',
        albumId: data.albumId ?? null,
        ownerId: actor.id,
        duration: data.duration ?? 0,
        format: data.format ?? AudioFormat.MP3,
        fileName: data.fileName ?? '',
        fileSize: data.fileSize ?? 0,
        coverPath: data.coverPath ?? null,
        storagePath: null, // Phase 3
        checksum: null, // Phase 3
      },
    });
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

    return prisma.song.update({
      where: { id: songId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.artist !== undefined ? { artist: data.artist } : {}),
        ...(data.albumId !== undefined ? { albumId: data.albumId } : {}),
        ...(data.duration !== undefined ? { duration: data.duration } : {}),
        ...(data.format !== undefined ? { format: data.format } : {}),
        ...(data.coverPath !== undefined ? { coverPath: data.coverPath } : {}),
      },
    });
  },

  async remove(actor: SafeUser, songId: string, permanent = false) {
    const existing = await prisma.song.findUnique({ where: { id: songId } });
    if (!existing) throw new NotFoundError('Không tìm thấy bài hát.');
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền xóa bài hát này.');
    }

    if (permanent) {
      if (actor.role !== UserRole.ADMIN) {
        throw new ForbiddenError('Chỉ Admin mới có quyền xóa vĩnh viễn bài hát.');
      }
      await prisma.song.delete({ where: { id: songId } });
      return { permanent: true };
    }

    // Soft delete (hide from normal user)
    await prisma.song.update({
      where: { id: songId },
      data: { isDeleted: true, deletedAt: new Date() },
    });
    return { permanent: false };
  },

  async restore(actor: SafeUser, songId: string) {
    if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Chỉ Admin mới có quyền khôi phục bài hát.');
    }
    const existing = await prisma.song.findUnique({ where: { id: songId } });
    if (!existing) throw new NotFoundError('Không tìm thấy bài hát.');

    return prisma.song.update({
      where: { id: songId },
      data: { isDeleted: false, deletedAt: null },
    });
  },
};
