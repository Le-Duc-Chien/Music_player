import type { NextFunction, Request, Response } from 'express';
import { favoriteService } from '../services/favorite.service.js';
import { sendSuccess } from '../utils/response.js';

export const favoriteController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await favoriteService.list(req.user!);
      return sendSuccess(res, items);
    } catch (err) {
      return next(err);
    }
  },

  async add(req: Request, res: Response, next: NextFunction) {
    try {
      const item = await favoriteService.add(req.user!, String(req.params.songId));
      return sendSuccess(res, item, 201);
    } catch (err) {
      return next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await favoriteService.remove(req.user!, String(req.params.songId));
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  },
};
