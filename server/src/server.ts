import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { getStorage } from './storage/storage.factory.js';
import { createApp } from './app.js';

const app = createApp();

await getStorage().ensureDirectories();

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(
    `[my-music-server] Listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV}) | storage=${getStorage().getRootDir()}`
  );
});

const shutdown = async () => {
  console.log('\n[my-music-server] Shutting down gracefully...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
