import 'dotenv/config';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/utils/crypto.js';

const prisma = new PrismaClient();

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    process.stdout.write(question);
    let value = '';
    const onData = (char: Buffer) => {
      const str = char.toString('utf8');
      if (str === '\r' || str === '\n' || str === '\u0004') {
        process.stdin.setRawMode?.(false);
        process.stdin.removeListener('data', onData);
        process.stdout.write('\n');
        rl.close();
        resolve(value);
      } else if (str === '\u0003') {
        process.stdout.write('\n');
        process.exit(1);
      } else if (str === '\u007f' || str === '\b') {
        value = value.slice(0, -1);
      } else {
        value += str;
      }
    };
    if (process.stdin.isTTY) {
      process.stdin.setRawMode?.(true);
      process.stdin.on('data', onData);
    } else {
      rl.question('', (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    }
  });
}

async function main() {
  const username = process.argv[2]?.trim().toLowerCase();
  if (!username) {
    console.error('Usage: npx tsx scripts/change-password.ts <username>');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    console.error(`[ERROR] User "${username}" not found.`);
    process.exit(1);
  }

  const newPassword = await promptHidden(`Enter new password for "${username}" (min 12 chars): `);
  if (newPassword.length < 12) {
    console.error('[ERROR] Production password must be at least 12 characters long.');
    process.exit(1);
  }

  const confirmPassword = await promptHidden('Confirm new password: ');
  if (newPassword !== confirmPassword) {
    console.error('[ERROR] Passwords do not match.');
    process.exit(1);
  }

  const passwordHash = await hashPassword(newPassword);

  // Update password and revoke all active sessions for this user
  const [, deletedSessions] = await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    }),
    prisma.session.deleteMany({
      where: { userId: user.id },
    }),
  ]);

  console.log(
    `[OK] Password updated for "${username}" (Argon2id) and ${deletedSessions.count} active session(s) revoked.`
  );
}

main()
  .catch((err) => {
    console.error('[ERROR] Failed to change password:', err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
