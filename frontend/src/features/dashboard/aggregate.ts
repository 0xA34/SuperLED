/**
 * Tổng hợp số liệu Dashboard (FE-01, C5) — HÀM THUẦN, unit test chứng minh số liệu khớp
 * danh sách thiết bị và kho media trong phạm vi quyền đang chọn.
 * Quy tắc đếm:
 * - Online/Offline: thiết bị KHÔNG bị thu hồi trong phạm vi; Online = isOnline (server đã suy từ last_seen).
 * - Dung lượng đã dùng: tổng sizeBytes của media trong phạm vi (kể cả tệp lỗi — vẫn chiếm chỗ).
 * - "Lịch đang phát": dùng ENGINE THẬT (resolveContent) cho từng thiết bị trong phạm vi —
 *   số thiết bị mà engine chọn lịch tại thời điểm xét, tách theo nguồn: lịch / mặc định / chờ tích hợp.
 * - Thiết bị chờ ghép: phiên PENDING còn hiệu lực (chỉ admin có quyền ghép mới thấy số này).
 */
import type { DeviceDto } from '@/features/devices/types';
import type { MediaFile, Unit } from '@/shared/types/domain';
import { resolveContent, type PlaylistRef, type ResolveResult, type ScheduleRule } from '@/shared/schedule-engine';
import { buildResolveContext, toPlaylistRef } from '@/shared/lib/schedule-adapt';
import type { PlaylistLike } from '@/shared/lib/schedule-adapt';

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

/** Kết quả engine chọn nội dung cho một thiết bị tại thời điểm xét (C5). */
export interface DeviceEnginePick {
  deviceId: string;
  result: ResolveResult;
}

export interface DashboardAggregate {
  online: number;
  offline: number;
  revokedAwaiting: number;
  deviceCount: number;
  mediaUsedBytes: number;
  mediaReadyBytes: number;
  mediaCount: number;
  /** Số thiết bị (chưa thu hồi) mà engine chọn LỊCH tại thời điểm xét. */
  activeSchedules: number;
  /** Số thiết bị engine chọn nội dung mặc định. */
  defaultContentDevices: number;
  /** Số thiết bị engine rơi vào nội dung chờ tích hợp. */
  pendingIntegrationDevices: number;
  /** Kết quả engine cho từng thiết bị (khớp danh sách `devices` bên dưới). */
  picks: DeviceEnginePick[];
  byUnit: UnitAggregate[];
  /** Danh sách thiết bị để dựng khối "Đang phát lúc này" — giữ nguyên thứ tự: online trước, rồi theo tên. */
  devices: DeviceDto[];
}

export interface AggregateInput {
  devices: readonly DeviceDto[];
  media: readonly MediaFile[];
  /** Lịch phát trong phạm vi đọc. */
  schedules: readonly ScheduleRule[];
  /** Playlist trong phạm vi đọc (kèm media đã gắn). */
  playlists: readonly PlaylistLike[];
  /** Nội dung mặc định theo đơn vị. */
  contentDefaults: ReadonlyMap<string, { playlistId: string | null; text: string | null }>;
  units: readonly Unit[];
  /** Tập unitId đang hiển thị theo ScopePicker. */
  visibleUnitIds: ReadonlySet<string>;
  now: Date;
}

function emptyAgg(unit: Unit): UnitAggregate {
  return { unitId: unit.id, unitName: unit.name, online: 0, offline: 0, revoked: 0, mediaBytes: 0, mediaReadyBytes: 0, mediaCount: 0 };
}

export function aggregateDashboard(input: AggregateInput): DashboardAggregate {
  const { devices, media, schedules, playlists, contentDefaults, units, visibleUnitIds, now } = input;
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

  // ---- C5: engine chọn nội dung cho từng thiết bị (chỉ đơn vị đang hiển thị, thiết bị chưa thu hồi).
  const playlistRefs: PlaylistRef[] = playlists.map(toPlaylistRef);
  const at = now.getTime();
  const picks: DeviceEnginePick[] = [];
  let activeSchedules = 0;
  let defaultContentDevices = 0;
  let pendingIntegrationDevices = 0;

  for (const d of devicesInScope) {
    if (d.isRevoked) continue;
    const unit = unitsById.get(d.unitId);
    if (!unit) continue;
    const def = contentDefaults.get(d.unitId) ?? null;
    const ctx = buildResolveContext({
      tz: unit.timezone,
      unitId: d.unitId,
      device: { id: d.id, unitId: d.unitId, name: d.name, revoked: d.isRevoked },
      schedules: schedules.filter((s) => s.unitId === d.unitId),
      playlists: playlistRefs.filter((p) => p.unitId === d.unitId),
      defaultContent: def,
      clockTrusted: true,
    });
    const result = resolveContent(ctx, at);
    picks.push({ deviceId: d.id, result });
    if (result.reason.source === 'SCHEDULE') activeSchedules += 1;
    else if (result.reason.source === 'DEFAULT') defaultContentDevices += 1;
    else if (result.reason.source === 'PENDING_INTEGRATION') pendingIntegrationDevices += 1;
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
    activeSchedules,
    defaultContentDevices,
    pendingIntegrationDevices,
    picks,
    byUnit,
    devices: devicesSorted,
  };
}

/** Nhãn i18n cho nguồn engine (dùng chung khối KPI + bảng "Đang phát lúc này"). */
export function engineSourceLabelKey(source: ResolveResult['reason']['source']): string {
  switch (source) {
    case 'TEST_PATTERN':
      return 'schedules.preview.source.TEST_PATTERN';
    case 'ANNOUNCEMENT':
      return 'schedules.preview.source.ANNOUNCEMENT';
    case 'SCHEDULE':
      return 'schedules.preview.source.SCHEDULE';
    case 'DEFAULT':
      return 'schedules.preview.source.DEFAULT';
    case 'PENDING_INTEGRATION':
      return 'schedules.preview.source.PENDING_INTEGRATION';
    default:
      return 'schedules.preview.source.NO_CONTENT';
  }
}
