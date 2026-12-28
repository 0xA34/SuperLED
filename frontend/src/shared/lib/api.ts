import { MOCK_ENABLED } from '@/shared/config/mock';
import { backendRequest } from './backend';
const API_PREFIX = '/api/v1';

export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly retryAfterSec?: number;

  constructor(status: number, code: string, message: string, details?: unknown, retryAfterSec?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSec = retryAfterSec;
  }
}

interface StoredSession {
  accessToken: string;
  refreshToken: string;
}

const SESSION_KEY = 'led-session';

export function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.accessToken !== 'string' || typeof parsed.refreshToken !== 'string') return null;
    return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
  } catch {
    return null;
  }
}

export function writeStoredSession(session: StoredSession | null): void {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

let refreshInFlight: Promise<boolean> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(fn: (() => void) | null): void {
  onSessionExpired = fn;
}

async function tryRefresh(): Promise<boolean> {
  const session = readStoredSession();
  if (!session?.refreshToken) return false;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}${MOCK_ENABLED ? `${API_PREFIX}/auth/refresh` : '/api/refresh'}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(!MOCK_ENABLED ? { Authorization: `Bearer ${session.refreshToken}` } : {}) },
          body: MOCK_ENABLED ? JSON.stringify({ refreshToken: session.refreshToken }) : undefined,
        });
        if (!res.ok) return false;
        const data = (await res.json()) as { accessToken: string; refreshToken: string; access: string; refresh: string };
        writeStoredSession({ accessToken: MOCK_ENABLED ? data.accessToken : data.access, refreshToken: MOCK_ENABLED ? data.refreshToken : data.refresh });
        return true;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Gửi FormData (upload) thay vì JSON. */
  formData?: FormData;
  /** Backend Go nhận nội dung tệp trực tiếp, không dùng multipart. */
  rawBody?: Blob;
  responseType?: 'json' | 'blob';
  signal?: AbortSignal;
  /** Bỏ qua refresh tự động (dùng cho chính endpoint auth). */
  skipAuthRefresh?: boolean;
  headers?: Record<string, string>;
}

async function parseError(res: Response): Promise<ApiError> {
  let code = `HTTP_${res.status}`;
  let message = res.statusText || 'Lỗi không xác định';
  let details: unknown;
  let retryAfterSec: number | undefined;
  try {
    const data = (await res.json()) as Record<string, unknown>;
    if (typeof data.code === 'string') code = data.code;
    if (typeof data.message === 'string') message = data.message;
    if (typeof data.error === 'string') message = data.error;
    if (!MOCK_ENABLED && res.status === 400 && message.includes('Mã xác nhận')) code = 'CAPTCHA_INVALID';
    // Các trường bổ sung (requireCaptcha, retryAfterSec, captchaId…) có thể nằm ở details hoặc top-level.
    const { code: _code, message: _message, details: nested, ...rest } = data;
    details = nested !== undefined ? nested : Object.keys(rest).length > 0 ? rest : undefined;
  } catch {
    /* body không phải JSON */
  }
  const retryAfter = res.headers.get('Retry-After');
  if (retryAfter) retryAfterSec = Number(retryAfter) || undefined;
  return new ApiError(res.status, code, message, details, retryAfterSec);
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!MOCK_ENABLED) {
    const adapted = await backendRequest(path, options, backendApiRequest);
    if (adapted) return adapted.data as T;
  }
  return transport<T>(`${API_PREFIX}${path}`, options);
}

/** Direct access for Go-only capabilities; shares session refresh and errors. */
export function backendApiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return transport<T>(`/api${path}`, options);
}

async function transport<T>(path: string, options: RequestOptions): Promise<T> {
  const doFetch = async (): Promise<Response> => {
    const session = readStoredSession();
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (session?.accessToken && !headers.Authorization) headers.Authorization = `Bearer ${session.accessToken}`;
    let body: BodyInit | undefined;
    if (options.rawBody) {
      body = options.rawBody;
    } else if (options.formData) {
      body = options.formData;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    return fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
    });
  };

  let res = await doFetch();

  // Access token hết hạn → thử refresh một lần rồi gửi lại (BE-01).
  if (res.status === 401 && !options.skipAuthRefresh) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      res = await doFetch();
    } else {
      writeStoredSession(null);
      onSessionExpired?.();
      throw await parseError(res);
    }
  }

  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  if (options.responseType === 'blob') return await res.blob() as T;
  const text = await res.text();
  return text ? JSON.parse(text) as T : undefined as T;
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) => apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: RequestOptions) => apiRequest<T>(path, { ...options, method: 'DELETE' }),
};

/** Ghép query string, bỏ giá trị rỗng. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
