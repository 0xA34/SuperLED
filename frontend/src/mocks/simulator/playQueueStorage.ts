import { z } from 'zod';
import { playRecordSchema, type PlayRecord } from '@/features/reports/types';

/** VH-03: mô phỏng bộ nhớ bền cục bộ Player, không lưu thông tin xác thực. */
const key = 'led-demo-player-queued-plays-v1';
const queueSchema = z.array(playRecordSchema);

export function loadPlayQueue(): PlayRecord[] {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return [];
    const parsed = queueSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** Trả false nếu trình duyệt từ chối lưu; hàng đợi trong bộ nhớ vẫn được giữ. */
export function savePlayQueue(queue: readonly PlayRecord[]): boolean {
  try {
    if (!globalThis.localStorage) return false;
    globalThis.localStorage.setItem(key, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}
