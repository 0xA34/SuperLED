/**
 * Ảnh chụp bản phát hành + mã băm + so sánh nháp ↔ bản đang phát (VH-06).
 * HÀM THUẦN — dùng chung cho mock server (tạo ảnh chụp, so mã băm khi phát hành)
 * và Web (diffRelease trước khi gửi duyệt / phát hành).
 */
import type {
  MediaFile,
  Playlist,
  ReleasePlaylistSnapshot,
  ReleaseSnapshot,
  Schedule,
} from '@/shared/types/domain';
import { toScheduleRule } from './schedule-adapt';

export interface SnapshotSources {
  unitId: string;
  timezone: string;
  schedules: Schedule[];
  playlists: Playlist[];
  media: MediaFile[];
  defaultContent: { playlistId: string | null; text: string | null };
  devices: { id: string; unitId: string; name: string; isRevoked: boolean }[];
  /** Phạm vi thiết bị đích đã chốt (lúc duyệt / lúc phát hành). null = toàn bộ Box chưa thu hồi của đơn vị. */
  targetDeviceIds?: string[] | null;
}

/** Danh mục file của bản phát hành: bản THỰC PHÁT (bản xuất READY đầu tiên, không có thì bản gốc). */
function fileEntry(m: MediaFile): ReleaseSnapshot['files'][number] {
  const out = m.outputs.find((o) => o.status === 'READY') ?? m.outputs[0];
  return {
    mediaId: m.id,
    name: m.name,
    type: m.type,
    sizeBytes: out?.sizeBytes ?? m.sizeBytes,
    sha256: out?.checksumSha256 ?? m.checksumSha256,
    expiryEndAt: m.expiry?.endAt ?? null,
    expiryStartAt: m.expiry?.startAt ?? null,
  };
}

/** Dựng ảnh chụp bất biến từ trạng thái nháp hiện tại của đơn vị. */
export function buildSnapshot(src: SnapshotSources): ReleaseSnapshot {
  const unitSchedules = src.schedules.filter((s) => s.unitId === src.unitId);
  const referenced = new Set<string>();
  for (const s of unitSchedules) referenced.add(s.playlistId);
  if (src.defaultContent.playlistId) referenced.add(src.defaultContent.playlistId);

  const mediaById = new Map(src.media.map((m) => [m.id, m]));
  const fileMap = new Map<string, ReleaseSnapshot['files'][number]>();
  const playlists: ReleasePlaylistSnapshot[] = [];

  for (const p of src.playlists) {
    if (p.unitId !== src.unitId || !referenced.has(p.id)) continue;
    const items = [...p.items]
      .sort((a, b) => a.position - b.position)
      .map((it) => {
        const m = mediaById.get(it.mediaId);
        if (m && !fileMap.has(m.id)) fileMap.set(m.id, fileEntry(m));
        return {
          mediaId: it.mediaId,
          name: m?.name ?? it.mediaId,
          type: m?.type ?? ('VIDEO' as const),
          position: it.position,
          imageDurationSec: it.imageDurationSec,
          durationSec: m?.durationSec ?? 0,
        };
      });
    playlists.push({ id: p.id, name: p.name, items });
  }

  const targets = src.devices
    .filter((d) => d.unitId === src.unitId && !d.isRevoked)
    .filter((d) => !src.targetDeviceIds || src.targetDeviceIds.includes(d.id))
    .map((d) => ({ id: d.id, name: d.name }))
    .sort((a, b) => a.id.localeCompare(b.id));

  return {
    unitId: src.unitId,
    timezone: src.timezone,
    defaultContent: { playlistId: src.defaultContent.playlistId, text: src.defaultContent.text },
    schedules: unitSchedules
      .map(toScheduleRule)
      .sort((a, b) => a.id.localeCompare(b.id)),
    playlists: playlists.sort((a, b) => a.id.localeCompare(b.id)),
    files: [...fileMap.values()].sort((a, b) => a.mediaId.localeCompare(b.mediaId)),
    targetDevices: targets,
  };
}

/** Băm 64-bit (2 × FNV-1a) → chuỗi 24 hex — đủ ổn định cho mock; backend thật dùng SHA-256. */
export function stableHash(value: unknown): string {
  const text = JSON.stringify(canonical(value));
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Ổn định khóa đối tượng để băm không phụ thuộc thứ tự chèn. */
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(o).sort()) out[k] = canonical(o[k]);
    return out;
  }
  return v;
}

/** Mã băm của ảnh chụp — server so lại lúc phát hành (lệch → 409). */
export function snapshotHash(snapshot: ReleaseSnapshot): string {
  return stableHash(snapshot);
}
