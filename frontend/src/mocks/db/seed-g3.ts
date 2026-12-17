/**
 * Fixture GĐ3: playlist, lịch phát thật (kịch bản NT-02), nội dung mặc định của đơn vị.
 * Dữ liệu minh họa cho môi trường mô phỏng — không phải dữ liệu khách hàng.
 */
import type { Playlist, PlaylistItem, Schedule, UnitDefaultContent } from '@/shared/types/domain';

const now = Date.now();
const iso = (offsetMs: number): string => new Date(now + offsetMs).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function item(id: string, mediaId: string, position: number, imageDurationSec: number | null = null): PlaylistItem {
  return { id, mediaId, position, imageDurationSec };
}

export function buildPlaylists(): Playlist[] {
  const at = iso(-9 * DAY);
  return [
    {
      id: 'pl-1', unitId: 'u-hcm', name: 'Giới thiệu Toàn Trung', description: 'Giới thiệu giải pháp màn hình LED Toàn Trung trong giờ làm việc.',
      items: [item('pli-1', 'med-1', 0), item('pli-2', 'med-2', 1, 12)],
      createdAt: at, updatedAt: iso(-2 * DAY),
    },
    {
      id: 'pl-2', unitId: 'u-hcm', name: 'Giải pháp LED Indoor', description: 'Trình chiếu giải pháp LED Indoor và giới thiệu Toàn Trung.',
      items: [item('pli-3', 'med-3', 0, 15), item('pli-4', 'med-1', 1)],
      createdAt: at, updatedAt: iso(-1 * DAY),
    },
    {
      id: 'pl-3', unitId: 'u-hcm-q1', name: 'Sản phẩm showroom Toàn Trung', description: null,
      items: [item('pli-5', 'med-6', 0, 10), item('pli-6', 'med-7', 1)],
      createdAt: at, updatedAt: iso(-2 * DAY),
    },
    {
      id: 'pl-4', unitId: 'u-hcm-q7', name: 'Dự án Bình Vinh Sài Gòn', description: null,
      items: [item('pli-7', 'med-8', 0, 12)],
      createdAt: at, updatedAt: iso(-5 * DAY),
    },
    {
      id: 'pl-5', unitId: 'u-hn', name: 'Dự án LOTTE MART Hà Nội', description: null,
      items: [item('pli-8', 'med-9', 0), item('pli-9', 'med-10', 1, 10)],
      createdAt: at, updatedAt: iso(-4 * DAY),
    },
    {
      id: 'pl-6', unitId: 'u-dn-sb', name: 'LED outdoor Quy Nhơn', description: null,
      items: [item('pli-10', 'med-12', 0)],
      createdAt: at, updatedAt: iso(-6 * DAY),
    },
    {
      id: 'pl-7', unitId: 'u-hn-hk', name: 'LED Rubik Fuji Mart', description: null,
      items: [item('pli-11', 'med-11', 0, 15)],
      createdAt: at, updatedAt: iso(-7 * DAY),
    },
    {
      id: 'pl-8', unitId: 'u-dn', name: 'Dự án Toàn Trung miền Trung', description: null,
      items: [item('pli-12', 'med-14', 0)],
      createdAt: at, updatedAt: iso(-8 * DAY),
    },
  ];
}

/**
 * Kịch bản NT-02 trên Văn phòng Toàn Trung (u-hcm):
 * - sch-1: lịch đơn vị 08:00–17:00 mọi ngày, priority MEDIUM → pl-1.
 * - sch-2: lịch riêng Box "Toàn Trung · LED Indoor" (dev-hcm-1) 09:00–09:15 cùng priority → pl-2.
 *          09:00 lịch riêng thắng (hòa priority, riêng thiết bị thắng); 09:15 trả về lịch đơn vị.
 * - sch-3: lịch đơn vị "Đêm thứ Hai" T2 22:00–02:00, priority HIGH → pl-2.
 *          01:59 thứ Ba vẫn thuộc lịch này; 02:00 kết thúc.
 * - sch-4: lịch đã TẮT (minh họa bật/tắt; không tính xung đột).
 * Cặp xung đột chủ đích nằm ở u-hcm-q1 (sch-6 ⨯ sch-7) — để thử cảnh báo + server từ chối phát hành.
 */
export function buildSchedules(): Schedule[] {
  const at = iso(-10 * DAY);
  const put = (s: Omit<Schedule, 'createdAt' | 'updatedAt'>): Schedule => ({ ...s, createdAt: at, updatedAt: iso(-1 * DAY) });
  return [
    put({
      id: 'sch-1', unitId: 'u-hcm', title: 'Giờ làm việc Toàn Trung', scope: 'unit', deviceId: null,
      priority: 'MEDIUM', days: [], startDate: null, endDate: null,
      startMin: 8 * 60, endMin: 17 * 60, playlistId: 'pl-1', enabled: true,
    }),
    put({
      id: 'sch-2', unitId: 'u-hcm', title: 'Giới thiệu LED Indoor 15 phút', scope: 'device', deviceId: 'dev-hcm-1',
      priority: 'MEDIUM', days: [], startDate: null, endDate: null,
      startMin: 9 * 60, endMin: 9 * 60 + 15, playlistId: 'pl-2', enabled: true,
    }),
    put({
      id: 'sch-3', unitId: 'u-hcm', title: 'Đêm thứ Hai', scope: 'unit', deviceId: null,
      priority: 'HIGH', days: [1], startDate: null, endDate: null,
      startMin: 22 * 60, endMin: 2 * 60, playlistId: 'pl-2', enabled: true,
    }),
    put({
      id: 'sch-4', unitId: 'u-hcm', title: 'Sự kiện tối thứ Bảy (đã tắt)', scope: 'unit', deviceId: null,
      priority: 'LOW', days: [6], startDate: null, endDate: null,
      startMin: 18 * 60, endMin: 22 * 60, playlistId: 'pl-1', enabled: false,
    }),
    put({
      id: 'sch-5', unitId: 'u-hcm-q1', title: 'Giới thiệu sản phẩm showroom', scope: 'unit', deviceId: null,
      priority: 'MEDIUM', days: [1, 2, 3, 4, 5, 6], startDate: null, endDate: null,
      startMin: 6 * 60, endMin: 12 * 60, playlistId: 'pl-3', enabled: true,
    }),
    // Cặp xung đột chủ đích: cùng đơn vị, cùng phạm vi đơn vị, cùng MEDIUM, chồng Thứ Tư 11:00–12:00.
    put({
      id: 'sch-6', unitId: 'u-hcm-q1', title: 'Trải nghiệm LED COB thứ Tư', scope: 'unit', deviceId: null,
      priority: 'MEDIUM', days: [3], startDate: null, endDate: null,
      startMin: 11 * 60, endMin: 14 * 60, playlistId: 'pl-3', enabled: true,
    }),
    put({
      id: 'sch-7', unitId: 'u-hcm-q7', title: 'Dự án Bình Vinh cả ngày', scope: 'unit', deviceId: null,
      priority: 'LOW', days: [], startDate: null, endDate: null,
      startMin: 5 * 60, endMin: 23 * 60, playlistId: 'pl-4', enabled: true,
    }),
    put({
      id: 'sch-8', unitId: 'u-hn', title: 'Dự án LOTTE MART trong ngày', scope: 'unit', deviceId: null,
      priority: 'MEDIUM', days: [1, 2, 3, 4, 5], startDate: null, endDate: null,
      startMin: 7 * 60 + 30, endMin: 17 * 60 + 30, playlistId: 'pl-5', enabled: true,
    }),
    put({
      id: 'sch-9', unitId: 'u-hn-hk', title: 'LED Rubik Fuji Mart trong ngày', scope: 'unit', deviceId: null,
      priority: 'LOW', days: [], startDate: null, endDate: null,
      startMin: 8 * 60, endMin: 18 * 60, playlistId: 'pl-7', enabled: true,
    }),
    put({
      id: 'sch-10', unitId: 'u-dn-sb', title: 'LED outdoor Quy Nhơn trong ngày', scope: 'unit', deviceId: null,
      priority: 'LOW', days: [], startDate: null, endDate: null,
      startMin: 5 * 60, endMin: 23 * 60, playlistId: 'pl-6', enabled: true,
    }),
    put({
      id: 'sch-11', unitId: 'u-dn', title: 'Trụ sở giờ hành chính', scope: 'unit', deviceId: null,
      priority: 'MEDIUM', days: [1, 2, 3, 4, 5], startDate: null, endDate: null,
      startMin: 8 * 60, endMin: 17 * 60, playlistId: 'pl-8', enabled: true,
    }),
  ];
}

/** Nội dung mặc định của từng đơn vị (SRS 2.3) — dùng khi không có lịch hiệu lực. */
export function buildContentDefaults(): Map<string, UnitDefaultContent> {
  const at = iso(-1 * DAY);
  const map = new Map<string, UnitDefaultContent>();
  const put = (unitId: string, playlistId: string | null, text: string | null): void => {
    map.set(unitId, { playlistId, text, updatedAt: at });
  };
  put('u-hcm', 'pl-1', null);
  put('u-hcm-q1', 'pl-3', null);
  put('u-hcm-q7', 'pl-4', null);
  put('u-hn', 'pl-5', null);
  put('u-hn-hk', null, 'Chào mừng quý khách đến Dự án Fuji Mart Hà Nội');
  put('u-dn-sb', 'pl-6', null);
  put('u-dn', null, 'Dự án Miền Trung — Giải pháp hiển thị LED Toàn Trung');
  put('u-root', null, null);
  return map;
}
