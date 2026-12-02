-- ==============================================================================
-- Migration: 20261202112000_security_remediation
-- Non-destructive security remediation schema upgrade:
--   1. FIND-001: Admin TOTP MFA columns on users + mfa_recovery_codes table
--   2. FIND-008: Session idle timeout (last_active_at) & MFA pending state
--   3. FIND-007: Hash existing ShareLink plaintext tokens -> token_hash + token_prefix
-- ==============================================================================

-- 1. Users: MFA fields
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "mfa_secret_enc" TEXT,
  ADD COLUMN IF NOT EXISTS "mfa_pending_secret_enc" TEXT,
  ADD COLUMN IF NOT EXISTS "mfa_last_used_step" INTEGER;

-- 2. Sessions: MFA pending state, OTP attempt counter & idle timeout tracking
ALTER TABLE "sessions"
  ADD COLUMN IF NOT EXISTS "mfa_pending" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "mfa_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 3. MFA Recovery Codes table
CREATE TABLE IF NOT EXISTS "mfa_recovery_codes" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "code_hash" VARCHAR(64) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "mfa_recovery_codes_user_id_idx" ON "mfa_recovery_codes"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "mfa_recovery_codes_user_id_code_hash_key" ON "mfa_recovery_codes"("user_id", "code_hash");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'mfa_recovery_codes_user_id_fkey'
  ) THEN
    ALTER TABLE "mfa_recovery_codes"
      ADD CONSTRAINT "mfa_recovery_codes_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. ShareLinks: non-destructive migration from plaintext token -> SHA-256 token_hash + token_prefix
ALTER TABLE "share_links"
  ADD COLUMN IF NOT EXISTS "token_hash" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "token_prefix" VARCHAR(12);

-- Backfill existing rows safely using PostgreSQL built-in sha256()
UPDATE "share_links"
SET
  "token_hash" = encode(sha256(convert_to("token", 'UTF8')), 'hex'),
  "token_prefix" = left("token", 8)
WHERE "token_hash" IS NULL;

ALTER TABLE "share_links"
  ALTER COLUMN "token_hash" SET NOT NULL,
  ALTER COLUMN "token_prefix" SET NOT NULL;

DROP INDEX IF EXISTS "share_links_token_key";
CREATE UNIQUE INDEX IF NOT EXISTS "share_links_token_hash_key" ON "share_links"("token_hash");

ALTER TABLE "share_links"
  DROP COLUMN IF EXISTS "token";
