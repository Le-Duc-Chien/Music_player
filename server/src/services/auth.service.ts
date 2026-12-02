import { UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { generateRandomToken, sha256, verifyPassword } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { serializeUser } from '../utils/serializers.js';
import type { LoginInput } from '../validators/auth.validator.js';

function logAuthFailure(reason: string, identifier: string, ipAddress?: string) {
  if (env.isTest) return;
  // Never log passwords, hashes, or session tokens
  const safeId = identifier.slice(0, 64).replace(/[\r\n]/g, '');
  const safeIp = (ipAddress ?? 'unknown').slice(0, 64).replace(/[\r\n]/g, '');
  console.warn(
    `[SECURITY] AUTH_FAILED timestamp=${new Date().toISOString()} reason=${reason} identifier=${safeId} ip=${safeIp}`
  );
}

export const authService = {
  async login(input: LoginInput, meta: { userAgent?: string; ipAddress?: string }) {
    const identifier = input.username.trim().toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier }],
      },
    });

    if (!user) {
      logAuthFailure('USER_NOT_FOUND', identifier, meta.ipAddress);
      throw new UnauthorizedError('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      logAuthFailure('ACCOUNT_DISABLED', identifier, meta.ipAddress);
      throw new ForbiddenError('Tài khoản này đã bị vô hiệu hóa.');
    }

    const isValid = await verifyPassword(user.passwordHash, input.password);
    if (!isValid) {
      logAuthFailure('INVALID_PASSWORD', identifier, meta.ipAddress);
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
