/**
 * "Nơi đang sử dụng" của media (mock cho Drawer chi tiết + cảnh báo xóa — mục 4 "Kho media").
 * Playlist/phiên bản thật thuộc GĐ3; ở đây chỉ là dữ liệu tham chiếu để minh họa luồng.
 */
import type { MediaUsagePlace } from '@/shared/types/domain';

export function buildMediaUsage(): Map<string, MediaUsagePlace[]> {
  const map = new Map<string, MediaUsagePlace[]>();
  map.set('med-1', [
    { kind: 'PLAYLIST', id: 'pl-1', name: 'Chuẩn sảnh', effective: true },
    { kind: 'RELEASE', id: 'rel-7', name: 'Bản phát hành v7', effective: true },
  ]);
  map.set('med-2', [
    { kind: 'PLAYLIST', id: 'pl-1', name: 'Chuẩn sảnh', effective: true },
    { kind: 'RELEASE', id: 'rel-6', name: 'Bản phát hành v6', effective: true },
  ]);
  map.set('med-3', [{ kind: 'PLAYLIST', id: 'pl-2', name: 'Quảng cáo khai trương', effective: true }]);
  map.set('med-6', [{ kind: 'PLAYLIST', id: 'pl-3', name: 'Bản tin Q1', effective: true }]);
  map.set('med-7', [{ kind: 'PLAYLIST', id: 'pl-3', name: 'Bản tin Q1', effective: true }]);
  map.set('med-8', [
    { kind: 'PLAYLIST', id: 'pl-4', name: 'Cổng chào', effective: true },
    { kind: 'RELEASE', id: 'rel-2', name: 'Bản phát hành nháp v2', effective: false },
  ]);
  map.set('med-9', [{ kind: 'PLAYLIST', id: 'pl-5', name: 'Thương hiệu HN', effective: true }]);
  map.set('med-12', [{ kind: 'PLAYLIST', id: 'pl-6', name: 'Nhà ga', effective: true }]);
  return map;
}
