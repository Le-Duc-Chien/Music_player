import type { NextFunction, Request, Response } from 'express';
import { authService } from '../services/auth.service.js';
import {
  clearAuthCookies,
  SESSION_COOKIE_NAME,
  setAuthCookies,
} from '../middleware/auth.js';
import { sendSuccess } from '../utils/response.js';

export const authController = {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const existingRawSessionToken =
        typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
          ? req.cookies[SESSION_COOKIE_NAME]
          : undefined;

      const result = await authService.login(req.body, {
        userAgent: req.get('user-agent'),
        ipAddress: req.ip,
        existingRawSessionToken,
      });

      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);
      return sendSuccess(res, {
        user: result.user,
        csrfToken: result.csrfToken,
        mfaRequired: result.mfaRequired,
        mfaSetupRequired: result.mfaSetupRequired,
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

  async logoutAll(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.logoutAll(req.user!.id, req.ip);
      clearAuthCookies(res);
      return sendSuccess(res, {
        message: 'Đã đăng xuất khỏi tất cả thiết bị.',
        revokedSessions: result.revokedSessions,
      });
    } catch (err) {
      return next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      if (req.sessionRecord?.mfaPending) {
        return sendSuccess(res, {
          user: null,
          mfaRequired: true,
          csrfToken: req.sessionRecord.csrfToken,
        });
      }
      return sendSuccess(res, {
        user: req.user,
        mfaRequired: false,
        csrfToken: req.sessionRecord?.csrfToken,
      });
    } catch (err) {
      return next(err);
    }
  },

  async setupMfa(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await authService.setupMfa(req.user!, req.ip);
      return sendSuccess(res, data);
    } catch (err) {
      return next(err);
    }
  },

  async confirmMfa(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await authService.confirmMfa(req.user!, req.body.code, req.ip);
      return sendSuccess(res, data);
    } catch (err) {
      return next(err);
    }
  },

  async verifyMfa(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.verifyMfaSession(req.sessionRecord!, req.body.code, {
        userAgent: req.get('user-agent'),
        ipAddress: req.ip,
      });
      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);
      return sendSuccess(res, {
        user: result.user,
        csrfToken: result.csrfToken,
        mfaRequired: false,
        usedRecoveryCode: result.usedRecoveryCode,
      });
    } catch (err) {
      return next(err);
    }
  },

  async disableMfa(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await authService.disableMfa(
        req.user!,
        req.sessionRecord!.id,
        req.body,
        req.ip
      );
      return sendSuccess(res, data);
    } catch (err) {
      return next(err);
    }
  },

  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await authService.changePassword(
        req.user!,
        req.sessionRecord!.id,
        req.body,
        req.ip
      );
      return sendSuccess(res, data);
    } catch (err) {
      return next(err);
    }
  },
};
