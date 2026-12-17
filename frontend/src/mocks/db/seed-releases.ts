/**
 * Fixture GĐ3 — bản phát hành đã giao + trạng thái nháp của từng đơn vị.
 * Ảnh chụp được dựng bằng chính hàm thuần `buildSnapshot` (cùng nguồn với server khi phát hành).
 * Vài đơn vị cố ý có nháp khác bản đang phát (thêm media / thêm lịch sau phát hành) để minh họa C2.
 */
import type {
  Device,
  MediaFile,
  Playlist,
  ReleaseDelivery,
  ReleaseDraftState,
  ReleaseRecord,
  ReleaseSnapshot,
  Schedule,
  Unit,
  UnitDefaultContent,
} from '@/shared/types/domain';
import { buildSnapshot, snapshotHash } from '@/shared/lib/release-snapshot';

const now = Date.now();
const iso = (offsetMs: number): string => new Date(now + offsetMs).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const HCM_ADMIN = { id: 'usr-hcm-admin', name: 'Quản lý Toàn Trung (demo)' };
const HN_ADMIN = { id: 'usr-hn-admin', name: 'Quản lý dự án Hà Nội (demo)' };
const SUPER = { id: 'usr-super', name: 'Quản trị Toàn Trung (demo)' };

interface ReleasePlan {
  unitId: string;
  id: string;
  publishedAt: string;
  publisher: { id: string; name: string };
  approverName: string | null;
  /** Loại trừ lịch khỏi ảnh chụp (lịch được thêm SAU khi phát hành). */
  excludeScheduleIds?: string[];
  /** Giới hạn mục playlist trong ảnh chụp (media được thêm SAU khi phát hành). */
  playlistItemLimit?: Record<string, string[]>;
}

const PLANS: ReleasePlan[] = [
  {
    unitId: 'u-hcm', id: 'rel-7', publishedAt: iso(-6 * HOUR - 4 * MIN), publisher: HCM_ADMIN, approverName: SUPER.name,
    // med-2 được thêm vào pl-1 sau khi phát hành → nháp hiện tại khác bản đang phát (minh họa C2)
    playlistItemLimit: { 'pl-1': ['med-1'] },
  },
  { unitId: 'u-hcm-q1', id: 'rel-q1', publishedAt: iso(-2 * DAY), publisher: HCM_ADMIN, approverName: null, excludeScheduleIds: ['sch-6'] },
  { unitId: 'u-hcm-q7', id: 'rel-6', publishedAt: iso(-26 * HOUR - 20 * MIN), publisher: HCM_ADMIN, approverName: null },
  { unitId: 'u-hn', id: 'rel-hn', publishedAt: iso(-2 * DAY - 10 * MIN), publisher: HN_ADMIN, approverName: null },
  { unitId: 'u-hn-hk', id: 'rel-hk', publishedAt: iso(-4 * DAY), publisher: HN_ADMIN, approverName: null },
  { unitId: 'u-dn-sb', id: 'rel-dn', publishedAt: iso(-7 * HOUR), publisher: SUPER, approverName: null },
];

function authorOf(unitId: string): { id: string; name: string } {
  if (unitId === 'u-hcm' || unitId === 'u-hcm-q1' || unitId === 'u-hcm-q7') return HCM_ADMIN;
  if (unitId === 'u-hn' || unitId === 'u-hn-hk') return HN_ADMIN;
  return SUPER;
}

export interface ReleaseSeedArgs {
  units: Unit[];
  schedules: Schedule[];
  playlists: Playlist[];
  media: MediaFile[];
  contentDefaults: Map<string, UnitDefaultContent>;
  devices: Device[];
}

export interface ReleaseSeed {
  releases: ReleaseRecord[];
  draftStates: Map<string, ReleaseDraftState>;
}

export function buildReleaseSeed(args: ReleaseSeedArgs): ReleaseSeed {
  const { units, schedules, playlists, media, contentDefaults, devices } = args;
  const releases: ReleaseRecord[] = [];
  const draftStates = new Map<string, ReleaseDraftState>();
  const lastByUnit = new Map<string, ReleaseRecord>();

  for (const plan of PLANS) {
    const unit = units.find((u) => u.id === plan.unitId);
    if (!unit) continue;
    const def = contentDefaults.get(plan.unitId);
    const scopedPlaylists = plan.playlistItemLimit
      ? playlists.map((p) =>
          plan.playlistItemLimit && plan.playlistItemLimit[p.id]
            ? { ...p, items: p.items.filter((it) => plan.playlistItemLimit?.[p.id]?.includes(it.mediaId)) }
            : p,
        )
      : playlists;
    const scopedSchedules = plan.excludeScheduleIds
      ? schedules.filter((s) => !(s.unitId === plan.unitId && plan.excludeScheduleIds?.includes(s.id)))
      : schedules;

    const unitsDevices = devices.filter((d) => d.unitId === plan.unitId && !d.isRevoked);
    const targetIds = unitsDevices.filter((d) => (d.releaseDeliveredVersion ?? 0) > 0).map((d) => d.id);

    const snapshot: ReleaseSnapshot = buildSnapshot({
      unitId: plan.unitId,
      timezone: unit.timezone,
      schedules: scopedSchedules,
      playlists: scopedPlaylists,
      media,
      defaultContent: { playlistId: def?.playlistId ?? null, text: def?.text ?? null },
      devices: unitsDevices,
      targetDeviceIds: targetIds,
    });

    const deliveries: ReleaseDelivery[] = unitsDevices
      .filter((d) => targetIds.includes(d.id))
      .map((d) => ({
        deviceId: d.id,
        deviceName: d.name,
        version: d.releaseDeliveredVersion ?? 0,
        deliveredAt: plan.publishedAt,
      }));

    const release: ReleaseRecord = {
      id: plan.id,
      unitId: plan.unitId,
      publishedAt: plan.publishedAt,
      publishedById: plan.publisher.id,
      publishedByName: plan.publisher.name,
      approvedByName: plan.approverName,
      hash: snapshotHash(snapshot),
      snapshot,
      deliveries,
    };
    releases.push(release);
    lastByUnit.set(plan.unitId, release);
  }

  releases.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  for (const unit of units) {
    const author = authorOf(unit.id);
    const last = lastByUnit.get(unit.id);
    draftStates.set(unit.id, {
      unitId: unit.id,
      status: 'DRAFT',
      authorId: author.id,
      authorName: author.name,
      updatedAt: last ? last.publishedAt : iso(-3 * DAY),
      submittedAt: null,
      submittedHash: null,
      submittedDeviceIds: [],
      approvedAt: null,
      approvedById: null,
      approvedByName: null,
      approvedHash: null,
      approvedDeviceIds: [],
      rejectedAt: null,
      rejectedByName: null,
      rejectReason: null,
      lastReleaseId: last?.id ?? null,
      lastPublishedAt: last?.publishedAt ?? null,
    });
  }

  return { releases, draftStates };
}
