import type { NextFunction, Request, Response } from 'express';
import { getStorage } from '../storage/storage.factory.js';
import { shareService } from '../services/share.service.js';
import { parseSingleByteRange } from '../utils/httpRange.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { createShareSchema, updateShareSchema } from '../validators/share.validator.js';

export const shareController = {
  async listMine(req: Request, res: Response, next: NextFunction) {
    try {
      const links = await shareService.listMine(req.user!);
      return sendSuccess(res, links);
    } catch (err) {
      return next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createShareSchema.parse(req.body);
      const created = await shareService.create(req.user!, input);
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const input = updateShareSchema.parse(req.body);
      const updated = await shareService.update(req.user!, String(req.params.id), input);
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async revoke(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await shareService.revoke(req.user!, String(req.params.id));
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  },

  async resolvePublic(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await shareService.resolvePublic(String(req.params.token));
      return sendSuccess(res, data);
    } catch (err) {
      return next(err);
    }
  },

  async streamPublic(req: Request, res: Response, next: NextFunction) {
    try {
      const { storageKey, size, contentType } = await shareService.getPublicStreamInfo(
        String(req.params.token),
        String(req.params.songId)
      );

      if (size <= 0) {
        res.setHeader('Content-Range', 'bytes */0');
        return sendError(res, 416, 'RANGE_NOT_SATISFIABLE', 'File âm thanh rỗng.');
      }

      const storage = getStorage();
      const rangeHeader = req.headers.range;

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');

      let start: number | undefined;
      let end: number | undefined;

      if (rangeHeader) {
        const parsed = parseSingleByteRange(rangeHeader, size);
        if (parsed.kind === 'invalid') {
          res.setHeader('Content-Range', `bytes */${size}`);
          return sendError(res, 416, 'RANGE_NOT_SATISFIABLE', 'Phạm vi byte yêu cầu không hợp lệ.');
        }
        start = parsed.start;
        end = parsed.end;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        res.setHeader('Content-Length', String(parsed.chunkSize));
      } else {
        res.status(200);
        res.setHeader('Content-Length', String(size));
      }

      const stream = storage.createReadStream(storageKey, { start, end });
      const cleanup = () => {
        if (!stream.destroyed) {
          stream.destroy();
        }
      };
      req.on('aborted', cleanup);
      res.on('close', cleanup);

      stream.on('error', () => {
        cleanup();
        if (!res.headersSent) {
          sendError(res, 500, 'STREAM_ERROR', 'Lỗi đọc luồng âm thanh.');
        } else if (!res.writableEnded) {
          res.end();
        }
      });

      stream.pipe(res);
      return;
    } catch (err) {
      return next(err);
    }
  },

  async getPublicCover(req: Request, res: Response, next: NextFunction) {
    try {
      const { buffer, mime } = await shareService.getPublicCover(
        String(req.params.token),
        String(req.params.songId)
      );
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.status(200).send(buffer);
    } catch (err) {
      return next(err);
    }
  },
};
