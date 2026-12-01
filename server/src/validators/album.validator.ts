import { z } from 'zod';

export const createAlbumSchema = z.object({
  name: z.string().trim().min(1, 'Tên album không được để trống').max(150),
  description: z.string().trim().max(1000).optional().default(''),
  coverPath: z.string().max(2_000_000).nullable().optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const updateAlbumSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(1000).optional(),
  coverPath: z.string().max(2_000_000).nullable().optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const listAlbumsQuerySchema = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
