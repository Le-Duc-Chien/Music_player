import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { validateDataUriImage } from '../utils/fileValidation.js';
import { serializeSong } from '../utils/serializers.js';
import type { SafeUser } from '../types/express.js';

export const albumService = {
  async list(_actor: SafeUser, params: { search?: string; page: number; limit: number }) {
    const where: Prisma.AlbumWhereInput = {
      ...(params.search
        ? {
            OR: [
              { name: { contains: params.search, mode: 'insensitive' } },
              { description: { contains: params.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (params.page - 1) * params.limit;
    const [total, albums] = await Promise.all([
      prisma.album.count({ where }),
      prisma.album.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: params.limit,
        include: {
          _count: {
            select: {
              songs: { where: { isDeleted: false } },
            },
          },
        },
      }),
    ]);

    return {
      items: albums.map((alb) => ({
        ...alb,
        songCount: alb._count.songs,
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async getById(_actor: SafeUser, albumId: string) {
    const album = await prisma.album.findUnique({
      where: { id: albumId },
      include: {
        songs: {
          where: { isDeleted: false },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!album) throw new NotFoundError('Không tìm thấy album.');

    return {
      ...album,
      songs: album.songs.map(serializeSong),
    };
  },

  async create(
    actor: SafeUser,
    data: { name: string; description?: string; coverPath?: string | null; accentColor?: string }
  ) {
    const validatedCover =
      data.coverPath && data.coverPath.trim() !== ''
        ? await validateDataUriImage(data.coverPath)
        : null;

    return prisma.album.create({
      data: {
        name: data.name,
        description: data.description ?? '',
        coverPath: validatedCover,
        accentColor: data.accentColor ?? actor.accentColor ?? '#1DB954',
        ownerId: actor.id,
      },
    });
  },

  async update(
    actor: SafeUser,
    albumId: string,
    data: { name?: string; description?: string; coverPath?: string | null; accentColor?: string }
  ) {
    const existing = await prisma.album.findUnique({ where: { id: albumId } });
    if (!existing) throw new NotFoundError('Không tìm thấy album.');
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền chỉnh sửa album này.');
    }

    let validatedCover: string | null | undefined = undefined;
    if (data.coverPath !== undefined) {
      validatedCover =
        data.coverPath && data.coverPath.trim() !== ''
          ? await validateDataUriImage(data.coverPath)
          : null;
    }

    return prisma.album.update({
      where: { id: albumId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(validatedCover !== undefined ? { coverPath: validatedCover } : {}),
        ...(data.accentColor !== undefined ? { accentColor: data.accentColor } : {}),
      },
    });
  },

  async remove(actor: SafeUser, albumId: string) {
    const existing = await prisma.album.findUnique({ where: { id: albumId } });
    if (!existing) throw new NotFoundError('Không tìm thấy album.');
    if (actor.role !== UserRole.ADMIN && existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền xóa album này.');
    }

    // FK onDelete: SetNull ensures songs are preserved when album is deleted (Business Rule #8)
    await prisma.album.delete({ where: { id: albumId } });
  },
};
