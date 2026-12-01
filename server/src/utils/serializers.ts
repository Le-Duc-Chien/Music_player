import type { User } from '@prisma/client';
import type { SafeUser } from '../types/express.js';

export function serializeUser(user: User): SafeUser {
  const { passwordHash: _removed, ...safe } = user;
  return safe;
}
