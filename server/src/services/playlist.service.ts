import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors.js';
import { validateDataUriImage } from '../utils/fileValidation.js';
import { serializeSong } from '../utils/serializers.js';
import type { SafeUser } from '../types/express.js';

export interface PlaylistItemDto {
  id: string;
  position: number;
  addedAt: Date;
  song: ReturnType<typeof serializeSong>;
}

export interface PlaylistDto {
  id: string;
  name: string;
  description: string;
  coverPath: string | null;
  accentColor: string;
  ownerId: string;
  songCount: number;
  createdAt: Date;
  updatedAt: Date;
  songIds?: string[];
  items?: PlaylistItemDto[];
}

export const playlistService = {
  async list(
    actor: SafeUser,
    params: { search?: string; page: number; limit: number }
  ) {
    const where: Prisma.PlaylistWhereInput = {
      ownerId: actor.id,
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
    const [total, playlists] = await Promise.all([
      prisma.playlist.count({ where }),
      prisma.playlist.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: params.limit,
        include: {
          items: {
            where: { song: { isDeleted: false } },
            orderBy: { position: 'asc' },
            select: { songId: true },
          },
        },
      }),
    ]);

    const items: PlaylistDto[] = playlists.map((pl) => ({
      id: pl.id,
      name: pl.name,
      description: pl.description,
      coverPath: pl.coverPath,
      accentColor: pl.accentColor,
      ownerId: pl.ownerId,
      songCount: pl.items.length,
      songIds: pl.items.map((item) => item.songId),
      createdAt: pl.createdAt,
      updatedAt: pl.updatedAt,
    }));

    return {
      items,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async getById(actor: SafeUser, playlistId: string): Promise<PlaylistDto> {
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      include: {
        items: {
          where: { song: { isDeleted: false } },
          orderBy: { position: 'asc' },
          include: { song: true },
        },
      },
    });

    if (!playlist) {
      throw new NotFoundError('Không tìm thấy playlist.');
    }
    if (playlist.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền truy cập playlist riêng tư này.');
    }

    return {
      id: playlist.id,
      name: playlist.name,
      description: playlist.description,
      coverPath: playlist.coverPath,
      accentColor: playlist.accentColor,
      ownerId: playlist.ownerId,
      songCount: playlist.items.length,
      songIds: playlist.items.map((i) => i.songId),
      items: playlist.items.map((i) => ({
        id: i.id,
        position: i.position,
        addedAt: i.addedAt,
        song: serializeSong(i.song),
      })),
      createdAt: playlist.createdAt,
      updatedAt: playlist.updatedAt,
    };
  },

  async create(
    actor: SafeUser,
    data: {
      name: string;
      description?: string;
      coverPath?: string | null;
      accentColor?: string;
      songId?: string;
    }
  ): Promise<PlaylistDto> {
    const validatedCover =
      data.coverPath && data.coverPath.trim() !== ''
        ? await validateDataUriImage(data.coverPath)
        : null;

    if (data.songId) {
      const song = await prisma.song.findUnique({ where: { id: data.songId } });
      if (!song || song.isDeleted) {
        throw new NotFoundError('Không tìm thấy bài hát để thêm vào playlist.');
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const pl = await tx.playlist.create({
        data: {
          name: data.name,
          description: data.description ?? '',
          coverPath: validatedCover,
          accentColor: data.accentColor ?? '#1DB954',
          ownerId: actor.id,
        },
      });

      if (data.songId) {
        await tx.playlistSong.create({
          data: {
            playlistId: pl.id,
            songId: data.songId,
            position: 0,
          },
        });
      }

      return pl;
    });

    return this.getById(actor, created.id);
  },

  async update(
    actor: SafeUser,
    playlistId: string,
    data: {
      name?: string;
      description?: string;
      coverPath?: string | null;
      accentColor?: string;
    }
  ): Promise<PlaylistDto> {
    const existing = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!existing) {
      throw new NotFoundError('Không tìm thấy playlist.');
    }
    if (existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền chỉnh sửa playlist này.');
    }

    let validatedCover: string | null | undefined = undefined;
    if (data.coverPath !== undefined) {
      validatedCover =
        data.coverPath && data.coverPath.trim() !== ''
          ? await validateDataUriImage(data.coverPath)
          : null;
    }

    await prisma.playlist.update({
      where: { id: playlistId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(validatedCover !== undefined ? { coverPath: validatedCover } : {}),
        ...(data.accentColor !== undefined ? { accentColor: data.accentColor } : {}),
      },
    });

    return this.getById(actor, playlistId);
  },

  async remove(actor: SafeUser, playlistId: string) {
    const existing = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!existing) {
      throw new NotFoundError('Không tìm thấy playlist.');
    }
    if (existing.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền xóa playlist này.');
    }

    // Only deletes Playlist + PlaylistSong join rows + ShareLinks; Song records & audio files stay untouched
    await prisma.playlist.delete({ where: { id: playlistId } });
    return { id: playlistId, deleted: true };
  },

  async addSong(actor: SafeUser, playlistId: string, songId: string): Promise<PlaylistDto> {
    const [playlist, song] = await Promise.all([
      prisma.playlist.findUnique({ where: { id: playlistId } }),
      prisma.song.findUnique({ where: { id: songId } }),
    ]);

    if (!playlist) {
      throw new NotFoundError('Không tìm thấy playlist.');
    }
    if (playlist.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền thêm bài hát vào playlist này.');
    }
    if (!song || song.isDeleted) {
      throw new NotFoundError('Không tìm thấy bài hát.');
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.playlistSong.findUnique({
        where: { playlistId_songId: { playlistId, songId } },
      });
      if (existing) {
        throw new ConflictError('Bài hát này đã có trong playlist.');
      }

      const maxPos = await tx.playlistSong.aggregate({
        where: { playlistId },
        _max: { position: true },
      });
      const nextPosition = (maxPos._max.position ?? -1) + 1;

      await tx.playlistSong.create({
        data: {
          playlistId,
          songId,
          position: nextPosition,
        },
      });

      await tx.playlist.update({
        where: { id: playlistId },
        data: { updatedAt: new Date() },
      });
    });

    return this.getById(actor, playlistId);
  },

  async removeSong(actor: SafeUser, playlistId: string, songId: string): Promise<PlaylistDto> {
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId } });
    if (!playlist) {
      throw new NotFoundError('Không tìm thấy playlist.');
    }
    if (playlist.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền xóa bài hát khỏi playlist này.');
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.playlistSong.findUnique({
        where: { playlistId_songId: { playlistId, songId } },
      });
      if (!existing) {
        throw new NotFoundError('Bài hát không nằm trong playlist này.');
      }

      await tx.playlistSong.delete({
        where: { id: existing.id },
      });

      // Compact remaining positions cleanly
      const remaining = await tx.playlistSong.findMany({
        where: { playlistId },
        orderBy: { position: 'asc' },
      });
      for (let idx = 0; idx < remaining.length; idx += 1) {
        if (remaining[idx].position !== idx) {
          await tx.playlistSong.update({
            where: { id: remaining[idx].id },
            data: { position: idx },
          });
        }
      }

      await tx.playlist.update({
        where: { id: playlistId },
        data: { updatedAt: new Date() },
      });
    });

    return this.getById(actor, playlistId);
  },

  async reorderSongs(actor: SafeUser, playlistId: string, songIds: string[]): Promise<PlaylistDto> {
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      include: {
        items: {
          where: { song: { isDeleted: false } },
          orderBy: { position: 'asc' },
        },
      },
    });

    if (!playlist) {
      throw new NotFoundError('Không tìm thấy playlist.');
    }
    if (playlist.ownerId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền sắp xếp lại playlist này.');
    }

    const currentIds = new Set(playlist.items.map((i) => i.songId));
    if (
      songIds.length !== currentIds.size ||
      songIds.some((id) => !currentIds.has(id))
    ) {
      throw new BadRequestError(
        'Danh sách bài hát sắp xếp không khớp với danh sách hiện tại của playlist.'
      );
    }

    await prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < songIds.length; idx += 1) {
        await tx.playlistSong.update({
          where: {
            playlistId_songId: {
              playlistId,
              songId: songIds[idx],
            },
          },
          data: { position: idx },
        });
      }

      await tx.playlist.update({
        where: { id: playlistId },
        data: { updatedAt: new Date() },
      });
    });

    return this.getById(actor, playlistId);
  },
};
