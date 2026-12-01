import type { NextFunction, Request, Response } from 'express';
import { userService } from '../services/user.service.js';
import { sendSuccess } from '../utils/response.js';

export const userController = {
  async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await userService.getById(req.user!.id);
      return sendSuccess(res, user);
    } catch (err) {
      return next(err);
    }
  },

  async updateMe(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await userService.updateMe(req.user!.id, req.body);
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await userService.listUsers({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        page: Number(req.query.page ?? 1),
        limit: Number(req.query.limit ?? 50),
      });
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (err) {
      return next(err);
    }
  },

  async createUser(req: Request, res: Response, next: NextFunction) {
    try {
      const created = await userService.createUser(req.body);
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  async updateRole(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await userService.updateRole(
        String(req.params.id),
        req.user!.id,
        req.body.role
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await userService.updateStatus(
        String(req.params.id),
        req.user!.id,
        req.body.status
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      await userService.deleteUser(String(req.params.id), req.user!.id);
      return sendSuccess(res, { message: 'Đã xóa tài khoản.' });
    } catch (err) {
      return next(err);
    }
  },
};
