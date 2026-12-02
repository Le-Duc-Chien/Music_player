import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: env.isTest ? 1000 : 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau 15 phút.',
    },
  },
});

export const mfaVerifyRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: env.isTest ? 1000 : 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Quá nhiều lần xác minh mã MFA. Vui lòng thử lại sau 15 phút.',
    },
  },
});

export const passwordChangeRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: env.isTest ? 1000 : 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Quá nhiều yêu cầu đổi mật khẩu. Vui lòng thử lại sau 15 phút.',
    },
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: env.isTest ? 5000 : 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Quá nhiều yêu cầu. Vui lòng chậm lại.',
    },
  },
});

// Dedicated rate limiter for public guest share link resolution (anti-enumeration)
export const shareRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: env.isTest ? 1000 : 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Quá nhiều yêu cầu tới liên kết chia sẻ. Vui lòng thử lại sau 1 phút.',
    },
  },
});

// Dedicated rate limiter for public guest audio streaming & cover fetches (allows Range seeking)
export const shareMediaRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: env.isTest ? 2000 : 180,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Quá nhiều yêu cầu phát nhạc chia sẻ. Vui lòng chậm lại.',
    },
  },
});
