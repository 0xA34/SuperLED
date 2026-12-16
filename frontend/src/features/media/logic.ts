/**
 * Logic thuần cho kho media (FE-03): lọc, tìm kiếm, nhãn hiển thị, lựa chọn.
 */
import type { MediaDto } from './types';
import { expiryState, type ExpiryState } from '@/shared/lib/expiry';
import { formatClock } from '@/shared/lib/format';

export interface MediaFilter {
  search: string;
  folder: 'all' | string;
  tag: 'all' | string;
  status: 'all' | 'READY' | 'PROCESSING' | 'PENDING' | 'FAILED';
  type: 'all' | 'VIDEO' | 'IMAGE';
  unitId: 'all' | string;
}

export const EMPTY_MEDIA_FILTER: MediaFilter = {
  search: '',
  folder: 'all',
  tag: 'all',
  status: 'all',
  type: 'all',
  unitId: 'all',
};

export function filterMedia(list: readonly MediaDto[], f: MediaFilter): MediaDto[] {
  const q = f.search.trim().toLowerCase();
  return list.filter((m) => {
    if (f.unitId !== 'all' && m.unitId !== f.unitId) return false;
    if (f.folder !== 'all' && (m.folder ?? '') !== f.folder) return false;
    if (f.tag !== 'all' && !m.tags.includes(f.tag)) return false;
    if (f.status !== 'all' && m.status !== f.status) return false;
    if (f.type !== 'all' && m.type !== f.type) return false;
    if (q) {
      const hay = `${m.name} ${m.folder ?? ''} ${m.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** Danh sách thư mục / thẻ có thật trong dữ liệu (chỉ những giá trị đang dùng). */
export function collectFacets(list: readonly MediaDto[]): { folders: string[]; tags: string[] } {
  const folders = new Set<string>();
  const tags = new Set<string>();
  for (const m of list) {
    if (m.folder) folders.add(m.folder);
    for (const tg of m.tags) tags.add(tg);
  }
  return {
    folders: [...folders].sort((a, b) => a.localeCompare(b, 'vi')),
    tags: [...tags].sort((a, b) => a.localeCompare(b, 'vi')),
  };
}

export function expiryBadgeOf(m: Pick<MediaDto, 'expiry'>, nowMs: number = Date.now()): Exclude<ExpiryState, 'NONE'> | null {
  const s = expiryState(m.expiry, nowMs);
  return s === 'NONE' ? null : s;
}

/** Thời lượng hiển thị: ảnh = "Ảnh tĩnh", video = mm:ss. */
export function durationLabel(m: Pick<MediaDto, 'type' | 'durationSec'>): string {
  if (m.type === 'IMAGE') return 'Ảnh tĩnh';
  return formatClock(m.durationSec);
}

export interface UnitStorageSummary {
  unitId: string;
  unitName: string;
  usedBytes: number;
  readyBytes: number;
  count: number;
  readyCount: number;
}

/** Thống kê dung lượng theo đơn vị đầu trang media (FE-03). */
export function summarizeStorageByUnit(
  list: readonly MediaDto[],
  units: readonly { id: string; name: string }[],
): { byUnit: UnitStorageSummary[]; totalBytes: number; totalCount: number } {
  const map = new Map<string, UnitStorageSummary>();
  for (const u of units) map.set(u.id, { unitId: u.id, unitName: u.name, usedBytes: 0, readyBytes: 0, count: 0, readyCount: 0 });
  let totalBytes = 0;
  let totalCount = 0;
  for (const m of list) {
    totalBytes += m.sizeBytes;
    totalCount += 1;
    const s = map.get(m.unitId);
    if (!s) continue;
    s.usedBytes += m.sizeBytes;
    s.count += 1;
    if (m.status === 'READY') {
      s.readyBytes += m.sizeBytes;
      s.readyCount += 1;
    }
  }
  const byUnit = [...map.values()].filter((s) => s.count > 0).sort((a, b) => b.usedBytes - a.usedBytes);
  return { byUnit, totalBytes, totalCount };
}
