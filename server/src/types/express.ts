import type { User, Session } from '@prisma/client';

export type SafeUser = Omit<User, 'passwordHash'>;

declare global {
  namespace Express {
    interface Request {
      user?: SafeUser;
      sessionRecord?: Pick<Session, 'id' | 'userId' | 'csrfToken' | 'expiresAt'>;
    }
  }
}

export {};
