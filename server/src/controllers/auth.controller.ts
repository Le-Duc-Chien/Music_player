import type { NextFunction, Request, Response } from 'express';
import { authService } from '../services/auth.service.js';
import { clearAuthCookies, setAuthCookies } from '../middleware/auth.js';
import { sendSuccess } from '../utils/response.js';

export const authController = {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.login(req.body, {
        userAgent: req.get('user-agent'),
        ipAddress: req.ip,
      });

      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);
      return sendSuccess(res, {
        user: result.user,
        csrfToken: result.csrfToken,
      });
    } catch (err) {
      return next(err);
    }
  },

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.sessionRecord) {
        await authService.logout(req.sessionRecord.id);
      }
      clearAuthCookies(res);
      return sendSuccess(res, { message: 'Đã đăng xuất thành công.' });
    } catch (err) {
      return next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      return sendSuccess(res, {
        user: req.user,
        csrfToken: req.sessionRecord?.csrfToken,
      });
    } catch (err) {
      return next(err);
    }
  },
};
