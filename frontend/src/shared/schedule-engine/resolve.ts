/**
 * Engine chọn nội dung: hàm thuần, dùng chung preview Web, Dashboard.
 * Thứ tự ưu tiên: [mẫu kiểm tra] > thông báo còn hạn > lịch (priority lớn thắng,
 * hòa → lịch riêng thiết bị thắng) > nội dung mặc định > nội dung chờ tích hợp.
 * Media không READY hoặc đã hết hạn bị bỏ qua.
 */
import type {
  PlaylistRef,
  ResolveContext,
  ResolveResult,
  ScheduleRule,
  Priority,
} from './types';
import { PRIORITY_RANK } from './types';
import { isRuleActiveAt } from './window';
import { describeScheduleShort, timeRangeLabel } from './labels';

function priorityLabel(p: Priority): string {
  return p === 'HIGH' ? 'Cao' : p === 'MEDIUM' ? 'Trung bình' : 'Thấp';
}

function playableMedia(playlist: PlaylistRef, at: number): { ids: string[]; skipped: string[] } {
  const ids: string[] = [];
  const skipped: string[] = [];
  for (const item of playlist.items) {
    const m = item.media;
    const expired = !!m.expiryEndAt && Date.parse(m.expiryEndAt) <= at;
    const notStarted = !!m.expiryStartAt && at < Date.parse(m.expiryStartAt);
    if (m.status === 'READY' && !expired && !notStarted) ids.push(item.mediaId);
    else skipped.push(item.mediaId);
  }
  return { ids, skipped };
}

/** Lịch có hiệu lực cho thiết bị này không (đúng đơn vị; lịch đơn vị chỉ áp thiết bị trực thuộc đúng đơn vị). */
export function ruleAppliesToDevice(rule: ScheduleRule, ctx: Pick<ResolveContext, 'unitId' | 'device'>): boolean {
  if (!rule.enabled) return false;
  if (rule.unitId !== ctx.unitId) return false;
  if (ctx.device.unitId !== ctx.unitId) return false;
  if (rule.scope === 'unit') return true;
  if (rule.scope === 'group') return rule.groupDeviceIds?.includes(ctx.device.id) ?? false;
  return rule.deviceId === ctx.device.id;
}

/** Chọn lịch thắng trong các lịch đang hiệu lực: priority lớn thắng, hòa → lịch riêng thiết bị thắng. */
export function pickWinningSchedule(active: ScheduleRule[]): ScheduleRule | null {
  if (active.length === 0) return null;
  const sorted = [...active].sort((a, b) => {
    const r = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (r !== 0) return r;
    const scopeRank = (s: ScheduleRule) => (s.scope === 'unit' ? 1 : 0);
    const sc = scopeRank(a) - scopeRank(b);
    if (sc !== 0) return sc;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return sorted[0] ?? null;
}

export function resolveContent(ctx: ResolveContext, at: number): ResolveResult {
  const tz = ctx.tz || 'Asia/Ho_Chi_Minh';
  const base = { mediaIds: [] as string[], skippedMediaIds: [] as string[] };

  // Thiết bị đã thu hồi liên lạc: không phát.
  if (ctx.device.revoked) {
    return {
      ...base,
      kind: 'NONE',
      reason: {
        source: 'NO_CONTENT',
        key: 'schedules.reason.deviceInactive',
        detail: 'Thiết bị đã thu hồi liên lạc',
      },
    };
  }

  // Đồng hồ thiết bị không tin cậy → nội dung chờ tích hợp.
  if (ctx.clockTrusted === false) {
    return {
      ...base,
      kind: 'TEXT',
      text: 'Chờ đồng bộ thời gian',
      reason: {
        source: 'PENDING_INTEGRATION',
        key: 'schedules.reason.clockUntrusted',
        detail: 'Đồng hồ không tin cậy — hiển thị nội dung chờ tích hợp',
      },
    };
  }

  // 1) Mẫu kiểm tra tín hiệu (nếu có, đang bật và áp cho thiết bị).
  const pattern = (ctx.testPatterns ?? []).find(
    (p) =>
      p.active &&
      p.unitId === ctx.unitId &&
      (!p.deviceIds || p.deviceIds.length === 0 || p.deviceIds.includes(ctx.device.id)),
  );
  if (pattern) {
    return {
      ...base,
      kind: 'TEXT',
      text: 'Mẫu kiểm tra tín hiệu',
      reason: {
        source: 'TEST_PATTERN',
        key: 'schedules.reason.testPattern',
        refId: pattern.id,
        detail: 'Mẫu kiểm tra tín hiệu đang bật',
      },
    };
  }

  // 2) Thông báo còn hạn (startAt <= at < endAt).
  const anns = (ctx.announcements ?? []).filter(
    (a) =>
      a.active &&
      a.unitId === ctx.unitId &&
      Date.parse(a.startAt) <= at &&
      at < Date.parse(a.endAt) &&
      (!a.deviceIds || a.deviceIds.length === 0 || a.deviceIds.includes(ctx.device.id)),
  );
  anns.sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt));
  const ann = anns[0];
  if (ann) {
    return {
      ...base,
      kind: 'TEXT',
      text: ann.title,
      reason: {
        source: 'ANNOUNCEMENT',
        key: 'schedules.reason.announcement',
        refId: ann.id,
        params: { title: ann.title },
        detail: `Thông báo còn hạn: ${ann.title}`,
      },
    };
  }

  // 3) Lịch đang hiệu lực.
  const active = ctx.schedules.filter((s) => ruleAppliesToDevice(s, ctx) && isRuleActiveAt(s, at, tz));
  const winner = pickWinningSchedule(active);
  if (winner) {
    const playlist = ctx.playlists.find((p) => p.id === winner.playlistId);
    if (playlist) {
      const { ids, skipped } = playableMedia(playlist, at);
      if (ids.length > 0) {
        return {
          kind: 'PLAYLIST',
          playlistId: playlist.id,
          mediaIds: ids,
          skippedMediaIds: skipped,
          scheduleId: winner.id,
          reason: {
            source: 'SCHEDULE',
            key: 'schedules.reason.schedule',
            refId: winner.id,
            params: {
              title: winner.title,
              time: timeRangeLabel(winner.startMin, winner.endMin),
              priority: priorityLabel(winner.priority),
              playlist: playlist.name,
            },
            detail: `Lịch “${winner.title}” (${describeScheduleShort(winner)}) · ưu tiên ${priorityLabel(winner.priority)} → playlist “${playlist.name}”`,
          },
        };
      }
      // Playlist không còn media phát được → xét tiếp nội dung mặc định.
      if (skipped.length > 0) base.skippedMediaIds = skipped;
    }
  }

  // 4) Nội dung mặc định của đơn vị.
  const def = ctx.defaultContent;
  if (def?.playlistId) {
    const playlist = ctx.playlists.find((p) => p.id === def.playlistId);
    if (playlist) {
      const { ids, skipped } = playableMedia(playlist, at);
      if (ids.length > 0) {
        return {
          kind: 'PLAYLIST',
          playlistId: playlist.id,
          mediaIds: ids,
          skippedMediaIds: [...base.skippedMediaIds, ...skipped],
          reason: {
            source: 'DEFAULT',
            key: 'schedules.reason.defaultPlaylist',
            params: { playlist: playlist.name },
            detail: `Nội dung mặc định → playlist “${playlist.name}”`,
          },
        };
      }
      base.skippedMediaIds = [...base.skippedMediaIds, ...skipped];
    }
  }
  if (def?.text) {
    return {
      kind: 'TEXT',
      text: def.text,
      mediaIds: [],
      skippedMediaIds: base.skippedMediaIds,
      reason: {
        source: 'DEFAULT',
        key: 'schedules.reason.defaultText',
        params: { text: def.text },
        detail: `Nội dung mặc định: ${def.text}`,
      },
    };
  }

  // 5) Nội dung chờ tích hợp.
  return {
    kind: 'TEXT',
    text: 'Chờ tích hợp nội dung',
    mediaIds: [],
    skippedMediaIds: base.skippedMediaIds,
    reason: {
      source: 'PENDING_INTEGRATION',
      key: 'schedules.reason.pendingIntegration',
      detail: 'Không có lịch/mặc định — hiển thị nội dung chờ tích hợp',
    },
  };
}
