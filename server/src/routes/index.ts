import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { userRouter } from './user.routes.js';
import { albumRouter } from './album.routes.js';
import { songRouter } from './song.routes.js';
import { sendSuccess } from '../utils/response.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  return sendSuccess(res, {
    status: 'ok',
    service: 'my-music-api',
    phase: 2,
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/albums', albumRouter);
apiRouter.use('/songs', songRouter);
