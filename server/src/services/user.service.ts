import { Prisma, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { getStorage } from '../storage/storage.factory.js';
import { hashPassword } from '../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { validateDataUriImage } from '../utils/fileValidation.js';
import { assertStrongPassword } from '../utils/passwordPolicy.js';
import { logSecurityEvent } from '../utils/securityLog.js';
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

    // FIND-003: Strictly validate inline avatar Data URI (magic bytes, MIME, pixel bounds)
    let validatedAvatar: string | null | undefined = undefined;
    if (data.avatar !== undefined) {
      validatedAvatar =
        data.avatar && data.avatar.trim() !== ''
          ? await validateDataUriImage(data.avatar)
          : null;
    }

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
        ...(validatedAvatar !== undefined ? { avatar: validatedAvatar } : {}),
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
    // FIND-005: Enforce role-aware password policy (8+ MEMBER, 12+ ADMIN, reject common passwords)
    assertStrongPassword(input.password, input.role, {
      username: input.username,
      email: input.email,
    });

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

    logSecurityEvent('USER_CREATED', {
      targetUserId: created.id,
      role: created.role,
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

    // FIND-008: Revoke active sessions when a user's privilege level changes
    if (existing.role !== role) {
      await prisma.session.deleteMany({ where: { userId: targetUserId } });
      logSecurityEvent('USER_ROLE_CHANGED', {
        actorUserId,
        targetUserId,
        fromRole: existing.role,
        toRole: role,
      });
    }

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

    logSecurityEvent('USER_STATUS_CHANGED', {
      actorUserId,
      targetUserId,
      status,
    });

    return serializeUser(updated);
  },

  async deleteUser(targetUserId: string, actorUserId: string) {
    if (targetUserId === actorUserId) {
      throw new BadRequestError('Không thể tự xóa tài khoản đang đăng nhập.');
    }
    const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) throw new NotFoundError('Không tìm thấy tài khoản.');

    // FIND-017: Collect physical storage keys before cascade deletion so no orphan files remain
    const ownedSongs = await prisma.song.findMany({
      where: { ownerId: targetUserId },
      select: { storagePath: true, embeddedCoverPath: true, manualCoverPath: true },
    });

    await prisma.user.delete({ where: { id: targetUserId } });

    const storage = getStorage();
    for (const s of ownedSongs) {
      if (s.storagePath) {
        const refs = await prisma.song.count({ where: { storagePath: s.storagePath } });
        if (refs === 0) await storage.deleteKey(s.storagePath).catch(() => {});
      }
      if (s.embeddedCoverPath) {
        const refs = await prisma.song.count({ where: { embeddedCoverPath: s.embeddedCoverPath } });
        if (refs === 0) await storage.deleteKey(s.embeddedCoverPath).catch(() => {});
      }
      if (s.manualCoverPath) {
        const refs = await prisma.song.count({ where: { manualCoverPath: s.manualCoverPath } });
        if (refs === 0) await storage.deleteKey(s.manualCoverPath).catch(() => {});
      }
    }

    logSecurityEvent('USER_DELETED', {
      actorUserId,
      targetUserId,
      cleanedSongs: ownedSongs.length,
    });
  },
};
