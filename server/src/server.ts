import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { getStorage } from './storage/storage.factory.js';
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

const app = createApp();

await getStorage().ensureDirectories();
await sweepOrphanTempFiles();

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
