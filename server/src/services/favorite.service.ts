import { prisma } from '../config/prisma.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { serializeSong } from '../utils/serializers.js';
import type { SafeUser } from '../types/express.js';

export const favoriteService = {
  async list(actor: SafeUser) {
    const rows = await prisma.favorite.findMany({
      where: {
        userId: actor.id,
        song: { isDeleted: false },
      },
      orderBy: { createdAt: 'desc' },
      include: { song: true },
    });

    return rows.map((row) => ({
      id: row.id,
      songId: row.songId,
      favoritedAt: row.createdAt,
      song: serializeSong(row.song),
    }));
  },

  async add(actor: SafeUser, songId: string) {
    const song = await prisma.song.findUnique({ where: { id: songId } });
    if (!song || song.isDeleted) {
      throw new NotFoundError('Không tìm thấy bài hát.');
    }

    const existing = await prisma.favorite.findUnique({
      where: { userId_songId: { userId: actor.id, songId } },
    });
    if (existing) {
      throw new ConflictError('Bài hát đã có trong danh sách yêu thích.');
    }

    const created = await prisma.favorite.create({
      data: {
        userId: actor.id,
        songId,
      },
      include: { song: true },
    });

    return {
      id: created.id,
      songId: created.songId,
      favoritedAt: created.createdAt,
      song: serializeSong(created.song),
    };
  },

  async remove(actor: SafeUser, songId: string) {
    const existing = await prisma.favorite.findUnique({
      where: { userId_songId: { userId: actor.id, songId } },
    });
    if (!existing) {
      throw new NotFoundError('Bài hát không có trong danh sách yêu thích.');
    }

    await prisma.favorite.delete({ where: { id: existing.id } });
    return { songId, favorited: false };
  },
};
