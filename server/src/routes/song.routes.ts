import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { songController } from '../controllers/song.controller.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import {
  audioUploadMiddleware,
  coverUploadMiddleware,
  uploadRateLimiter,
} from '../middleware/upload.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  createSongSchema,
  listSongsQuerySchema,
  updateSongSchema,
} from '../validators/song.validator.js';
import { uuidParamSchema } from '../validators/user.validator.js';

const assignAlbumSchema = z.object({
  albumId: z.string().uuid('albumId phải là UUID hợp lệ').nullable(),
});

export const songRouter = Router();

songRouter.use(requireAuth);

songRouter.get('/', validateQuery(listSongsQuerySchema), songController.list);

// Real audio upload endpoints (Admin only)
songRouter.post(
  '/upload',
  requireRole(UserRole.ADMIN),
  uploadRateLimiter,
  requireCsrf,
  audioUploadMiddleware.fields([
    { name: 'file', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  songController.uploadSingle
);

songRouter.post(
  '/upload/batch',
  requireRole(UserRole.ADMIN),
  uploadRateLimiter,
  requireCsrf,
  audioUploadMiddleware.array('files'),
  songController.uploadBatch
);

songRouter.get('/:id', validateParams(uuidParamSchema), songController.getById);
songRouter.post(
  '/',
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateBody(createSongSchema),
  songController.create
);
songRouter.patch(
  '/:id',
  requireCsrf,
  validateParams(uuidParamSchema),
  validateBody(updateSongSchema),
  songController.update
);
songRouter.patch(
  '/:id/album',
  requireCsrf,
  validateParams(uuidParamSchema),
  validateBody(assignAlbumSchema),
  songController.updateAlbum
);

// Authenticated Audio Streaming (HTTP Range 206 + 200 + 416) & Play Count (Phase 4)
songRouter.get('/:id/stream', validateParams(uuidParamSchema), songController.stream);
songRouter.post(
  '/:id/play',
  requireCsrf,
  validateParams(uuidParamSchema),
  songController.recordPlay
);

// Authenticated artwork endpoints (Manual > Embedded > Default)
songRouter.get('/:id/cover', validateParams(uuidParamSchema), songController.getCover);
songRouter.post(
  '/:id/cover',
  uploadRateLimiter,
  requireCsrf,
  validateParams(uuidParamSchema),
  coverUploadMiddleware.single('cover'),
  songController.uploadCover
);
songRouter.delete(
  '/:id/cover',
  requireCsrf,
  validateParams(uuidParamSchema),
  songController.deleteCover
);

songRouter.delete('/:id', requireCsrf, validateParams(uuidParamSchema), songController.remove);
songRouter.post(
  '/:id/restore',
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateParams(uuidParamSchema),
  songController.restore
);
