import { env } from '../config/env.js';

export type SecurityEventType =
  | 'AUTH_FAILED'
  | 'AUTH_LOCKED'
  | 'MFA_SETUP_STARTED'
  | 'MFA_ENABLED'
  | 'MFA_VERIFIED'
  | 'MFA_FAILED'
  | 'MFA_RECOVERY_USED'
  | 'MFA_DISABLED'
  | 'PASSWORD_CHANGED'
  | 'SESSION_LOGOUT_ALL'
  | 'CSRF_FAILED'
  | 'USER_CREATED'
  | 'USER_ROLE_CHANGED'
  | 'USER_STATUS_CHANGED'
  | 'USER_DELETED'
  | 'SHARE_CREATED'
  | 'SHARE_REVOKED'
  | 'SONG_PERMANENT_DELETE';

function sanitizeLogValue(value: unknown): string {
  if (value === undefined || value === null) return 'none';
  return String(value)
    .slice(0, 80)
    .replace(/[\r\n\t=]/g, '_');
}

/**
 * Structured security audit logger (OWASP Logging Cheat Sheet).
 * NEVER pass passwords, password hashes, session tokens, MFA secrets, or raw share tokens.
 */
export function logSecurityEvent(
  event: SecurityEventType,
  fields: Record<string, string | number | boolean | undefined | null>
) {
  if (env.isTest) return;
  const pairs = Object.entries(fields)
    .map(([k, v]) => `${k}=${sanitizeLogValue(v)}`)
    .join(' ');
  const line = `[SECURITY] ${event} timestamp=${new Date().toISOString()}${pairs ? ` ${pairs}` : ''}`;
  if (
    event === 'AUTH_FAILED' ||
    event === 'AUTH_LOCKED' ||
    event === 'MFA_FAILED' ||
    event === 'CSRF_FAILED'
  ) {
    console.warn(line);
  } else {
    console.info(line);
  }
}
