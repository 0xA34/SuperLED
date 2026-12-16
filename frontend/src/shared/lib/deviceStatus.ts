/**
 * Suy ra trạng thái kết nối thiết bị từ last_seen (BE-06, mục 5.2).
 * Hàm thuần dùng chung cho mock "server", Dashboard và danh sách thiết bị → mọi nơi ra cùng kết quả.
 */
import { OFFLINE_AFTER_MS } from '@/shared/config/realtime';

export type ConnectionState = 'ONLINE' | 'OFFLINE';

/** Còn gọi là "báo cáo lần cuối" — tính theo ngưỡng OFFLINE_AFTER_MS kể từ last_seen. */
export function deriveConnectionState(lastSeenIso: string | null, nowMs: number = Date.now()): ConnectionState {
  if (!lastSeenIso) return 'OFFLINE';
  const t = Date.parse(lastSeenIso);
  if (Number.isNaN(t)) return 'OFFLINE';
  // 35 giây kể từ last_seen: đúng bằng ngưỡng thì vẫn coi là online (biên an toàn cho SLA 40s).
  return nowMs - t <= OFFLINE_AFTER_MS ? 'ONLINE' : 'OFFLINE';
}

export function isDeviceOnline(lastSeenIso: string | null, nowMs: number = Date.now()): boolean {
  return deriveConnectionState(lastSeenIso, nowMs) === 'ONLINE';
}

/** Số mili-giây còn lại trước khi thiết bị bị coi là mất liên lạc (0 nếu đã offline). */
export function msUntilOffline(lastSeenIso: string | null, nowMs: number = Date.now()): number {
  if (!lastSeenIso) return 0;
  const t = Date.parse(lastSeenIso);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, t + OFFLINE_AFTER_MS - nowMs);
}
