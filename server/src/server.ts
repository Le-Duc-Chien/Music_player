import fs from 'node:fs/promises';
import path from 'node:path';
import { UserRole, UserStatus } from '@prisma/client';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { getStorage } from './storage/storage.factory.js';
import { hashPassword } from './utils/crypto.js';
import { createApp } from './app.js';

const TEMP_ORPHAN_MAX_AGE_MS = 60 * 60 * 1000; // 1 hour
const TEMP_SWEEP_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * FIND-011: Safely sweeps orphaned upload-*.tmp files older than 1 hour from storage/temp/
 * without touching active in-flight uploads.
 */
async function sweepOrphanTempFiles() {
  try {
    const tempDir = getStorage().getTempDir();
    const entries = await fs.readdir(tempDir);
    const now = Date.now();
    for (const entry of entries) {
      if (!entry.startsWith('upload-') || !entry.endsWith('.tmp')) continue;
      const fullPath = path.join(tempDir, entry);
      const stat = await fs.stat(fullPath).catch(() => null);
      if (stat && stat.isFile() && now - stat.mtimeMs > TEMP_ORPHAN_MAX_AGE_MS) {
        await fs.unlink(fullPath).catch(() => {});
      }
    }
  } catch {
    // Non-fatal background sweep
  }
}

async function bootstrapInitialAdminIfEmpty() {
  const initialPassword = process.env.INITIAL_ADMIN_PASSWORD?.trim();
  if (!initialPassword) return;

  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) return;

  if (initialPassword.length < 10) {
    console.warn('[my-music-server] INITIAL_ADMIN_PASSWORD ignored (must be >= 10 characters).');
    return;
  }

  const username = (process.env.INITIAL_ADMIN_USERNAME?.trim().toLowerCase() || 'admin').slice(0, 32);
  const passwordHash = await hashPassword(initialPassword);

  await prisma.user.create({
    data: {
      username,
      email: `${username}@mymusic.local`,
      passwordHash,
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

  console.log(`[my-music-server] Bootstrapped initial ADMIN account "${username}" (empty DB).`);
}

const app = createApp();

await getStorage().ensureDirectories();
await sweepOrphanTempFiles();
await bootstrapInitialAdminIfEmpty();

const sweepTimer = setInterval(sweepOrphanTempFiles, TEMP_SWEEP_INTERVAL_MS);
sweepTimer.unref();

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(
    `[my-music-server] Listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV}) | storage=${getStorage().getRootDir()}`
  );
});

const shutdown = async () => {
  console.log('\n[my-music-server] Shutting down gracefully...');
  clearInterval(sweepTimer);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
