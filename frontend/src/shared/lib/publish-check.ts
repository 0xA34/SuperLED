/**
 * Kiểm tra điều kiện phát hành (BE-09, VH-06) — HÀM THUẦN dùng chung cho
 * cả mock server (từ chối phát hành) và Web (liệt kê lỗi + dẫn chỗ sửa).
 * Trả về lỗi chặn (`errors`) và cảnh báo (`warnings`), kèm khóa i18n + tham số.
 */
import { findConflicts, validateSchedule, type ScheduleRule } from '@/shared/schedule-engine';

export interface PublishMediaInfo {
  id: string;
  unitId: string;
  name: string;
  type: 'VIDEO' | 'IMAGE';
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
  expiryStartAt: string | null;
  expiryEndAt: string | null;
}

export interface PublishPlaylist {
  id: string;
  unitId: string;
  name: string;
  items: { mediaId: string; media: PublishMediaInfo | null }[];
}

export interface PublishCheckInput {
  unitId: string;
  /** Toàn bộ lịch của đơn vị (cả đang tắt). */
  schedules: ScheduleRule[];
  /** Playlist của đơn vị kèm media (null nếu tệp đã bị xóa). */
  playlists: PublishPlaylist[];
  defaultContent: { playlistId: string | null; text: string | null } | null;
  devices: { id: string; unitId: string; name: string; revoked: boolean }[];
  now: number;
}

export type PublishIssueCode =
  | 'SCHEDULE_INVALID'
  | 'SCHEDULE_CONFLICT'
  | 'PLAYLIST_MISSING'
  | 'PLAYLIST_EMPTY'
  | 'MEDIA_NOT_READY'
  | 'MEDIA_MISSING'
  | 'MEDIA_EXPIRED'
  | 'UNIT_MISMATCH'
  | 'DEVICE_MISSING'
  | 'DEVICE_REVOKED'
  | 'NO_TARGETS'
  | 'NO_SCHEDULES';

export interface PublishIssue {
  code: PublishIssueCode;
  /** Khóa i18n (nhóm `releases.blockers.*`). */
  key: string;
  params: Record<string, string | number>;
  /** Chỗ sửa gợi ý trên Web. */
  refType?: 'schedule' | 'playlist' | 'media';
  refId?: string;
}

export interface PublishCheckResult {
  errors: PublishIssue[];
  warnings: PublishIssue[];
}

function issue(
  code: PublishIssueCode,
  params: Record<string, string | number>,
  ref?: Pick<PublishIssue, 'refType' | 'refId'>,
): PublishIssue {
  return { code, key: `releases.blockers.${lowerFirst(code)}`, params, ...(ref ?? {}) };
}

function lowerFirst(s: string): string {
  const parts = s.split('_').map((p, i) => (i === 0 ? p.toLowerCase() : p.charAt(0) + p.slice(1).toLowerCase()));
  return parts.join('');
}

export function findPublishBlockers(input: PublishCheckInput): PublishCheckResult {
  const errors: PublishIssue[] = [];
  const warnings: PublishIssue[] = [];
  const { unitId, schedules, playlists, defaultContent, devices, now } = input;

  const enabled = schedules.filter((s) => s.enabled);
  const playlistById = new Map(playlists.map((p) => [p.id, p]));
  const deviceById = new Map(devices.map((d) => [d.id, d]));

  // 1) Lịch: hợp lệ + xung đột chính xác trên lưới (cùng priority, cùng phạm vi, chồng giờ).
  for (const s of enabled) {
    const v = validateSchedule(s);
    const first = v.issues[0];
    if (first) {
      errors.push(issue('SCHEDULE_INVALID', { title: s.title, reason: first.key }, { refType: 'schedule', refId: s.id }));
    }
  }
  for (const c of findConflicts(enabled)) {
    errors.push(issue('SCHEDULE_CONFLICT', { detail: c.detail }, { refType: 'schedule', refId: c.aId }));
  }
  if (enabled.length === 0) {
    warnings.push(issue('NO_SCHEDULES', {}));
  }

  // 2) Liên kết đơn vị: lịch → playlist, lịch thiết bị → thiết bị cùng đơn vị.
  const referencedPlaylistIds = new Set<string>();
  for (const s of enabled) {
    referencedPlaylistIds.add(s.playlistId);
    const p = playlistById.get(s.playlistId);
    if (!p) {
      errors.push(issue('PLAYLIST_MISSING', { title: s.title }, { refType: 'schedule', refId: s.id }));
    } else if (p.unitId !== unitId) {
      errors.push(issue('UNIT_MISMATCH', { name: p.name }, { refType: 'playlist', refId: p.id }));
    }
    if (s.scope === 'device') {
      const d = s.deviceId ? deviceById.get(s.deviceId) : undefined;
      if (!d || d.unitId !== unitId) {
        errors.push(issue('DEVICE_MISSING', { title: s.title }, { refType: 'schedule', refId: s.id }));
      } else if (d.revoked) {
        warnings.push(issue('DEVICE_REVOKED', { title: s.title, device: d.name }, { refType: 'schedule', refId: s.id }));
      }
    }
  }
  if (defaultContent?.playlistId) {
    referencedPlaylistIds.add(defaultContent.playlistId);
    const p = playlistById.get(defaultContent.playlistId);
    if (!p) errors.push(issue('PLAYLIST_MISSING', { title: 'Nội dung mặc định' }));
    else if (p.unitId !== unitId) errors.push(issue('UNIT_MISMATCH', { name: p.name }, { refType: 'playlist', refId: p.id }));
  }

  // 3) Media: chỉ READY; cùng đơn vị; cảnh báo hết hạn / chưa hiệu lực (engine sẽ bỏ qua khi phát).
  const notReady = new Set<string>();
  const missing = new Set<string>();
  const expired = new Set<string>();
  const emptyPlaylists = new Set<string>();
  for (const pid of referencedPlaylistIds) {
    const p = playlistById.get(pid);
    if (!p || p.unitId !== unitId) continue;
    if (p.items.length === 0) emptyPlaylists.add(p.name);
    for (const item of p.items) {
      const m = item.media;
      if (!m) {
        missing.add(item.mediaId);
        continue;
      }
      if (m.unitId !== unitId) {
        errors.push(issue('UNIT_MISMATCH', { name: m.name }, { refType: 'media', refId: m.id }));
      }
      if (m.status !== 'READY') {
        notReady.add(m.name);
        errors.push(issue('MEDIA_NOT_READY', { name: m.name }, { refType: 'media', refId: m.id }));
      }
      const ended = !!m.expiryEndAt && Date.parse(m.expiryEndAt) <= now;
      const notStarted = !!m.expiryStartAt && now < Date.parse(m.expiryStartAt);
      if (m.status === 'READY' && (ended || notStarted)) expired.add(m.name);
    }
  }
  for (const id of missing) {
    errors.push(issue('MEDIA_MISSING', { name: id }, { refType: 'media', refId: id }));
  }
  if (expired.size > 0) warnings.push(issue('MEDIA_EXPIRED', { names: [...expired].join(', ') }));
  for (const name of emptyPlaylists) warnings.push(issue('PLAYLIST_EMPTY', { name }));

  // 4) Phạm vi thiết bị đích: cần ít nhất một Box chưa thu hồi trong đơn vị.
  const targets = devices.filter((d) => d.unitId === unitId && !d.revoked);
  if (targets.length === 0) errors.push(issue('NO_TARGETS', {}));

  return { errors, warnings };
}
