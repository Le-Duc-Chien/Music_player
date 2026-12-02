import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authController } from '../controllers/auth.controller.js';
import {
  requireAuth,
  requireAuthAllowMfaPending,
  requireCsrf,
  requireRole,
} from '../middleware/auth.js';
import {
  loginRateLimiter,
  mfaVerifyRateLimiter,
  passwordChangeRateLimiter,
} from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  disableMfaSchema,
  loginSchema,
  mfaCodeSchema,
} from '../validators/auth.validator.js';

export const authRouter = Router();

authRouter.post('/login', loginRateLimiter, validateBody(loginSchema), authController.login);
authRouter.post('/logout', requireAuthAllowMfaPending, requireCsrf, authController.logout);
authRouter.post('/logout-all', requireAuth, requireCsrf, authController.logoutAll);
authRouter.get('/me', requireAuthAllowMfaPending, authController.me);

// Self-service password change (FIND-005)
authRouter.post(
  '/change-password',
  passwordChangeRateLimiter,
  requireAuth,
  requireCsrf,
  validateBody(changePasswordSchema),
  authController.changePassword
);

// Admin MFA (RFC 6238 TOTP + Recovery Codes — FIND-001)
authRouter.post(
  '/mfa/setup',
  requireAuthAllowMfaPending,
  requireRole(UserRole.ADMIN),
  requireCsrf,
  authController.setupMfa
);
authRouter.post(
  '/mfa/confirm',
  mfaVerifyRateLimiter,
  requireAuthAllowMfaPending,
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateBody(mfaCodeSchema),
  authController.confirmMfa
);
authRouter.post(
  '/mfa/verify',
  mfaVerifyRateLimiter,
  requireAuthAllowMfaPending,
  requireCsrf,
  validateBody(mfaCodeSchema),
  authController.verifyMfa
);
authRouter.post(
  '/mfa/disable',
  mfaVerifyRateLimiter,
  requireAuth,
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateBody(disableMfaSchema),
  authController.disableMfa
);
