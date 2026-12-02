import { Router } from 'express';
import { z } from 'zod';
import { playlistController } from '../controllers/playlist.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { validateParams } from '../middleware/validate.js';
import { uuidParamSchema } from '../validators/user.validator.js';

const playlistSongParamsSchema = z.object({
  id: z.string().uuid('ID playlist phải là UUID hợp lệ'),
  songId: z.string().uuid('ID bài hát phải là UUID hợp lệ'),
});

export const playlistRouter = Router();

playlistRouter.use(requireAuth);

playlistRouter.get('/', playlistController.list);
playlistRouter.post('/', requireCsrf, playlistController.create);
playlistRouter.get('/:id', validateParams(uuidParamSchema), playlistController.getById);
playlistRouter.patch(
  '/:id',
  requireCsrf,
  validateParams(uuidParamSchema),
  playlistController.update
);
playlistRouter.delete(
  '/:id',
  requireCsrf,
  validateParams(uuidParamSchema),
  playlistController.remove
);

playlistRouter.post(
  '/:id/songs',
  requireCsrf,
  validateParams(uuidParamSchema),
  playlistController.addSong
);
playlistRouter.delete(
  '/:id/songs/:songId',
  requireCsrf,
  validateParams(playlistSongParamsSchema),
  playlistController.removeSong
);
playlistRouter.patch(
  '/:id/reorder',
  requireCsrf,
  validateParams(uuidParamSchema),
  playlistController.reorder
);
