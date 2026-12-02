import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 90).default(168),
  SESSION_IDLE_TIMEOUT_HOURS: z.coerce.number().int().min(1).max(24 * 30).default(24),
  ADMIN_IDLE_TIMEOUT_HOURS: z.coerce.number().int().min(1).max(24 * 7).default(4),
  MAX_CONCURRENT_SESSIONS_PER_USER: z.coerce.number().int().min(1).max(50).default(5),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  MFA_ENCRYPTION_KEY: z.string().optional(),
  ADMIN_REQUIRE_MFA: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  STORAGE_DRIVER: z.enum(['filesystem', 's3']).optional(),
  STORAGE_ROOT: z.string().min(1).default('./storage'),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('us-east-005'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  SERVE_CLIENT: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  CLIENT_DIST_DIR: z.string().default('../client/dist'),
  MAX_UPLOAD_FILE_SIZE_MB: z.coerce.number().int().min(1).max(500).default(100),
  MAX_COVER_SIZE_MB: z.coerce.number().int().min(1).max(20).default(5),
  MAX_BATCH_UPLOAD_FILES: z.coerce.number().int().min(1).max(50).default(20),
  MAX_ACTIVE_SHARES_PER_MEMBER: z.coerce.number().int().min(1).max(200).default(20),
  MAX_MEMBER_SHARE_TTL_HOURS: z.coerce.number().int().min(1).max(8760).default(720), // 30 days
  DEFAULT_MEMBER_SHARE_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168), // 7 days
  MAX_CONCURRENT_STREAMS_PER_IP: z.coerce.number().int().min(1).max(100).default(6),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Never print raw process.env or secret values — only field validation messages
  console.error('[config] Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;
const corsOrigins = data.CORS_ORIGINS.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// Auto-select S3 driver if all S3 credentials are configured and STORAGE_DRIVER is not explicitly set
const storageDriver: 'filesystem' | 's3' =
  data.STORAGE_DRIVER ??
  (data.S3_ENDPOINT && data.S3_BUCKET && data.S3_ACCESS_KEY_ID && data.S3_SECRET_ACCESS_KEY
    ? 's3'
    : 'filesystem');

// Production-only hardening checks (never log secret values)
if (data.NODE_ENV === 'production') {
  const prodErrors: string[] = [];

  if (corsOrigins.length === 0) {
    prodErrors.push('CORS_ORIGINS must contain at least one allowed origin in production.');
  }
  for (const origin of corsOrigins) {
    if (!/^https?:\/\/[^/\s]+$/i.test(origin)) {
      prodErrors.push(`CORS_ORIGINS contains invalid origin format: "${origin}".`);
    }
  }

  // Reject obvious placeholder passwords in DATABASE_URL without printing the URL
  if (/CHANGE_ME|mymusic_dev|:postgres@|:password@/i.test(data.DATABASE_URL)) {
    prodErrors.push('DATABASE_URL appears to use a placeholder or development password.');
  }

  if (data.COOKIE_SAME_SITE === 'none' && !data.COOKIE_SECURE) {
    prodErrors.push('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.');
  }

  if (
    !data.MFA_ENCRYPTION_KEY ||
    data.MFA_ENCRYPTION_KEY.length < 32 ||
    /CHANGE_ME|dev-only/i.test(data.MFA_ENCRYPTION_KEY)
  ) {
    prodErrors.push(
      'MFA_ENCRYPTION_KEY must be set to a strong secret (>= 32 chars) in production.'
    );
  }

  if (
    storageDriver === 's3' &&
    (!data.S3_ENDPOINT || !data.S3_BUCKET || !data.S3_ACCESS_KEY_ID || !data.S3_SECRET_ACCESS_KEY)
  ) {
    prodErrors.push(
      'STORAGE_DRIVER=s3 requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.'
    );
  }

  if (prodErrors.length > 0) {
    console.error('[config] Production security validation failed:');
    for (const err of prodErrors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
}

export const env = {
  ...data,
  storageDriver,
  s3ForcePathStyle: Boolean(data.S3_FORCE_PATH_STYLE),
  serveClient: Boolean(data.SERVE_CLIENT),
  isProduction: data.NODE_ENV === 'production',
  isTest: data.NODE_ENV === 'test',
  cookieSecure:
    data.NODE_ENV === 'production'
      ? process.env.COOKIE_SECURE !== 'false'
      : Boolean(data.COOKIE_SECURE),
  cookieSameSite: data.COOKIE_SAME_SITE,
  corsOrigins,
  mfaEncryptionKey:
    data.MFA_ENCRYPTION_KEY || 'dev-only-local-mfa-encryption-key-not-for-production',
  adminRequireMfa:
    data.ADMIN_REQUIRE_MFA !== undefined
      ? data.ADMIN_REQUIRE_MFA
      : data.NODE_ENV === 'production',
};
