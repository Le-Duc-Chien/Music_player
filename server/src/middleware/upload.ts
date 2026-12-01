import crypto from 'node:crypto';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { getStorage } from '../storage/storage.factory.js';

export const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isTest ? 500 : 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Quá nhiều yêu cầu tải lên. Vui lòng thử lại sau.',
    },
  },
});

const audioDiskStorage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      const storage = getStorage();
      await storage.ensureDirectories();
      cb(null, storage.getTempDir());
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, _file, cb) => {
    cb(null, `upload-${crypto.randomUUID()}.tmp`);
  },
});

export const audioUploadMiddleware = multer({
  storage: audioDiskStorage,
  limits: {
    fileSize: env.MAX_UPLOAD_FILE_SIZE_MB * 1024 * 1024,
    files: env.MAX_BATCH_UPLOAD_FILES + 1,
  },
});

export const coverUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_COVER_SIZE_MB * 1024 * 1024,
    files: 1,
  },
});
