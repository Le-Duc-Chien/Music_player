import { z } from 'zod';
import { AudioFormat } from '@prisma/client';

export const createSongSchema = z.object({
  title: z.string().trim().min(1, 'Tên bài hát không được để trống').max(200),
  artist: z.string().trim().min(1).max(200).optional().default('Unknown Artist'),
  albumId: z.string().uuid('albumId phải là UUID hợp lệ').nullable().optional(),
  duration: z.number().int().min(0).max(86400).optional().default(0),
  format: z.nativeEnum(AudioFormat).optional().default(AudioFormat.MP3),
  fileName: z.string().trim().max(255).optional().default(''),
  fileSize: z.number().int().min(0).optional().default(0),
  coverPath: z.string().max(360_000).nullable().optional(),
});

export const updateSongSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  artist: z.string().trim().min(1).max(200).optional(),
  albumId: z.string().uuid('albumId phải là UUID hợp lệ').nullable().optional(),
  duration: z.number().int().min(0).max(86400).optional(),
  format: z.nativeEnum(AudioFormat).optional(),
  coverPath: z.string().max(360_000).nullable().optional(),
});

export const uploadMetadataOverrideSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  artist: z.string().trim().min(1).max(200).optional(),
  albumId: z.string().uuid('albumId phải là UUID hợp lệ').nullable().optional(),
});

export const listSongsQuerySchema = z.object({
  search: z.string().trim().optional(),
  albumId: z.string().trim().optional(),
  includeDeleted: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  sortBy: z.enum(['title', 'artist', 'duration', 'createdAt', 'playCount']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
