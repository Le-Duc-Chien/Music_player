import { z } from 'zod';

export const recordHistorySchema = z.object({
  songId: z.string().uuid('ID bài hát không hợp lệ.'),
  playedSeconds: z.coerce
    .number()
    .int()
    .min(0, 'Thời lượng nghe phải >= 0.')
    .max(86400),
});

export const listHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
