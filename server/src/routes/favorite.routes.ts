import { Router } from 'express';
import { z } from 'zod';
import { favoriteController } from '../controllers/favorite.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { validateParams } from '../middleware/validate.js';

const songIdParamSchema = z.object({
  songId: z.string().uuid('ID bài hát phải là UUID hợp lệ'),
});

export const favoriteRouter = Router();

favoriteRouter.use(requireAuth);

favoriteRouter.get('/', favoriteController.list);
favoriteRouter.post(
  '/:songId',
  requireCsrf,
  validateParams(songIdParamSchema),
  favoriteController.add
);
favoriteRouter.delete(
  '/:songId',
  requireCsrf,
  validateParams(songIdParamSchema),
  favoriteController.remove
);
