import 'dotenv/config';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error(
      '[seed] ABORTED: Default development seed accounts are strictly forbidden in NODE_ENV=production.'
    );
    process.exit(1);
  }

  console.log('[seed] Seeding My Music PostgreSQL database (development/test only)...');

  // 1. Seed Users (Admin + 2 Members)
  const adminPasswordHash = await hashPassword('admin123');
  const memberPasswordHash = await hashPassword('user123');

  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@mymusic.local',
      passwordHash: adminPasswordHash,
      displayName: 'Quản trị viên',
      bio: 'Quản lý hệ thống & thư viện nhạc My Music',
      avatarColor: '#1DB954',
      accentColor: '#1DB954',
      compactMode: false,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      playbackSettings: {
        autoPlay: true,
        crossfadeSeconds: 2,
        normalizeVolume: true,
        highQualityStreaming: true,
      },
    },
  });

  await prisma.user.upsert({
    where: { username: 'user' },
    update: {},
    create: {
      username: 'user',
      email: 'user@mymusic.local',
      passwordHash: memberPasswordHash,
      displayName: 'Minh Anh',
      bio: 'Chill Lo-Fi & Acoustic mỗi tối',
      avatarColor: '#3B82F6',
      accentColor: '#3B82F6',
      compactMode: false,
      role: UserRole.MEMBER,
      status: UserStatus.ACTIVE,
      playbackSettings: {
        autoPlay: true,
        crossfadeSeconds: 0,
        normalizeVolume: true,
        highQualityStreaming: true,
      },
    },
  });

  await prisma.user.upsert({
    where: { username: 'user2' },
    update: {},
    create: {
      username: 'user2',
      email: 'user2@mymusic.local',
      passwordHash: memberPasswordHash,
      displayName: 'Hoàng Nam',
      bio: 'Synthwave & Jazz tập trung làm việc',
      avatarColor: '#A855F7',
      accentColor: '#A855F7',
      compactMode: true,
      role: UserRole.MEMBER,
      status: UserStatus.ACTIVE,
      playbackSettings: {
        autoPlay: false,
        crossfadeSeconds: 4,
        normalizeVolume: false,
        highQualityStreaming: true,
      },
    },
  });

  console.log('[seed] Done (accounts only — no fake albums or songs seeded).');
}

main()
  .catch((err) => {
    console.error('[seed] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
