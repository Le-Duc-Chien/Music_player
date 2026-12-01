import type { NextFunction, Request, Response } from 'express';
import { albumService } from '../services/album.service.js';
import { sendSuccess } from '../utils/response.js';

export const albumController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await albumService.list(req.user!, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        page: Number(req.query.page ?? 1),
        limit: Number(req.query.limit ?? 50),
      });
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (err) {
      return next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const album = await albumService.getById(req.user!, String(req.params.id));
      return sendSuccess(res, album);
    } catch (err) {
      return next(err);
    }
  },

  async listSongs(req: Request, res: Response, next: NextFunction) {
    try {
      const album = await albumService.getById(req.user!, String(req.params.id));
      return sendSuccess(res, album.songs);
    } catch (err) {
      return next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const created = await albumService.create(req.user!, req.body);
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await albumService.update(req.user!, String(req.params.id), req.body);
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      await albumService.remove(req.user!, String(req.params.id));
      return sendSuccess(res, { message: 'Đã xóa album.' });
    } catch (err) {
      return next(err);
    }
  },
};
