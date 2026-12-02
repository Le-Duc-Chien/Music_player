import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

/**
 * Operator recovery CLI when an ADMIN loses both their TOTP authenticator device
 * and all recovery codes. Run directly on the Cloud VM via Docker exec:
 *   docker exec -it mymusic-backend node dist/scripts/reset-mfa.js <username> --confirm
 */
const prisma = new PrismaClient();

async function main() {
  const username = process.argv[2]?.trim().toLowerCase();
  const confirm = process.argv[3];

  if (!username || confirm !== '--confirm') {
    console.error('Usage: tsx scripts/reset-mfa.ts <username> --confirm');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    console.error(`[ERROR] User "${username}" not found.`);
    process.exit(1);
  }

  const [, , deletedSessions] = await prisma.$transaction([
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
    prisma.session.deleteMany({ where: { userId: user.id } }),
  ]);

  console.log(
    `[OK] MFA reset for "${username}" and ${deletedSessions.count} active session(s) revoked. Re-enroll MFA on next login.`
  );
}

main()
  .catch((err) => {
    console.error('[ERROR] Failed to reset MFA:', err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
