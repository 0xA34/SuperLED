import { z } from 'zod';

export const roleSchema = z.enum(['SUPER_ADMIN', 'UNIT_ADMIN', 'OPERATOR']);

export const scopeGrantSchema = z.object({
  unitId: z.string(),
  includeDescendants: z.boolean(),
});

/** Hồ sơ tài khoản trả từ API (BE-01). */
export const authUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  fullName: z.string(),
  role: roleSchema,
  unitId: z.string(),
  isActive: z.boolean(),
  scopeGrants: z.array(scopeGrantSchema),
  assignedDeviceIds: z.array(z.string()),
  fullUnitAccess: z.boolean(),
});

export const loginResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresInSec: z.number(),
  user: authUserSchema,
});

export const captchaResponseSchema = z.object({
  id: z.string(),
  svg: z.string(),
  expiresInSec: z.number(),
});

export const meResponseSchema = z.object({ user: authUserSchema });

export const loginFormSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tài khoản.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
  captchaAnswer: z.string().optional(),
});
export type LoginFormValues = z.infer<typeof loginFormSchema>;

export interface LoginErrorPayload {
  code: string;
  message: string;
  retryAfterSec?: number;
  requireCaptcha?: boolean;
  captchaId?: string;
}

export type AuthUserDto = z.infer<typeof authUserSchema>;
