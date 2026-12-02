import { z } from 'zod';
import { UserRole, UserStatus } from '@prisma/client';

export const uuidParamSchema = z.object({
  id: z.string().uuid('ID phải là UUID hợp lệ'),
});

const playbackSettingsSchema = z.object({
  autoPlay: z.boolean().optional(),
  crossfadeSeconds: z.number().int().min(0).max(12).optional(),
  normalizeVolume: z.boolean().optional(),
  highQualityStreaming: z.boolean().optional(),
});

export const updateMeSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  bio: z.string().trim().max(300).optional(),
  avatar: z.string().max(360_000).nullable().optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  compactMode: z.boolean().optional(),
  playbackSettings: playbackSettingsSchema.optional(),
});

export const adminCreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.-]{3,32}$/, 'Username gồm 3-32 ký tự chữ thường, số, _, ., -'),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(255),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự (12 ký tự cho ADMIN)').max(200),
  displayName: z.string().trim().min(1, 'Tên hiển thị là bắt buộc').max(80),
  role: z.nativeEnum(UserRole).default(UserRole.MEMBER),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const updateUserRoleSchema = z.object({
  role: z.nativeEnum(UserRole),
});

export const updateUserStatusSchema = z.object({
  status: z.nativeEnum(UserStatus),
});

export const listUsersQuerySchema = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
