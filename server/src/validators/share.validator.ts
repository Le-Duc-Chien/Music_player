import { z } from 'zod';

export const createShareSchema = z
  .object({
    targetType: z.enum(['SONG', 'PLAYLIST']),
    songId: z.string().uuid('ID bài hát không hợp lệ.').optional(),
    playlistId: z.string().uuid('ID playlist không hợp lệ.').optional(),
    expiresInHours: z.coerce.number().positive().max(8760).nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.targetType === 'SONG' && !data.songId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['songId'],
        message: 'Vui lòng chọn bài hát cần chia sẻ.',
      });
    }
    if (data.targetType === 'PLAYLIST' && !data.playlistId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['playlistId'],
        message: 'Vui lòng chọn playlist cần chia sẻ.',
      });
    }
  });

export const updateShareSchema = z.object({
  isActive: z.boolean().optional(),
  expiresInHours: z.coerce.number().positive().max(8760).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});
