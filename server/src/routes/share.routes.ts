import { Router } from 'express';
import { shareController } from '../controllers/share.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { shareMediaRateLimiter, shareRateLimiter } from '../middleware/rateLimit.js';

export const shareRouter = Router();

// Authenticated owner management endpoints
shareRouter.get('/', requireAuth, shareController.listMine);
shareRouter.post('/', requireAuth, requireCsrf, shareController.create);
shareRouter.patch('/:id', requireAuth, requireCsrf, shareController.update);
shareRouter.delete('/:id', requireAuth, requireCsrf, shareController.revoke);

// Public read-only token-scoped endpoints (strictly rate-limited)
shareRouter.get('/:token', shareRateLimiter, shareController.resolvePublic);
shareRouter.get('/:token/stream/:songId', shareMediaRateLimiter, shareController.streamPublic);
shareRouter.get('/:token/cover/:songId', shareMediaRateLimiter, shareController.getPublicCover);
