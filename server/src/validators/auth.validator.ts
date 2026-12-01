import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Tên đăng nhập là bắt buộc').max(255),
  password: z.string().min(1, 'Mật khẩu là bắt buộc').max(200),
});

export type LoginInput = z.infer<typeof loginSchema>;
