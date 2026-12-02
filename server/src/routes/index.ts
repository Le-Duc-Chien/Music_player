import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { userRouter } from './user.routes.js';
import { albumRouter } from './album.routes.js';
import { songRouter } from './song.routes.js';
import { playlistRouter } from './playlist.routes.js';
import { favoriteRouter } from './favorite.routes.js';
import { historyRouter } from './history.routes.js';
import { shareRouter } from './share.routes.js';
import { prisma } from '../config/prisma.js';
import { getStorage } from '../storage/storage.factory.js';
import { sendSuccess } from '../utils/response.js';

export const apiRouter = Router();

apiRouter.get('/health', async (_req, res) => {
  let dbStatus: 'ok' | 'error' = 'ok';
  let storageStatus: 'ok' | 'error' = 'ok';

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'error';
  }

  try {
    await fs.access(getStorage().getRootDir(), fsSync.constants.R_OK | fsSync.constants.W_OK);
  } catch {
    storageStatus = 'error';
  }

  const healthy = dbStatus === 'ok' && storageStatus === 'ok';
  const payload = {
    status: healthy ? 'ok' : 'degraded',
    service: 'my-music-api',
    phase: 6,
    checks: {
      database: dbStatus,
      storage: storageStatus,
    },
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  if (!healthy) {
    return res.status(503).json({
      success: false,
      data: payload,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'One or more health checks failed.',
      },
    });
  }

  return sendSuccess(res, payload);
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/albums', albumRouter);
apiRouter.use('/songs', songRouter);
apiRouter.use('/playlists', playlistRouter);
apiRouter.use('/favorites', favoriteRouter);
apiRouter.use('/history', historyRouter);
apiRouter.use('/shares', shareRouter);
