import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { loginSchema } from '../validators/auth.validator.js';

export const authRouter = Router();

authRouter.post('/login', loginRateLimiter, validateBody(loginSchema), authController.login);
authRouter.post('/logout', requireAuth, requireCsrf, authController.logout);
authRouter.get('/me', requireAuth, authController.me);
