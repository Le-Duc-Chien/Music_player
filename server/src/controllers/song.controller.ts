import type { NextFunction, Request, Response } from 'express';
import { songService } from '../services/song.service.js';
import { sendSuccess } from '../utils/response.js';

export const songController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await songService.list(req.user!, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        albumId: typeof req.query.albumId === 'string' ? req.query.albumId : undefined,
        includeDeleted: Boolean(req.query.includeDeleted),
        sortBy: (req.query.sortBy as 'title' | 'artist' | 'duration' | 'createdAt' | 'playCount') ?? 'createdAt',
        sortOrder: (req.query.sortOrder as 'asc' | 'desc') ?? 'desc',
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
      const song = await songService.getById(req.user!, String(req.params.id));
      return sendSuccess(res, song);
    } catch (err) {
      return next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const created = await songService.create(req.user!, req.body);
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await songService.update(req.user!, String(req.params.id), req.body);
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const permanent = req.query.permanent === 'true';
      const result = await songService.remove(req.user!, String(req.params.id), permanent);
      return sendSuccess(res, {
        message: result.permanent ? 'Đã xóa vĩnh viễn bài hát.' : 'Đã ẩn bài hát khỏi thư viện.',
        permanent: result.permanent,
      });
    } catch (err) {
      return next(err);
    }
  },

  async restore(req: Request, res: Response, next: NextFunction) {
    try {
      const restored = await songService.restore(req.user!, String(req.params.id));
      return sendSuccess(res, restored);
    } catch (err) {
      return next(err);
    }
  },
};
