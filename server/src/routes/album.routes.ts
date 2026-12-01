import { Router } from 'express';
import { albumController } from '../controllers/album.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  createAlbumSchema,
  listAlbumsQuerySchema,
  updateAlbumSchema,
} from '../validators/album.validator.js';
import { uuidParamSchema } from '../validators/user.validator.js';

export const albumRouter = Router();

albumRouter.use(requireAuth);

albumRouter.get('/', validateQuery(listAlbumsQuerySchema), albumController.list);
albumRouter.get('/:id', validateParams(uuidParamSchema), albumController.getById);
albumRouter.get('/:id/songs', validateParams(uuidParamSchema), albumController.listSongs);
albumRouter.post('/', requireCsrf, validateBody(createAlbumSchema), albumController.create);
albumRouter.patch(
  '/:id',
  requireCsrf,
  validateParams(uuidParamSchema),
  validateBody(updateAlbumSchema),
  albumController.update
);
albumRouter.delete('/:id', requireCsrf, validateParams(uuidParamSchema), albumController.remove);
