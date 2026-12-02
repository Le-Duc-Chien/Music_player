import { z } from 'zod';

const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Màu sắc phải là mã hex hợp lệ (VD: #1DB954).');

export const createPlaylistSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên playlist không được để trống.')
    .max(150, 'Tên playlist tối đa 150 ký tự.'),
  description: z.string().trim().max(1000).optional().default(''),
  coverPath: z.string().max(2_000_000).nullable().optional(),
  accentColor: hexColorSchema.optional().default('#1DB954'),
  songId: z.string().uuid('ID bài hát không hợp lệ.').optional(),
});

export const updatePlaylistSchema = z.object({
  name: z.string().trim().min(1, 'Tên playlist không được để trống.').max(150).optional(),
  description: z.string().trim().max(1000).optional(),
  coverPath: z.string().max(2_000_000).nullable().optional(),
  accentColor: hexColorSchema.optional(),
});

export const addSongToPlaylistSchema = z.object({
  songId: z.string().uuid('ID bài hát không hợp lệ.'),
});

export const reorderPlaylistSongsSchema = z.object({
  songIds: z
    .array(z.string().uuid('ID bài hát không hợp lệ.'))
    .min(1, 'Danh sách sắp xếp phải có ít nhất 1 bài hát.')
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Danh sách sắp xếp không được chứa bài hát trùng lặp.',
    }),
});

export const listPlaylistsQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
