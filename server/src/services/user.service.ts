import { Prisma, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { hashPassword } from '../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { serializeUser } from '../utils/serializers.js';

export const userService = {
  async getById(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError('Không tìm thấy người dùng.');
    return serializeUser(user);
  },

  async updateMe(
    userId: string,
    data: {
      displayName?: string;
      bio?: string;
      avatar?: string | null;
      avatarColor?: string;
      accentColor?: string;
      compactMode?: boolean;
      playbackSettings?: Record<string, unknown>;
    }
  ) {
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundError('Không tìm thấy người dùng.');

    const mergedPlayback = data.playbackSettings
      ? {
          ...((existing.playbackSettings as Record<string, unknown>) ?? {}),
          ...data.playbackSettings,
        }
      : undefined;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
        ...(data.bio !== undefined ? { bio: data.bio } : {}),
        ...(data.avatar !== undefined ? { avatar: data.avatar } : {}),
        ...(data.avatarColor !== undefined ? { avatarColor: data.avatarColor } : {}),
        ...(data.accentColor !== undefined ? { accentColor: data.accentColor } : {}),
        ...(data.compactMode !== undefined ? { compactMode: data.compactMode } : {}),
        ...(mergedPlayback !== undefined
          ? { playbackSettings: mergedPlayback as Prisma.InputJsonValue }
          : {}),
      },
    });

    return serializeUser(updated);
  },

  async listUsers(params: { search?: string; page: number; limit: number }) {
    const where: Prisma.UserWhereInput = params.search
      ? {
          OR: [
            { username: { contains: params.search, mode: 'insensitive' } },
            { email: { contains: params.search, mode: 'insensitive' } },
            { displayName: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const skip = (params.page - 1) * params.limit;
    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: params.limit,
      }),
    ]);

    return {
      items: users.map(serializeUser),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async createUser(input: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
    avatarColor?: string;
    accentColor?: string;
  }) {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ username: input.username }, { email: input.email }],
      },
    });
    if (existing) {
      throw new ConflictError('Tên đăng nhập hoặc email đã tồn tại.');
    }

    const passwordHash = await hashPassword(input.password);
    const accent = input.accentColor ?? input.avatarColor ?? '#1DB954';

    const created = await prisma.user.create({
      data: {
        username: input.username,
        email: input.email,
        passwordHash,
        displayName: input.displayName,
        role: input.role,
        status: UserStatus.ACTIVE,
        avatarColor: input.avatarColor ?? accent,
        accentColor: accent,
      },
    });

    return serializeUser(created);
  },

  async updateRole(targetUserId: string, actorUserId: string, role: UserRole) {
    if (targetUserId === actorUserId && role !== UserRole.ADMIN) {
      throw new BadRequestError('Không thể tự hạ quyền Admin của chính mình.');
    }
    const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) throw new NotFoundError('Không tìm thấy tài khoản.');

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: { role },
    });
    return serializeUser(updated);
  },

  async updateStatus(targetUserId: string, actorUserId: string, status: UserStatus) {
    if (targetUserId === actorUserId && status !== UserStatus.ACTIVE) {
      throw new BadRequestError('Không thể tự vô hiệu hóa tài khoản đang đăng nhập.');
    }
    const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) throw new NotFoundError('Không tìm thấy tài khoản.');

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: { status },
    });

    // Immediately invalidate all active sessions if user is disabled
    if (status === UserStatus.DISABLED) {
      await prisma.session.deleteMany({ where: { userId: targetUserId } });
    }

    return serializeUser(updated);
  },

  async deleteUser(targetUserId: string, actorUserId: string) {
    if (targetUserId === actorUserId) {
      throw new BadRequestError('Không thể tự xóa tài khoản đang đăng nhập.');
    }
    const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) throw new NotFoundError('Không tìm thấy tài khoản.');

    await prisma.user.delete({ where: { id: targetUserId } });
  },
};
