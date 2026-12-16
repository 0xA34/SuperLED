/**
 * Logic thuần của danh sách thiết bị (FE-02): lọc, tìm kiếm, sắp xếp, nhãn trạng thái.
 * Không đụng React — test trực tiếp.
 */
import type { DeviceDto } from './types';

export interface DeviceFilter {
  search: string;
  /** 'all' | 'online' | 'offline' | 'revoked' */
  status: 'all' | 'online' | 'offline' | 'revoked';
  unitId: 'all' | string;
}

export const EMPTY_FILTER: DeviceFilter = { search: '', status: 'all', unitId: 'all' };

export function filterDevices(devices: readonly DeviceDto[], filter: DeviceFilter): DeviceDto[] {
  const q = filter.search.trim().toLowerCase();
  return devices.filter((d) => {
    if (filter.unitId !== 'all' && d.unitId !== filter.unitId) return false;
    if (filter.status === 'online' && !(d.isOnline && !d.isRevoked)) return false;
    if (filter.status === 'offline' && !(!d.isOnline && !d.isRevoked)) return false;
    if (filter.status === 'revoked' && !d.isRevoked) return false;
    if (q) {
      const hay = `${d.name} ${d.ipAddress} ${d.hardwareId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** Thiết bị có cảnh báo lệch phiên bản (đã giao > đã nhận hoặc nhận > đang hoạt động). */
export function hasVersionDrift(d: DeviceDto): boolean {
  const delivered = d.releaseDeliveredVersion;
  const received = d.releaseReceivedVersion;
  const active = d.releaseActiveVersion;
  if (delivered === null) return false;
  return (received ?? 0) < delivered || (active ?? 0) < (received ?? 0);
}

/** Mô tả ngắn trạng thái thu hồi để hiển thị badge: null nếu không bị thu hồi. */
export function revokedLabel(d: DeviceDto): 'AWAITING' | null {
  return d.isRevoked ? 'AWAITING' : null;
}
