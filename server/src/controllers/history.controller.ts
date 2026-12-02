import type { NextFunction, Request, Response } from 'express';
import { historyService } from '../services/history.service.js';
import { sendSuccess } from '../utils/response.js';
import { listHistoryQuerySchema, recordHistorySchema } from '../validators/history.validator.js';

export const historyController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listHistoryQuerySchema.parse(req.query);
      const result = await historyService.list(req.user!, query);
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (err) {
      return next(err);
    }
  },

  async record(req: Request, res: Response, next: NextFunction) {
    try {
      const input = recordHistorySchema.parse(req.body);
      const result = await historyService.record(req.user!, input);
      return sendSuccess(res, result, result.recorded ? 201 : 200);
    } catch (err) {
      return next(err);
    }
  },

  async removeOne(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await historyService.removeOne(req.user!, String(req.params.id));
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  },

  async clearAll(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await historyService.clearAll(req.user!);
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  },
};
