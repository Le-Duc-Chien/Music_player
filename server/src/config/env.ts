import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 90).default(168),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  STORAGE_ROOT: z.string().min(1).default('./storage'),
  MAX_UPLOAD_FILE_SIZE_MB: z.coerce.number().int().min(1).max(500).default(100),
  MAX_COVER_SIZE_MB: z.coerce.number().int().min(1).max(20).default(5),
  MAX_BATCH_UPLOAD_FILES: z.coerce.number().int().min(1).max(50).default(20),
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
  isProduction: data.NODE_ENV === 'production',
  isTest: data.NODE_ENV === 'test',
  // Respect explicit COOKIE_SECURE=false only if explicitly set for temporary HTTP IP testing; default true in production
  cookieSecure:
    data.NODE_ENV === 'production'
      ? process.env.COOKIE_SECURE !== 'false'
      : Boolean(data.COOKIE_SECURE),
  cookieSameSite: data.COOKIE_SAME_SITE,
  corsOrigins,
};
