import fsPromises from 'node:fs/promises';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { songService } from '../services/song.service.js';
import { uploadService, type UploadMetadataOverride } from '../services/upload.service.js';
import { getStorage } from '../storage/storage.factory.js';
import { parseSingleByteRange } from '../utils/httpRange.js';
import { BadRequestError } from '../utils/errors.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { acquireStreamSlot } from '../utils/streamLimiter.js';
import { uploadMetadataOverrideSchema } from '../validators/song.validator.js';

export const songController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await songService.list(req.user!, {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        albumId: typeof req.query.albumId === 'string' ? req.query.albumId : undefined,
        includeDeleted: Boolean(req.query.includeDeleted),
        sortBy:
          (req.query.sortBy as 'title' | 'artist' | 'duration' | 'createdAt' | 'playCount') ??
          'createdAt',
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

  async uploadSingle(req: Request, res: Response, next: NextFunction) {
    const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
    const audioFile = req.file ?? filesMap?.file?.[0];
    const coverFile = filesMap?.cover?.[0];

    try {
      if (!audioFile) {
        throw new BadRequestError('Vui lòng đính kèm file âm thanh.');
      }

      // FIND-011: Validate cover file size on disk BEFORE reading into RAM
      let manualCoverBuffer: Buffer | undefined;
      if (coverFile) {
        const maxCoverBytes = env.MAX_COVER_SIZE_MB * 1024 * 1024;
        const stat = await fsPromises.stat(coverFile.path);
        if (stat.size > maxCoverBytes) {
          throw new BadRequestError(`Ảnh bìa vượt quá giới hạn ${env.MAX_COVER_SIZE_MB} MB.`);
        }
        manualCoverBuffer = await fsPromises.readFile(coverFile.path);
      }

      // FIND-009: Strictly validate upload metadata overrides with Zod
      const rawOverride = {
        title:
          typeof req.body?.title === 'string' && req.body.title.trim() !== ''
            ? req.body.title.trim()
            : undefined,
        artist:
          typeof req.body?.artist === 'string' && req.body.artist.trim() !== ''
            ? req.body.artist.trim()
            : undefined,
        albumId:
          typeof req.body?.albumId === 'string' && req.body.albumId.trim() !== ''
            ? req.body.albumId.trim()
            : null,
      };
      const parsedOverride = uploadMetadataOverrideSchema.safeParse(rawOverride);
      if (!parsedOverride.success) {
        throw new BadRequestError(
          'Dữ liệu metadata đính kèm không hợp lệ.',
          parsedOverride.error.flatten().fieldErrors
        );
      }

      const created = await uploadService.processSingleUpload(
        req.user!,
        audioFile,
        parsedOverride.data,
        manualCoverBuffer
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    } finally {
      // FIND-011: Always clean up temporary cover file even when audioFile is missing or errors occur
      if (coverFile?.path) {
        await fsPromises.unlink(coverFile.path).catch(() => {});
      }
    }
  },

  async uploadBatch(req: Request, res: Response, next: NextFunction) {
    try {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) {
        throw new BadRequestError('Vui lòng chọn ít nhất một file âm thanh.');
      }

      let overrides: UploadMetadataOverride[] = [];
      if (typeof req.body?.metadata === 'string' && req.body.metadata.trim()) {
        try {
          const parsed = JSON.parse(req.body.metadata);
          if (Array.isArray(parsed)) {
            overrides = parsed.map((item) => {
              const check = uploadMetadataOverrideSchema.safeParse(item ?? {});
              if (!check.success) {
                throw new BadRequestError(
                  'Trường metadata chứa phần tử không hợp lệ.',
                  check.error.flatten().fieldErrors
                );
              }
              return check.data;
            });
          }
        } catch (parseErr) {
          if (parseErr instanceof BadRequestError) throw parseErr;
          throw new BadRequestError('Trường metadata phải là JSON array hợp lệ.');
        }
      } else if (typeof req.body?.albumId === 'string' && req.body.albumId.trim()) {
        const check = uploadMetadataOverrideSchema.safeParse({
          albumId: req.body.albumId.trim(),
        });
        if (!check.success) {
          throw new BadRequestError('albumId phải là UUID hợp lệ.');
        }
        overrides = files.map(() => ({ albumId: check.data.albumId }));
      }

      const results = await uploadService.processBatchUpload(req.user!, files, overrides);
      const uploadedCount = results.filter((r) => r.status === 'uploaded').length;
      const statusCode = uploadedCount > 0 ? 201 : 200;

      return sendSuccess(res, { results, uploadedCount, total: results.length }, statusCode);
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

  async updateAlbum(req: Request, res: Response, next: NextFunction) {
    try {
      const albumId = req.body.albumId ?? null;
      const updated = await songService.updateAlbumAssignment(
        req.user!,
        String(req.params.id),
        albumId
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async stream(req: Request, res: Response, next: NextFunction) {
    try {
      const { storageKey, size, contentType } = await songService.getStreamInfo(
        req.user!,
        String(req.params.id)
      );

      if (size <= 0) {
        res.setHeader('Content-Range', 'bytes */0');
        return sendError(res, 416, 'RANGE_NOT_SATISFIABLE', 'File âm thanh rỗng.');
      }

      const storage = getStorage();
      const rangeHeader = req.headers.range;

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, no-store');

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

      const releaseSlot = acquireStreamSlot(req.ip ?? 'unknown');
      if (!releaseSlot) {
        return sendError(
          res,
          429,
          'TOO_MANY_STREAMS',
          'Quá nhiều luồng phát nhạc đồng thời. Vui lòng thử lại sau giây lát.'
        );
      }

      const stream = storage.createReadStream(storageKey, { start, end });

      // Prevent file descriptor leaks & release concurrency slot on disconnect/end
      const cleanup = () => {
        releaseSlot();
        if (!stream.destroyed) {
          stream.destroy();
        }
      };
      req.on('aborted', cleanup);
      res.on('close', cleanup);
      res.on('finish', cleanup);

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

  async recordPlay(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await songService.recordPlay(req.user!, String(req.params.id));
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async getCover(req: Request, res: Response, next: NextFunction) {
    try {
      const { buffer, mime } = await songService.getCover(req.user!, String(req.params.id));
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      return res.status(200).send(buffer);
    } catch (err) {
      return next(err);
    }
  },

  async uploadCover(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file?.buffer) {
        throw new BadRequestError('Vui lòng đính kèm file ảnh bìa.');
      }
      const updated = await songService.uploadManualCover(
        req.user!,
        String(req.params.id),
        req.file.buffer
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async deleteCover(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await songService.removeManualCover(req.user!, String(req.params.id));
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
