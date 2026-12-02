import { UserRole } from '@prisma/client';
import { BadRequestError } from './errors.js';

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty',
  'qwerty123',
  'admin123',
  'admin1234',
  'admin123456',
  'administrator',
  'user123',
  'user1234',
  'mymusic123',
  'letmein',
  'welcome123',
  'iloveyou',
  'abc12345',
  'changeme',
  'changeme123',
]);

export const MIN_MEMBER_PASSWORD_LENGTH = 8;
export const MIN_ADMIN_PASSWORD_LENGTH = 12;

export function assertStrongPassword(
  password: string,
  role: UserRole,
  context?: { username?: string; email?: string }
): void {
  const minLength =
    role === UserRole.ADMIN ? MIN_ADMIN_PASSWORD_LENGTH : MIN_MEMBER_PASSWORD_LENGTH;

  if (password.length < minLength) {
    throw new BadRequestError(
      role === UserRole.ADMIN
        ? `Mật khẩu tài khoản Quản trị viên (ADMIN) phải có ít nhất ${MIN_ADMIN_PASSWORD_LENGTH} ký tự.`
        : `Mật khẩu phải có ít nhất ${MIN_MEMBER_PASSWORD_LENGTH} ký tự.`
    );
  }

  if (password.length > 200) {
    throw new BadRequestError('Mật khẩu không được vượt quá 200 ký tự.');
  }

  const lower = password.trim().toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    throw new BadRequestError(
      'Mật khẩu quá phổ biến hoặc dễ đoán. Vui lòng chọn mật khẩu mạnh hơn.'
    );
  }

  if (context?.username && lower === context.username.trim().toLowerCase()) {
    throw new BadRequestError('Mật khẩu không được trùng với tên đăng nhập.');
  }

  if (context?.email && lower === context.email.trim().toLowerCase()) {
    throw new BadRequestError('Mật khẩu không được trùng với email.');
  }
}
