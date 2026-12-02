import type { NextFunction, Request, Response } from 'express';
import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { sha256, timingSafeEqualHex } from '../utils/crypto.js';
import { AppError, ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { serializeUser } from '../utils/serializers.js';
import { logSecurityEvent } from '../utils/securityLog.js';

export const SESSION_COOKIE_NAME = 'mymusic_session';
export const CSRF_COOKIE_NAME = 'mymusic_csrf';

const LAST_ACTIVE_TOUCH_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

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

async function authenticateSession(
  req: Request,
  res: Response,
  next: NextFunction,
  options: { allowMfaPending: boolean }
) {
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

    const now = Date.now();
    if (session.expiresAt.getTime() <= now) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      clearAuthCookies(res);
      return next(new UnauthorizedError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'));
    }

    // Idle timeout enforcement (FIND-008)
    const idleHours =
      session.user.role === UserRole.ADMIN
        ? env.ADMIN_IDLE_TIMEOUT_HOURS
        : env.SESSION_IDLE_TIMEOUT_HOURS;
    const idleTimeoutMs = idleHours * 60 * 60 * 1000;
    if (now - session.lastActiveAt.getTime() > idleTimeoutMs) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      clearAuthCookies(res);
      return next(
        new UnauthorizedError('Phiên đăng nhập đã hết hạn do không hoạt động. Vui lòng đăng nhập lại.')
      );
    }

    if (session.user.status !== UserStatus.ACTIVE) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      clearAuthCookies(res);
      return next(new ForbiddenError('Tài khoản của bạn đã bị vô hiệu hóa.'));
    }

    // Block MFA-pending sessions from calling any regular API (FIND-001)
    if (session.mfaPending && !options.allowMfaPending) {
      return next(
        new AppError(403, 'MFA_REQUIRED', 'Vui lòng hoàn tất xác thực hai lớp (MFA) để tiếp tục.')
      );
    }

    // Enforce mandatory MFA enrollment for ADMIN when ADMIN_REQUIRE_MFA is enabled
    if (
      env.adminRequireMfa &&
      session.user.role === UserRole.ADMIN &&
      !session.user.mfaEnabled &&
      !options.allowMfaPending
    ) {
      return next(
        new AppError(
          403,
          'MFA_SETUP_REQUIRED',
          'Tài khoản Quản trị viên bắt buộc thiết lập MFA trước khi sử dụng hệ thống.'
        )
      );
    }

    // Throttled touch of lastActiveAt
    if (now - session.lastActiveAt.getTime() >= LAST_ACTIVE_TOUCH_INTERVAL_MS) {
      await prisma.session
        .update({
          where: { id: session.id },
          data: { lastActiveAt: new Date(now) },
        })
        .catch(() => {});
    }

    req.user = serializeUser(session.user);
    req.sessionRecord = {
      id: session.id,
      userId: session.userId,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      lastActiveAt: session.lastActiveAt,
      mfaPending: session.mfaPending,
      mfaAttempts: session.mfaAttempts,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  return authenticateSession(req, res, next, { allowMfaPending: false });
}

export function requireAuthAllowMfaPending(req: Request, res: Response, next: NextFunction) {
  return authenticateSession(req, res, next, { allowMfaPending: true });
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
    logSecurityEvent('CSRF_FAILED', {
      userId: req.sessionRecord.userId,
      method: req.method,
      path: req.originalUrl,
      ip: req.ip,
    });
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
