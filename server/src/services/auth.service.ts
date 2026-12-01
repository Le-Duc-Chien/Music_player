import { UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { generateRandomToken, sha256, verifyPassword } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { serializeUser } from '../utils/serializers.js';
import type { LoginInput } from '../validators/auth.validator.js';

export const authService = {
  async login(input: LoginInput, meta: { userAgent?: string; ipAddress?: string }) {
    const identifier = input.username.trim().toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier }],
      },
    });

    if (!user) {
      throw new UnauthorizedError('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenError('Tài khoản này đã bị vô hiệu hóa.');
    }

    const isValid = await verifyPassword(user.passwordHash, input.password);
    if (!isValid) {
      throw new UnauthorizedError('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    const rawToken = generateRandomToken(32);
    const tokenHash = sha256(rawToken);
    const csrfToken = generateRandomToken(24);
    const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);

    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        csrfToken,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
        expiresAt,
      },
    });

    return {
      user: serializeUser(user),
      rawToken,
      csrfToken,
      expiresAt,
    };
  },

  async logout(sessionId: string) {
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => {});
  },
};
