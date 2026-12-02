import { prisma } from '../config/prisma.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { serializeSong } from '../utils/serializers.js';
import type { SafeUser } from '../types/express.js';

// Prevent duplicate history rows if play events fire multiple times within 60 seconds
const DUPLICATE_COOLDOWN_MS = 60_000;

export function getMinValidListenSeconds(durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 1;
  }
  return Math.min(30, Math.max(1, Math.ceil(durationSeconds * 0.5)));
}

export const historyService = {
  async list(actor: SafeUser, params: { page: number; limit: number }) {
    const where = {
      userId: actor.id,
      song: { isDeleted: false },
    };

    const skip = (params.page - 1) * params.limit;
    const [total, entries] = await Promise.all([
      prisma.listeningHistory.count({ where }),
      prisma.listeningHistory.findMany({
        where,
        orderBy: { playedAt: 'desc' },
        skip,
        take: params.limit,
        include: {
          song: {
            include: {
              album: {
                select: { id: true, name: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      items: entries.map((entry) => ({
        id: entry.id,
        songId: entry.songId,
        playedAt: entry.playedAt,
        playedSeconds: entry.playedSeconds,
        albumName: entry.song.album?.name ?? null,
        song: serializeSong(entry.song),
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async record(actor: SafeUser, data: { songId: string; playedSeconds: number }) {
    const song = await prisma.song.findUnique({ where: { id: data.songId } });
    if (!song || song.isDeleted) {
      throw new NotFoundError('Không tìm thấy bài hát.');
    }

    const minRequired = getMinValidListenSeconds(song.duration);
    if (data.playedSeconds < minRequired) {
      return {
        recorded: false as const,
        reason: 'THRESHOLD_NOT_MET' as const,
        minRequired,
      };
    }

    const cooldownCutoff = new Date(Date.now() - DUPLICATE_COOLDOWN_MS);
    const recentEntry = await prisma.listeningHistory.findFirst({
      where: {
        userId: actor.id,
        songId: data.songId,
        playedAt: { gte: cooldownCutoff },
      },
      orderBy: { playedAt: 'desc' },
    });

    if (recentEntry) {
      return {
        recorded: false as const,
        reason: 'DUPLICATE_COOLDOWN' as const,
        entryId: recentEntry.id,
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const entry = await tx.listeningHistory.create({
        data: {
          userId: actor.id,
          songId: data.songId,
          playedSeconds: data.playedSeconds,
        },
        include: {
          song: {
            include: {
              album: { select: { id: true, name: true } },
            },
          },
        },
      });

      const updatedSong = await tx.song.update({
        where: { id: data.songId },
        data: {
          playCount: { increment: 1 },
          lastPlayedAt: entry.playedAt,
        },
      });

      return { entry, updatedSong };
    });

    return {
      recorded: true as const,
      entry: {
        id: result.entry.id,
        songId: result.entry.songId,
        playedAt: result.entry.playedAt,
        playedSeconds: result.entry.playedSeconds,
        albumName: result.entry.song.album?.name ?? null,
        song: serializeSong(result.updatedSong),
      },
      playCount: result.updatedSong.playCount,
      lastPlayedAt: result.updatedSong.lastPlayedAt,
    };
  },

  async removeOne(actor: SafeUser, entryId: string) {
    const existing = await prisma.listeningHistory.findUnique({ where: { id: entryId } });
    if (!existing) {
      throw new NotFoundError('Không tìm thấy bản ghi lịch sử nghe.');
    }
    if (existing.userId !== actor.id) {
      throw new ForbiddenError('Bạn không có quyền xóa lịch sử nghe của người khác.');
    }

    await prisma.listeningHistory.delete({ where: { id: entryId } });
    return { id: entryId, deleted: true };
  },

  async clearAll(actor: SafeUser) {
    const res = await prisma.listeningHistory.deleteMany({
      where: { userId: actor.id },
    });
    return { deletedCount: res.count };
  },
};
