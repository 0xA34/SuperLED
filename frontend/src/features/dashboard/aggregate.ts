/**
 * Tổng hợp số liệu Dashboard (FE-01) — HÀM THUẦN, unit test chứng minh số liệu khớp
 * danh sách thiết bị và kho media trong phạm vi quyền đang chọn.
 * Quy tắc đếm:
 * - Online/Offline: thiết bị KHÔNG bị thu hồi trong phạm vi; Online = isOnline (server đã suy từ last_seen).
 * - Dung lượng đã dùng: tổng sizeBytes của media trong phạm vi (kể cả tệp lỗi — vẫn chiếm chỗ),
 *   tách riêng phần "sẵn sàng" để hiển thị.
 * - Lịch đang phát: số khung lịch còn hiệu lực tại thời điểm T theo múi giờ từng đơn vị,
 *   chỉ tính cho các đơn vị trong phạm vi CÓ ít nhất một thiết bị hiển thị (khớp với danh sách thiết bị của Operator).
 * - Thiết bị chờ ghép: phiên PENDING còn hiệu lực (chỉ admin có quyền ghép mới thấy số này).
 */
import type { DeviceDto } from '@/features/devices/types';
import type { MediaFile, ScheduleSlot, Unit } from '@/shared/types/domain';
import { isSlotActiveAt } from '@/shared/lib/slot-time';

export interface UnitAggregate {
  unitId: string;
  unitName: string;
  online: number;
  offline: number;
  revoked: number;
  mediaBytes: number;
  mediaReadyBytes: number;
  mediaCount: number;
}

export interface DashboardAggregate {
  online: number;
  offline: number;
  revokedAwaiting: number;
  deviceCount: number;
  mediaUsedBytes: number;
  mediaReadyBytes: number;
  mediaCount: number;
  activeSlots: number;
  byUnit: UnitAggregate[];
  /** Danh sách thiết bị để dựng khối "Đang phát lúc này" — giữ nguyên thứ tự: online trước, rồi theo tên. */
  devices: DeviceDto[];
}

export interface AggregateInput {
  devices: readonly DeviceDto[];
  media: readonly MediaFile[];
  schedules: readonly ScheduleSlot[];
  units: readonly Unit[];
  /** Tập unitId đang hiển thị theo ScopePicker. */
  visibleUnitIds: ReadonlySet<string>;
  now: Date;
}

function emptyAgg(unit: Unit): UnitAggregate {
  return { unitId: unit.id, unitName: unit.name, online: 0, offline: 0, revoked: 0, mediaBytes: 0, mediaReadyBytes: 0, mediaCount: 0 };
}

export function aggregateDashboard(input: AggregateInput): DashboardAggregate {
  const { devices, media, schedules, units, visibleUnitIds, now } = input;
  const unitsById = new Map(units.map((u) => [u.id, u]));

  const devicesInScope = devices.filter((d) => visibleUnitIds.has(d.unitId));
  const mediaInScope = media.filter((m) => visibleUnitIds.has(m.unitId));

  const byUnitMap = new Map<string, UnitAggregate>();
  for (const unit of units) {
    if (visibleUnitIds.has(unit.id)) byUnitMap.set(unit.id, emptyAgg(unit));
  }

  let online = 0;
  let offline = 0;
  let revokedAwaiting = 0;
  for (const d of devicesInScope) {
    const agg = byUnitMap.get(d.unitId);
    if (d.isRevoked) {
      revokedAwaiting += 1;
      if (agg) agg.revoked += 1;
    } else if (d.isOnline) {
      online += 1;
      if (agg) agg.online += 1;
    } else {
      offline += 1;
      if (agg) agg.offline += 1;
    }
  }

  let mediaUsedBytes = 0;
  let mediaReadyBytes = 0;
  for (const m of mediaInScope) {
    mediaUsedBytes += m.sizeBytes;
    if (m.status === 'READY') mediaReadyBytes += m.sizeBytes;
    const agg = byUnitMap.get(m.unitId);
    if (agg) {
      agg.mediaBytes += m.sizeBytes;
      if (m.status === 'READY') agg.mediaReadyBytes += m.sizeBytes;
      agg.mediaCount += 1;
    }
  }

  // Lịch đang phát: chỉ đếm ở đơn vị có thiết bị hiển thị (khớp danh sách thiết bị của người dùng).
  const unitsWithDevices = new Set(devicesInScope.map((d) => d.unitId));
  let activeSlots = 0;
  for (const s of schedules) {
    if (!visibleUnitIds.has(s.unitId) || !unitsWithDevices.has(s.unitId)) continue;
    const tz = unitsById.get(s.unitId)?.timezone ?? 'Asia/Ho_Chi_Minh';
    if (isSlotActiveAt(s, now, tz)) activeSlots += 1;
  }

  // Chỉ giữ các đơn vị có dữ liệu (thiết bị hoặc media) để biểu đồ không rỗng nhãn.
  const byUnit = [...byUnitMap.values()]
    .filter((a) => a.online + a.offline + a.revoked + a.mediaCount > 0)
    .sort((a, b) => b.mediaBytes + (b.online + b.offline) * 1e9 - (a.mediaBytes + (a.online + a.offline) * 1e9));

  const devicesSorted = [...devicesInScope].sort((a, b) => {
    const ka = a.isRevoked ? 2 : a.isOnline ? 0 : 1;
    const kb = b.isRevoked ? 2 : b.isOnline ? 0 : 1;
    return ka - kb || a.name.localeCompare(b.name, 'vi');
  });

  return {
    online,
    offline,
    revokedAwaiting,
    deviceCount: devicesInScope.length,
    mediaUsedBytes,
    mediaReadyBytes,
    mediaCount: mediaInScope.length,
    activeSlots,
    byUnit,
    devices: devicesSorted,
  };
}
