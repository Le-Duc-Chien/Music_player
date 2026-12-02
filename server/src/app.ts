import path from 'node:path';
import fsSync from 'node:fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { ForbiddenError } from './utils/errors.js';
import { apiRouter } from './routes/index.js';

export function createApp() {
  const app = express();

  // Hide Express fingerprint & trust first proxy (Caddy / Render)
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (Helmet + compatible CSP for API, React SPA & media streaming)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: env.isProduction ? 'same-origin' : 'cross-origin' },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: env.isProduction
        ? { maxAge: 31536000, includeSubDomains: true, preload: false }
        : false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          mediaSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
    })
  );

  // Strict CORS allowlist (returns clean 403 instead of 500)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new ForbiddenError('Origin is not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    })
  );

  app.use(express.json({ limit: '3mb' }));
  app.use(cookieParser());
  app.use('/api', apiRateLimiter, apiRouter);

  // Optional single-origin SPA hosting (used on Render.com Free Web Service)
  if (env.serveClient) {
    const distDir = path.resolve(env.CLIENT_DIST_DIR);
    const indexHtml = path.join(distDir, 'index.html');
    if (fsSync.existsSync(indexHtml)) {
      app.use(
        '/assets',
        express.static(path.join(distDir, 'assets'), {
          immutable: true,
          maxAge: '1y',
        })
      );
      app.use(express.static(distDir));
      // SPA fallback for client-side routes such as /share/:token
      app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
        res.sendFile(indexHtml);
      });
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
