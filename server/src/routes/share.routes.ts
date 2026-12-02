import { Router } from 'express';
import { z } from 'zod';
import { shareController } from '../controllers/share.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { shareMediaRateLimiter, shareRateLimiter } from '../middleware/rateLimit.js';
import { validateParams } from '../middleware/validate.js';
import { uuidParamSchema } from '../validators/user.validator.js';

const shareMediaParamsSchema = z.object({
  token: z.string().trim().min(16).max(128),
  songId: z.string().uuid('ID bài hát phải là UUID hợp lệ'),
});

export const shareRouter = Router();

// Authenticated owner & Admin governance endpoints
shareRouter.get('/', requireAuth, shareController.listMine);
shareRouter.post('/', requireAuth, requireCsrf, shareController.create);
shareRouter.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  validateParams(uuidParamSchema),
  shareController.update
);
shareRouter.delete(
  '/:id',
  requireAuth,
  requireCsrf,
  validateParams(uuidParamSchema),
  shareController.revoke
);

// Public read-only token-scoped endpoints (strictly rate-limited)
shareRouter.get('/:token', shareRateLimiter, shareController.resolvePublic);
shareRouter.get(
  '/:token/stream/:songId',
  shareMediaRateLimiter,
  validateParams(shareMediaParamsSchema),
  shareController.streamPublic
);
shareRouter.get(
  '/:token/cover/:songId',
  shareMediaRateLimiter,
  validateParams(shareMediaParamsSchema),
  shareController.getPublicCover
);
