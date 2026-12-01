import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { songController } from '../controllers/song.controller.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  createSongSchema,
  listSongsQuerySchema,
  updateSongSchema,
} from '../validators/song.validator.js';
import { uuidParamSchema } from '../validators/user.validator.js';

export const songRouter = Router();

songRouter.use(requireAuth);

songRouter.get('/', validateQuery(listSongsQuerySchema), songController.list);
songRouter.get('/:id', validateParams(uuidParamSchema), songController.getById);
songRouter.post('/', requireCsrf, validateBody(createSongSchema), songController.create);
songRouter.patch(
  '/:id',
  requireCsrf,
  validateParams(uuidParamSchema),
  validateBody(updateSongSchema),
  songController.update
);
songRouter.delete('/:id', requireCsrf, validateParams(uuidParamSchema), songController.remove);
songRouter.post(
  '/:id/restore',
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateParams(uuidParamSchema),
  songController.restore
);
