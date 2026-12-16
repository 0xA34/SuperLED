import { api, ApiError } from '@/shared/lib/api';
import { loginResponseSchema, captchaResponseSchema, meResponseSchema, type LoginErrorPayload } from './types';

export interface LoginInput {
  username: string;
  password: string;
  captchaId?: string;
  captchaAnswer?: string;
}

/** BE-01/02/03 — đăng nhập; ném ApiError với payload đã chuẩn hóa (429 kèm retryAfterSec, yêu cầu captcha). */
export async function login(input: LoginInput) {
  try {
    const data = await api.post<unknown>('/auth/login', input, { skipAuthRefresh: true });
    return loginResponseSchema.parse(data);
  } catch (err) {
    throw toLoginError(err);
  }
}

export function toLoginError(err: unknown): ApiError & { payload?: LoginErrorPayload } {
  if (err instanceof ApiError) {
    const details = (err.details ?? {}) as Partial<LoginErrorPayload>;
    const merged = new ApiError(err.status, err.code, err.message, err.details, err.retryAfterSec ?? details.retryAfterSec);
    return Object.assign(merged, { payload: { code: err.code, message: err.message, ...details } });
  }
  return Object.assign(new ApiError(0, 'NETWORK_ERROR', 'Không kết nối được máy chủ.'), {});
}

export async function fetchCaptcha() {
  const data = await api.post<unknown>('/auth/captcha', {}, { skipAuthRefresh: true });
  return captchaResponseSchema.parse(data);
}

export async function fetchMe() {
  const data = await api.get<unknown>('/auth/me');
  return meResponseSchema.parse(data).user;
}

export async function logoutRequest(): Promise<void> {
  try {
    await api.post('/auth/logout', {}, { skipAuthRefresh: true });
  } catch {
    /* đăng xuất cục bộ vẫn thành công dù server lỗi */
  }
}
