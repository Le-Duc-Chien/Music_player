import type { NextFunction, Request, Response } from 'express';
import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { sha256, timingSafeEqualHex } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { serializeUser } from '../utils/serializers.js';

export const SESSION_COOKIE_NAME = 'mymusic_session';
export const CSRF_COOKIE_NAME = 'mymusic_csrf';

export function setAuthCookies(
  res: Response,
  rawSessionToken: string,
  csrfToken: string,
  expiresAt: Date
) {
  const maxAge = Math.max(0, expiresAt.getTime() - Date.now());

  res.cookie(SESSION_COOKIE_NAME, rawSessionToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge,
  });

  // Non-HttpOnly CSRF cookie so SPA can attach it as X-CSRF-Token header
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge,
  });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      return next(new UnauthorizedError('Vui lòng đăng nhập để tiếp tục.'));
    }

    const tokenHash = sha256(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session) {
      clearAuthCookies(res);
      return next(new UnauthorizedError('Phiên đăng nhập không hợp lệ.'));
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      clearAuthCookies(res);
      return next(new UnauthorizedError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'));
    }

    if (session.user.status !== UserStatus.ACTIVE) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      clearAuthCookies(res);
      return next(new ForbiddenError('Tài khoản của bạn đã bị vô hiệu hóa.'));
    }

    req.user = serializeUser(session.user);
    req.sessionRecord = {
      id: session.id,
      userId: session.userId,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireCsrf(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    return next();
  }
  if (!req.sessionRecord) {
    return next(new UnauthorizedError('Phiên đăng nhập không hợp lệ.'));
  }

  const headerToken = req.get('x-csrf-token');
  if (!headerToken || !timingSafeEqualHex(headerToken, req.sessionRecord.csrfToken)) {
    return next(new ForbiddenError('CSRF token không hợp lệ hoặc bị thiếu.'));
  }

  return next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Vui lòng đăng nhập.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new ForbiddenError('Bạn không có quyền truy cập chức năng này.'));
    }
    return next();
  };
}
