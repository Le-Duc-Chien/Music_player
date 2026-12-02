import type { User, Session } from '@prisma/client';

export type SafeUser = Omit<
  User,
  'passwordHash' | 'mfaSecretEnc' | 'mfaPendingSecretEnc' | 'mfaLastUsedStep'
>;

declare global {
  namespace Express {
    interface Request {
      user?: SafeUser;
      sessionRecord?: Pick<
        Session,
        'id' | 'userId' | 'csrfToken' | 'expiresAt' | 'lastActiveAt' | 'mfaPending' | 'mfaAttempts'
      >;
    }
  }
}

export {};
