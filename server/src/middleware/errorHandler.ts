import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';
import { env } from '../config/env.js';

export function notFoundHandler(_req: Request, res: Response) {
  return sendError(res, 404, 'NOT_FOUND', 'Endpoint not found');
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 413, 'FILE_TOO_LARGE', 'File vượt quá dung lượng cho phép.');
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return sendError(res, 400, 'TOO_MANY_FILES', 'Vượt quá số lượng file cho phép trong một lần tải.');
    }
    return sendError(res, 400, 'UPLOAD_ERROR', err.message);
  }

  if (err instanceof ZodError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid request payload', err.flatten());
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'field';
      return sendError(res, 409, 'CONFLICT', `Duplicate value for unique ${target}`);
    }
    if (err.code === 'P2003') {
      return sendError(res, 400, 'INVALID_REFERENCE', 'Referenced resource does not exist');
    }
    if (err.code === 'P2025') {
      return sendError(res, 404, 'NOT_FOUND', 'Requested resource was not found');
    }
    if (err.code === 'P2023') {
      return sendError(res, 400, 'BAD_REQUEST', 'Invalid identifier format');
    }
    if (err.code === 'P2000') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Input value exceeds maximum allowed length');
    }
  }

  if (!env.isTest) {
    console.error('[server] Unhandled error:', err instanceof Error ? err.message : 'Unknown error');
  }

  return sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred');
}
