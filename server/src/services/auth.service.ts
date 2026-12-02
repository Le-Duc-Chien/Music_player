import crypto from 'node:crypto';
import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import {
  generateRandomToken,
  getDummyPasswordHash,
  hashPassword,
  sha256,
  verifyPassword,
} from '../utils/crypto.js';
import {
  AppError,
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from '../utils/errors.js';
import { serializeUser } from '../utils/serializers.js';
import { assertStrongPassword } from '../utils/passwordPolicy.js';
import { logSecurityEvent } from '../utils/securityLog.js';
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  normalizeRecoveryCode,
  verifyTotpCode,
} from '../utils/totp.js';
import type { SafeUser } from '../types/express.js';
import type { ChangePasswordInput, LoginInput } from '../validators/auth.validator.js';

const GENERIC_LOGIN_ERROR = 'Tên đăng nhập hoặc mật khẩu không chính xác.';
const MFA_PENDING_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_MFA_ATTEMPTS_PER_SESSION = 5;

// Per-account soft lockout tracker (FIND-014) — bounded window with cooldown, no account enumeration
const ACCOUNT_LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const ACCOUNT_LOCKOUT_THRESHOLD = 10;
const ACCOUNT_LOCKOUT_COOLDOWN_MS = 15 * 60 * 1000;

interface FailedLoginRecord {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number | null;
}

const accountLoginFailures = new Map<string, FailedLoginRecord>();

export function resetAccountLockoutState() {
  accountLoginFailures.clear();
}

function isAccountLocked(identifier: string): boolean {
  const rec = accountLoginFailures.get(identifier);
  if (!rec) return false;
  const now = Date.now();
  if (rec.lockedUntil && now < rec.lockedUntil) {
    return true;
  }
  if (rec.lockedUntil && now >= rec.lockedUntil) {
    accountLoginFailures.delete(identifier);
    return false;
  }
  if (now - rec.firstAttemptAt > ACCOUNT_LOCKOUT_WINDOW_MS) {
    accountLoginFailures.delete(identifier);
    return false;
  }
  return false;
}

function recordAccountFailure(identifier: string, ipAddress?: string) {
  const now = Date.now();
  const existing = accountLoginFailures.get(identifier);
  if (!existing || now - existing.firstAttemptAt > ACCOUNT_LOCKOUT_WINDOW_MS) {
    accountLoginFailures.set(identifier, {
      count: 1,
      firstAttemptAt: now,
      lockedUntil: null,
    });
    return;
  }
  existing.count += 1;
  if (existing.count >= ACCOUNT_LOCKOUT_THRESHOLD) {
    existing.lockedUntil = now + ACCOUNT_LOCKOUT_COOLDOWN_MS;
    logSecurityEvent('AUTH_LOCKED', {
      identifier,
      attempts: existing.count,
      ip: ipAddress,
    });
  }
}

function clearAccountFailures(identifier: string) {
  accountLoginFailures.delete(identifier);
}

async function enforceConcurrentSessionCap(userId: string) {
  const sessions = await prisma.session.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });

  if (sessions.length > env.MAX_CONCURRENT_SESSIONS_PER_USER) {
    const toDelete = sessions
      .slice(env.MAX_CONCURRENT_SESSIONS_PER_USER)
      .map((s) => s.id);
    await prisma.session.deleteMany({
      where: { id: { in: toDelete } },
    });
  }
}

export const authService = {
  async login(
    input: LoginInput,
    meta: { userAgent?: string; ipAddress?: string; existingRawSessionToken?: string }
  ) {
    const identifier = input.username.trim().toLowerCase();

    // Per-account soft lockout check (FIND-014) — always run dummy hash to avoid timing enumeration
    if (isAccountLocked(identifier)) {
      await verifyPassword(await getDummyPasswordHash(), input.password);
      logSecurityEvent('AUTH_LOCKED', {
        reason: 'ACCOUNT_COOLDOWN',
        identifier,
        ip: meta.ipAddress,
      });
      throw new AppError(
        429,
        'RATE_LIMITED',
        'Quá nhiều lần thử đăng nhập không thành công. Vui lòng thử lại sau 15 phút.'
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier }],
      },
    });

    // FIND-006: Constant-time path — always run Argon2id even when user does not exist
    if (!user) {
      await verifyPassword(await getDummyPasswordHash(), input.password);
      recordAccountFailure(identifier, meta.ipAddress);
      logSecurityEvent('AUTH_FAILED', {
        reason: 'USER_NOT_FOUND',
        identifier,
        ip: meta.ipAddress,
      });
      throw new UnauthorizedError(GENERIC_LOGIN_ERROR);
    }

    // Verify password BEFORE checking disabled status to prevent account enumeration
    const isValid = await verifyPassword(user.passwordHash, input.password);
    if (!isValid) {
      recordAccountFailure(identifier, meta.ipAddress);
      logSecurityEvent('AUTH_FAILED', {
        reason: 'INVALID_PASSWORD',
        identifier,
        ip: meta.ipAddress,
      });
      throw new UnauthorizedError(GENERIC_LOGIN_ERROR);
    }

    if (user.status !== UserStatus.ACTIVE) {
      recordAccountFailure(identifier, meta.ipAddress);
      logSecurityEvent('AUTH_FAILED', {
        reason: 'ACCOUNT_DISABLED',
        identifier,
        ip: meta.ipAddress,
      });
      throw new UnauthorizedError(GENERIC_LOGIN_ERROR);
    }

    clearAccountFailures(identifier);

    // FIND-008: Session rotation on re-login — invalidate existing cookie session if present
    if (meta.existingRawSessionToken) {
      const oldHash = sha256(meta.existingRawSessionToken);
      await prisma.session.deleteMany({ where: { tokenHash: oldHash } }).catch(() => {});
    }

    const rawToken = generateRandomToken(32);
    const tokenHash = sha256(rawToken);
    const csrfToken = generateRandomToken(24);
    const now = new Date();

    // FIND-001: If MFA is enabled, issue a restricted mfa_pending session (10 min TTL)
    if (user.mfaEnabled) {
      const expiresAt = new Date(now.getTime() + MFA_PENDING_TTL_MS);
      await prisma.session.create({
        data: {
          userId: user.id,
          tokenHash,
          csrfToken,
          userAgent: meta.userAgent ?? null,
          ipAddress: meta.ipAddress ?? null,
          mfaPending: true,
          mfaAttempts: 0,
          lastActiveAt: now,
          expiresAt,
        },
      });
      await enforceConcurrentSessionCap(user.id);

      return {
        mfaRequired: true as const,
        mfaSetupRequired: false as const,
        user: null,
        rawToken,
        csrfToken,
        expiresAt,
      };
    }

    const expiresAt = new Date(now.getTime() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        csrfToken,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
        mfaPending: false,
        mfaAttempts: 0,
        lastActiveAt: now,
        expiresAt,
      },
    });
    await enforceConcurrentSessionCap(user.id);

    const mfaSetupRequired = Boolean(
      env.adminRequireMfa && user.role === UserRole.ADMIN && !user.mfaEnabled
    );

    return {
      mfaRequired: false as const,
      mfaSetupRequired,
      user: serializeUser(user),
      rawToken,
      csrfToken,
      expiresAt,
    };
  },

  async setupMfa(actor: SafeUser, ipAddress?: string) {
    if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Chỉ tài khoản Quản trị viên (ADMIN) mới có thể thiết lập MFA.');
    }

    const user = await prisma.user.findUnique({ where: { id: actor.id } });
    if (!user) throw new UnauthorizedError('Không tìm thấy tài khoản.');
    if (user.mfaEnabled) {
      throw new BadRequestError('MFA đã được kích hoạt. Hãy tắt MFA trước khi thiết lập lại.');
    }

    const secret = generateTotpSecret();
    const secretEnc = encryptMfaSecret(secret);

    await prisma.user.update({
      where: { id: user.id },
      data: { mfaPendingSecretEnc: secretEnc },
    });

    logSecurityEvent('MFA_SETUP_STARTED', { userId: user.id, ip: ipAddress });

    return {
      secret,
      otpauthUri: buildOtpAuthUri(user.username, secret),
    };
  },

  async confirmMfa(actor: SafeUser, code: string, ipAddress?: string) {
    if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Chỉ tài khoản Quản trị viên (ADMIN) mới có thể kích hoạt MFA.');
    }

    const user = await prisma.user.findUnique({ where: { id: actor.id } });
    if (!user || !user.mfaPendingSecretEnc) {
      throw new BadRequestError('Vui lòng khởi tạo thiết lập MFA trước khi xác nhận.');
    }

    const plainSecret = decryptMfaSecret(user.mfaPendingSecretEnc);
    const verification = verifyTotpCode(plainSecret, code);
    if (!verification.valid) {
      logSecurityEvent('MFA_FAILED', { userId: user.id, stage: 'confirm', ip: ipAddress });
      throw new BadRequestError('Mã OTP không hợp lệ hoặc đã hết hạn.');
    }

    const recoveryCodes = generateRecoveryCodes(8);
    const recoveryRows = recoveryCodes.map((rc) => ({
      id: crypto.randomUUID(),
      userId: user.id,
      codeHash: sha256(normalizeRecoveryCode(rc)),
    }));

    await prisma.$transaction([
      prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
      prisma.mfaRecoveryCode.createMany({ data: recoveryRows }),
      prisma.user.update({
        where: { id: user.id },
        data: {
          mfaEnabled: true,
          mfaSecretEnc: user.mfaPendingSecretEnc,
          mfaPendingSecretEnc: null,
          mfaLastUsedStep: verification.step,
        },
      }),
    ]);

    logSecurityEvent('MFA_ENABLED', { userId: user.id, ip: ipAddress });

    // Recovery codes are returned ONCE and never retrievable again
    return {
      mfaEnabled: true,
      recoveryCodes,
    };
  },

  async verifyMfaSession(
    sessionRecord: { id: string; userId: string; mfaPending: boolean; mfaAttempts: number },
    code: string,
    meta: { userAgent?: string; ipAddress?: string }
  ) {
    if (!sessionRecord.mfaPending) {
      throw new BadRequestError('Phiên hiện tại không yêu cầu xác minh MFA.');
    }

    if (sessionRecord.mfaAttempts >= MAX_MFA_ATTEMPTS_PER_SESSION) {
      await prisma.session.delete({ where: { id: sessionRecord.id } }).catch(() => {});
      throw new UnauthorizedError(
        'Quá số lần nhập sai mã MFA. Phiên tạm đã bị hủy, vui lòng đăng nhập lại.'
      );
    }

    const user = await prisma.user.findUnique({ where: { id: sessionRecord.userId } });
    if (!user || !user.mfaEnabled || !user.mfaSecretEnc) {
      await prisma.session.delete({ where: { id: sessionRecord.id } }).catch(() => {});
      throw new UnauthorizedError('Trạng thái MFA không hợp lệ. Vui lòng đăng nhập lại.');
    }

    const plainSecret = decryptMfaSecret(user.mfaSecretEnc);
    const totpCheck = verifyTotpCode(plainSecret, code, user.mfaLastUsedStep);

    let verifiedByRecovery = false;
    let matchedRecoveryId: string | null = null;

    if (!totpCheck.valid) {
      // Fallback: check single-use recovery code
      const normalizedRc = normalizeRecoveryCode(code);
      if (normalizedRc.length >= 8) {
        const codeHash = sha256(normalizedRc);
        const rc = await prisma.mfaRecoveryCode.findUnique({
          where: { userId_codeHash: { userId: user.id, codeHash } },
        });
        if (rc && !rc.usedAt) {
          verifiedByRecovery = true;
          matchedRecoveryId = rc.id;
        }
      }
    }

    if (!totpCheck.valid && !verifiedByRecovery) {
      const nextAttempts = sessionRecord.mfaAttempts + 1;
      logSecurityEvent('MFA_FAILED', {
        userId: user.id,
        attempts: nextAttempts,
        ip: meta.ipAddress,
      });

      if (nextAttempts >= MAX_MFA_ATTEMPTS_PER_SESSION) {
        await prisma.session.delete({ where: { id: sessionRecord.id } }).catch(() => {});
        throw new UnauthorizedError(
          'Quá số lần nhập sai mã MFA. Phiên tạm đã bị hủy, vui lòng đăng nhập lại.'
        );
      }

      await prisma.session.update({
        where: { id: sessionRecord.id },
        data: { mfaAttempts: nextAttempts },
      });
      throw new UnauthorizedError('Mã MFA hoặc mã khôi phục không chính xác.');
    }

    // Rotate session token atomically upon successful MFA verification
    const rawToken = generateRandomToken(32);
    const tokenHash = sha256(rawToken);
    const csrfToken = generateRandomToken(24);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      if (totpCheck.valid) {
        await tx.user.update({
          where: { id: user.id },
          data: { mfaLastUsedStep: totpCheck.step },
        });
      }
      if (matchedRecoveryId) {
        await tx.mfaRecoveryCode.update({
          where: { id: matchedRecoveryId },
          data: { usedAt: now },
        });
      }
      await tx.session.delete({ where: { id: sessionRecord.id } }).catch(() => {});
      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash,
          csrfToken,
          userAgent: meta.userAgent ?? null,
          ipAddress: meta.ipAddress ?? null,
          mfaPending: false,
          mfaAttempts: 0,
          lastActiveAt: now,
          expiresAt,
        },
      });
    });

    await enforceConcurrentSessionCap(user.id);

    logSecurityEvent(verifiedByRecovery ? 'MFA_RECOVERY_USED' : 'MFA_VERIFIED', {
      userId: user.id,
      ip: meta.ipAddress,
    });

    const refreshedUser = await prisma.user.findUnique({ where: { id: user.id } });
    return {
      user: serializeUser(refreshedUser ?? user),
      rawToken,
      csrfToken,
      expiresAt,
      usedRecoveryCode: verifiedByRecovery,
    };
  },

  async disableMfa(
    actor: SafeUser,
    currentSessionId: string,
    input: { password: string; code: string },
    ipAddress?: string
  ) {
    const user = await prisma.user.findUnique({ where: { id: actor.id } });
    if (!user || !user.mfaEnabled || !user.mfaSecretEnc) {
      throw new BadRequestError('MFA hiện chưa được kích hoạt.');
    }

    const pwValid = await verifyPassword(user.passwordHash, input.password);
    if (!pwValid) {
      throw new UnauthorizedError('Mật khẩu hiện tại không chính xác.');
    }

    const plainSecret = decryptMfaSecret(user.mfaSecretEnc);
    const totpCheck = verifyTotpCode(plainSecret, input.code, user.mfaLastUsedStep);
    let recoveryMatchId: string | null = null;
    if (!totpCheck.valid) {
      const codeHash = sha256(normalizeRecoveryCode(input.code));
      const rc = await prisma.mfaRecoveryCode.findUnique({
        where: { userId_codeHash: { userId: user.id, codeHash } },
      });
      if (rc && !rc.usedAt) {
        recoveryMatchId = rc.id;
      }
    }

    if (!totpCheck.valid && !recoveryMatchId) {
      logSecurityEvent('MFA_FAILED', { userId: user.id, stage: 'disable', ip: ipAddress });
      throw new UnauthorizedError('Mã MFA hoặc mã khôi phục không chính xác.');
    }

    await prisma.$transaction([
      prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
      prisma.user.update({
        where: { id: user.id },
        data: {
          mfaEnabled: false,
          mfaSecretEnc: null,
          mfaPendingSecretEnc: null,
          mfaLastUsedStep: null,
        },
      }),
      // Revoke all other active sessions
      prisma.session.deleteMany({
        where: { userId: user.id, id: { not: currentSessionId } },
      }),
    ]);

    logSecurityEvent('MFA_DISABLED', { userId: user.id, ip: ipAddress });
    return { mfaEnabled: false };
  },

  async changePassword(
    actor: SafeUser,
    currentSessionId: string,
    input: ChangePasswordInput,
    ipAddress?: string
  ) {
    const user = await prisma.user.findUnique({ where: { id: actor.id } });
    if (!user) throw new UnauthorizedError('Không tìm thấy tài khoản.');

    const currentValid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!currentValid) {
      logSecurityEvent('AUTH_FAILED', {
        reason: 'CHANGE_PASSWORD_WRONG_CURRENT',
        userId: user.id,
        ip: ipAddress,
      });
      throw new UnauthorizedError('Mật khẩu hiện tại không chính xác.');
    }

    assertStrongPassword(input.newPassword, user.role, {
      username: user.username,
      email: user.email,
    });

    if (input.currentPassword === input.newPassword) {
      throw new BadRequestError('Mật khẩu mới không được trùng với mật khẩu hiện tại.');
    }

    const newHash = await hashPassword(input.newPassword);

    // Update password and revoke all other sessions (preserving current authenticated session)
    const [, revoked] = await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      }),
      prisma.session.deleteMany({
        where: {
          userId: user.id,
          id: { not: currentSessionId },
        },
      }),
    ]);

    logSecurityEvent('PASSWORD_CHANGED', {
      userId: user.id,
      revokedSessions: revoked.count,
      ip: ipAddress,
    });

    return {
      message: 'Đã đổi mật khẩu thành công.',
      revokedSessions: revoked.count,
    };
  },

  async logout(sessionId: string) {
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => {});
  },

  async logoutAll(userId: string, ipAddress?: string) {
    const res = await prisma.session.deleteMany({ where: { userId } });
    logSecurityEvent('SESSION_LOGOUT_ALL', {
      userId,
      revokedCount: res.count,
      ip: ipAddress,
    });
    return { revokedSessions: res.count };
  },
};
