/**
 * "Nơi đang sử dụng" của media (cho Drawer chi tiết + cảnh báo xóa — mục 4 "Kho media").
 * GĐ3: suy ra từ dữ liệu THẬT trong CSDL giả (playlist + ảnh chụp bản phát hành), không còn seed tĩnh.
 */
import type { MediaUsagePlace, Playlist, ReleaseRecord, Unit } from '@/shared/types/domain';
import { formatDateTimeShort } from '@/shared/lib/datetime';

/** Nhãn hiển thị của một đợt phát hành theo múi giờ đơn vị. */
export function releaseLabel(rel: Pick<ReleaseRecord, 'publishedAt'>, tz: string): string {
  return `Đợt phát hành ${formatDateTimeShort(rel.publishedAt, tz)}`;
}

export function buildMediaUsage(
  playlists: readonly Playlist[],
  releases: readonly ReleaseRecord[],
  units: readonly Unit[],
): Map<string, MediaUsagePlace[]> {
  const map = new Map<string, MediaUsagePlace[]>();
  const add = (mediaId: string, place: MediaUsagePlace): void => {
    const list = map.get(mediaId) ?? [];
    list.push(place);
    map.set(mediaId, list);
  };

  for (const pl of playlists) {
    for (const it of pl.items) {
      add(it.mediaId, { kind: 'PLAYLIST', id: pl.id, name: pl.name, effective: true });
    }
  }

  // Bản phát hành "còn hiệu lực" = bản mới nhất của từng đơn vị.
  const latestByUnit = new Map<string, ReleaseRecord>();
  for (const rel of releases) {
    const cur = latestByUnit.get(rel.unitId);
    if (!cur || Date.parse(rel.publishedAt) > Date.parse(cur.publishedAt)) latestByUnit.set(rel.unitId, rel);
  }

  for (const rel of releases) {
    const tz = units.find((u) => u.id === rel.unitId)?.timezone ?? 'Asia/Ho_Chi_Minh';
    const effective = latestByUnit.get(rel.unitId)?.id === rel.id;
    for (const f of rel.snapshot.files) {
      add(f.mediaId, { kind: 'RELEASE', id: rel.id, name: releaseLabel(rel, tz), effective });
    }
  }
  return map;
}

/** Số bản phát hành đang tham chiếu tới một playlist (theo ảnh chụp bất biến). */
export function countPlaylistReleases(playlistId: string, releases: readonly ReleaseRecord[]): number {
  let n = 0;
  for (const rel of releases) {
    if (rel.snapshot.playlists.some((p) => p.id === playlistId)) n += 1;
  }
  return n;
}
