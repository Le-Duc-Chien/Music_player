import { Router, type NextFunction, type Request, type Response } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { songController } from '../controllers/song.controller.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import {
  audioUploadMiddleware,
  coverUploadMiddleware,
  uploadRateLimiter,
} from '../middleware/upload.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import {
  createSongSchema,
  listSongsQuerySchema,
  updateSongSchema,
} from '../validators/song.validator.js';
import { uuidParamSchema } from '../validators/user.validator.js';

const assignAlbumSchema = z.object({
  albumId: z.string().uuid('albumId phải là UUID hợp lệ').nullable(),
});

/**
 * FIND-011: Verify song ownership BEFORE multer buffers up to 5MB into RAM.
 */
async function requireSongOwnershipOrAdmin(req: Request, _res: Response, next: NextFunction) {
  try {
    const song = await prisma.song.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, ownerId: true },
    });
    if (!song) {
      return next(new NotFoundError('Không tìm thấy bài hát.'));
    }
    if (req.user!.role !== UserRole.ADMIN && song.ownerId !== req.user!.id) {
      return next(new ForbiddenError('Bạn không có quyền thay ảnh bìa bài hát này.'));
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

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
  requireSongOwnershipOrAdmin,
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
