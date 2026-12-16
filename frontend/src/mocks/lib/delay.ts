/** Tiện ích cho MSW: độ trễ mô phỏng, lỗi ngẫu nhiên có kiểm soát. */

const CHAOS_KEY = 'led-mock-chaos';

/** Bật/tắt "chaos" (lỗi ngẫu nhiên) qua localStorage để demo error state. */
export function isChaosEnabled(): boolean {
  try {
    return localStorage.getItem(CHAOS_KEY) === '1';
  } catch {
    return false;
  }
}

export function setChaosEnabled(on: boolean): void {
  try {
    if (on) localStorage.setItem(CHAOS_KEY, '1');
    else localStorage.removeItem(CHAOS_KEY);
  } catch {
    /* ignore */
  }
}

/** Độ trễ mạng giả lập: 150–550ms; cho phép truyền `fixed` khi cần nhanh. */
export function delay(ms?: number): Promise<void> {
  const base = ms ?? 150 + Math.random() * 400;
  return new Promise((resolve) => setTimeout(resolve, base));
}

/** Tỉ lệ lỗi ngẫu nhiên (chỉ khi bật chaos; mặc định 0). */
export function randomFailure(rate = 0.12): boolean {
  return isChaosEnabled() && Math.random() < rate;
}

export function jsonResponse(data: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...(headers ?? {}) },
  });
}

export function errorResponse(status: number, code: string, message: string, extra?: Record<string, unknown>, headers?: Record<string, string>): Response {
  return jsonResponse({ code, message, ...(extra ?? {}) }, status, headers);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
