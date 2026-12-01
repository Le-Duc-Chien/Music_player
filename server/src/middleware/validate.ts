import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { BadRequestError } from '../utils/errors.js';

export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(new BadRequestError('Invalid request body', parsed.error.flatten().fieldErrors));
    }
    req.body = parsed.data;
    return next();
  };
}

export function validateQuery(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        new BadRequestError('Invalid query parameters', parsed.error.flatten().fieldErrors)
      );
    }
    Object.assign(req.query, parsed.data);
    return next();
  };
}

export function validateParams(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      return next(
        new BadRequestError('Invalid route parameters', parsed.error.flatten().fieldErrors)
      );
    }
    req.params = parsed.data;
    return next();
  };
}
