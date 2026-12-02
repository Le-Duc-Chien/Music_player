import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Tên đăng nhập là bắt buộc').max(255),
  password: z.string().min(1, 'Mật khẩu là bắt buộc').max(200),
});

export const mfaCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, 'Mã xác thực phải có ít nhất 6 ký tự')
    .max(32, 'Mã xác thực không hợp lệ'),
});

export const disableMfaSchema = z.object({
  password: z.string().min(1, 'Mật khẩu hiện tại là bắt buộc').max(200),
  code: z.string().trim().min(6, 'Mã xác thực là bắt buộc').max(32),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Mật khẩu hiện tại là bắt buộc').max(200),
  newPassword: z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự').max(200),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type MfaCodeInput = z.infer<typeof mfaCodeSchema>;
export type DisableMfaInput = z.infer<typeof disableMfaSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
