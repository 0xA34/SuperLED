/**
 * Bộ chuyển đổi dữ liệu Web/mock ↔ kiểu đầu vào của engine lịch (HÀM THUẦN).
 * Dùng chung cho trang Lịch phát, Dashboard (C5) và bộ mô phỏng Box.
 */
import type { PlaylistRef, ResolveContext, ScheduleRule } from '@/shared/schedule-engine';
import type { ReleaseSnapshot, Schedule } from '@/shared/types/domain';

export interface MediaLiteLike {
  id: string;
  name: string;
  type: 'VIDEO' | 'IMAGE';
  durationSec: number;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
  expiryStartAt?: string | null;
  expiryEndAt?: string | null;
}

export interface PlaylistItemLike {
  mediaId: string;
  media: MediaLiteLike | null;
}

export interface PlaylistLike {
  id: string;
  unitId: string;
  name: string;
  items: readonly PlaylistItemLike[];
}

/** Lịch miền (có mốc tạo/sửa) → luật lịch thuần của engine. */
export function toScheduleRule(s: Schedule): ScheduleRule {
  return {
    ...(s.campaign ? { campaign: s.campaign } : {}),
    id: s.id,
    unitId: s.unitId,
    scope: s.scope,
    deviceId: s.deviceId,
    title: s.title,
    priority: s.priority,
    days: [...s.days].sort((a, b) => a - b),
    startDate: s.startDate,
    endDate: s.endDate,
    startMin: s.startMin,
    endMin: s.endMin,
    playlistId: s.playlistId,
    enabled: s.enabled,
  };
}

/** Playlist kèm media (dạng Web) → tham chiếu playlist của engine. Bỏ mục có media đã bị xóa. */
export function toPlaylistRef(p: PlaylistLike): PlaylistRef {
  return {
    id: p.id,
    unitId: p.unitId,
    name: p.name,
    items: p.items.flatMap((it) =>
      it.media
        ? [
            {
              mediaId: it.mediaId,
              media: {
                id: it.media.id,
                name: it.media.name,
                type: it.media.type,
                durationSec: it.media.durationSec,
                status: it.media.status,
                expiryStartAt: it.media.expiryStartAt ?? null,
                expiryEndAt: it.media.expiryEndAt ?? null,
              },
            },
          ]
        : [],
    ),
  };
}

/** Playlist "thô" (chỉ có mediaId) — đầu vào của joinPlaylistsWithMedia. */
export interface RawPlaylist {
  id: string;
  unitId: string;
  name: string;
  items: readonly { mediaId: string }[];
}

/** Media có hạn hiệu lực dạng cửa sổ (MediaDto / MediaFile). */
export interface MediaWithExpiry {
  id: string;
  name: string;
  type: 'VIDEO' | 'IMAGE';
  durationSec: number;
  status: MediaLiteLike['status'];
  expiry?: { startAt: string | null; endAt: string | null } | null;
}

/** Ghép playlist (kèm mediaId) với kho media → đầu vào engine. Media đã bị xóa → null (bị bỏ khi phát). */
export function joinPlaylistsWithMedia(
  playlists: readonly RawPlaylist[],
  media: readonly MediaWithExpiry[],
): PlaylistLike[] {
  const byId = new Map(media.map((m) => [m.id, m]));
  return playlists.map((p) => ({
    id: p.id,
    unitId: p.unitId,
    name: p.name,
    items: p.items.map((it) => {
      const m = byId.get(it.mediaId);
      return {
        mediaId: it.mediaId,
        media: m
          ? {
              id: m.id,
              name: m.name,
              type: m.type,
              durationSec: m.durationSec,
              status: m.status,
              expiryStartAt: m.expiry?.startAt ?? null,
              expiryEndAt: m.expiry?.endAt ?? null,
            }
          : null,
      };
    }),
  }));
}

export interface DeviceContextArgs {
  tz: string;
  unitId: string;
  device: { id: string; unitId: string; name: string; revoked?: boolean };
  schedules: readonly ScheduleRule[];
  playlists: readonly PlaylistRef[];
  defaultContent?: { playlistId: string | null; text: string | null } | null;
  announcements?: ResolveContext['announcements'];
  testPatterns?: ResolveContext['testPatterns'];
  clockTrusted?: boolean;
}

/** Dựng ngữ cảnh chọn nội dung cho một thiết bị tại thời điểm xét (hàm thuần). */
export function buildResolveContext(a: DeviceContextArgs): ResolveContext {
  return {
    tz: a.tz,
    unitId: a.unitId,
    device: { id: a.device.id, unitId: a.device.unitId, name: a.device.name, revoked: a.device.revoked ?? false },
    schedules: [...a.schedules],
    playlists: [...a.playlists],
    defaultContent: a.defaultContent ?? null,
    announcements: a.announcements,
    testPatterns: a.testPatterns,
    clockTrusted: a.clockTrusted ?? true,
  };
}

/** Ảnh chụp bản phát hành → dữ liệu engine (Box chạy đúng bản đã giao này). */
export function snapshotToEngine(snapshot: ReleaseSnapshot): {
  tz: string;
  schedules: ScheduleRule[];
  playlists: PlaylistRef[];
  defaultContent: { playlistId: string | null; text: string | null };
} {
  const fileByMedia = new Map(snapshot.files.map((f) => [f.mediaId, f]));
  const playlists: PlaylistRef[] = snapshot.playlists.map((p) => ({
    id: p.id,
    unitId: snapshot.unitId,
    name: p.name,
    items: [...p.items]
      .sort((a, b) => a.position - b.position)
      .map((it) => {
        const f = fileByMedia.get(it.mediaId);
        return {
          mediaId: it.mediaId,
          media: {
            id: it.mediaId,
            name: it.name,
            type: it.type,
            durationSec: it.durationSec,
            status: 'READY' as const,
            expiryStartAt: f?.expiryStartAt ?? null,
            expiryEndAt: f?.expiryEndAt ?? null,
          },
        };
      }),
  }));
  return {
    tz: snapshot.timezone,
    schedules: snapshot.schedules.map((s) => ({ ...s, days: [...s.days] })),
    playlists,
    defaultContent: { ...snapshot.defaultContent },
  };
}
