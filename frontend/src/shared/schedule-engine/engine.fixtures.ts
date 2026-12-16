/** Fixture dùng chung cho test engine lịch (hàm thuần, không phụ thuộc React). */
import {
  DEFAULT_TZ,
  epochAtLocal,
  type PlaylistRef,
  type ResolveContext,
  type ScheduleRule,
} from './index';

export const TZ = DEFAULT_TZ; // Asia/Ho_Chi_Minh (+07, không DST)

export function rule(p: Partial<ScheduleRule> & { id: string }): ScheduleRule {
  return {
    unitId: 'u-hcm',
    scope: 'unit',
    deviceId: null,
    title: 'Lịch',
    priority: 'MEDIUM',
    days: [1, 2, 3, 4, 5],
    startDate: null,
    endDate: null,
    startMin: 8 * 60,
    endMin: 17 * 60,
    playlistId: 'pl-1',
    enabled: true,
    ...p,
  };
}

export const MEDIA_READY = {
  id: 'm1',
  name: 'A.mp4',
  type: 'VIDEO' as const,
  durationSec: 30,
  status: 'READY' as const,
  expiryEndAt: null,
};

export function playlist(id: string, items: PlaylistRef['items']): PlaylistRef {
  return { id, unitId: 'u-hcm', name: `PL ${id}`, items };
}

export function ctx(over: Partial<ResolveContext> = {}): ResolveContext {
  return {
    tz: TZ,
    unitId: 'u-hcm',
    device: { id: 'd1', unitId: 'u-hcm', name: 'Box 1' },
    schedules: [rule({ id: 's1', title: 'Giờ hành chính', startMin: 8 * 60, endMin: 17 * 60 })],
    playlists: [playlist('pl-1', [{ mediaId: 'm1', media: MEDIA_READY }])],
    clockTrusted: true,
    ...over,
  };
}

/** 2026-12-14 là Thứ Hai. */
export const MON = (h: number, m = 0): number => epochAtLocal('2026-12-14', h, m, TZ);
export const TUE = (h: number, m = 0): number => epochAtLocal('2026-12-15', h, m, TZ);
