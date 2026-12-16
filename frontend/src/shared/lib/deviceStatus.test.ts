import { describe, expect, it } from 'vitest';
import { deriveConnectionState, isDeviceOnline, msUntilOffline } from './deviceStatus';
import { OFFLINE_AFTER_MS } from '@/shared/config/realtime';

const NOW = Date.parse('2026-12-16T03:00:00Z');
const ago = (ms: number): string => new Date(NOW - ms).toISOString();

describe('deriveConnectionState — suy Online/Offline từ last_seen (BE-06 · NT-04)', () => {
  it('heartbeat mới (15–30s) → ONLINE', () => {
    expect(deriveConnectionState(ago(15_000), NOW)).toBe('ONLINE');
    expect(deriveConnectionState(ago(30_000), NOW)).toBe('ONLINE');
  });
  it('đúng ngưỡng 35 giây vẫn ONLINE (an toàn cho SLA 40s)', () => {
    expect(deriveConnectionState(ago(OFFLINE_AFTER_MS), NOW)).toBe('ONLINE');
    expect(OFFLINE_AFTER_MS).toBe(35_000);
  });
  it('quá 35 giây → OFFLINE (kèm quét 5 giây vẫn ≤ 40 giây)', () => {
    expect(deriveConnectionState(ago(OFFLINE_AFTER_MS + 1), NOW)).toBe('OFFLINE');
    expect(deriveConnectionState(ago(40_000), NOW)).toBe('OFFLINE');
  });
  it('chưa từng báo cáo hoặc chuỗi hỏng → OFFLINE', () => {
    expect(deriveConnectionState(null, NOW)).toBe('OFFLINE');
    expect(deriveConnectionState('khong-phai-ngay', NOW)).toBe('OFFLINE');
  });
  it('isDeviceOnline khớp deriveConnectionState', () => {
    expect(isDeviceOnline(ago(10_000), NOW)).toBe(true);
    expect(isDeviceOnline(ago(36_000), NOW)).toBe(false);
  });
});

describe('msUntilOffline', () => {
  it('trả thời gian còn lại tới ngưỡng, 0 khi đã offline', () => {
    expect(msUntilOffline(ago(10_000), NOW)).toBe(OFFLINE_AFTER_MS - 10_000);
    expect(msUntilOffline(ago(50_000), NOW)).toBe(0);
    expect(msUntilOffline(null, NOW)).toBe(0);
  });
});
