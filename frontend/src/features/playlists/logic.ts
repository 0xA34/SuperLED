/** Logic thuần cho Playlist: chuẩn hóa thứ tự, tổng thời lượng, cảnh báo hạn/trạng thái (BE-09). */
import type { MediaDto } from '@/features/media/types';
import type { PlaylistDto, PlaylistItemInput } from './types';

export interface EditorItem extends PlaylistItemInput {
  /** Khóa cục bộ cho dnd-kit (mediaId là duy nhất trong playlist). */
  key: string;
  mediaId: string;
  /** Vị trí hiện tại trong danh sách biên tập (0..n-1). */
  position?: number;
}

export interface PlaylistTotals {
  itemCount: number;
  /** Tổng giây một vòng lặp. */
  totalSeconds: number;
  expirySoon: number;
  expiryExpired: number;
  notReady: number;
}

export function itemDurationSec(item: Pick<PlaylistItemInput, 'imageDurationSec'>, media: Pick<MediaDto, 'type' | 'durationSec'> | undefined): number {
  if (!media) return 0;
  if (media.type === 'IMAGE') return item.imageDurationSec ?? 10;
  return media.durationSec;
}

/** Tổng thời lượng + đếm cảnh báo hạn/trạng thái của một playlist dựa trên media hiện tại. */
export function summarizePlaylist(
  items: readonly Pick<PlaylistItemInput, 'mediaId' | 'imageDurationSec'>[],
  mediaById: ReadonlyMap<string, MediaDto>,
  nowMs: number,
): PlaylistTotals {
  let totalSeconds = 0;
  let expirySoon = 0;
  let expiryExpired = 0;
  let notReady = 0;
  for (const it of items) {
    const m = mediaById.get(it.mediaId);
    if (!m) continue;
    totalSeconds += itemDurationSec(it, m);
    if (m.status !== 'READY') notReady += 1;
    const end = m.expiry?.endAt ? Date.parse(m.expiry.endAt) : null;
    if (end !== null) {
      if (end <= nowMs) expiryExpired += 1;
      else if (end - nowMs <= 3 * 86_400_000) expirySoon += 1; // ≤ 3 ngày = sắp hết hạn
    }
  }
  return { itemCount: items.length, totalSeconds, expirySoon, expiryExpired, notReady };
}

/** Chuẩn hóa thứ tự = vị trí mảng (duy nhất, 0..n-1). */
export function reindexItems(items: readonly EditorItem[]): EditorItem[] {
  return items.map((it, i) => ({ ...it, position: i }));
}

/** Di chuyển một mục (kéo thả hoặc nút lên/xuống) — trả mảng mới đã chuẩn hóa thứ tự. */
export function moveItem(items: readonly EditorItem[], fromIndex: number, toIndex: number): EditorItem[] {
  if (fromIndex === toIndex) return reindexItems([...items]);
  if (fromIndex < 0 || fromIndex >= items.length) return reindexItems([...items]);
  const clampedTo = Math.max(0, Math.min(items.length - 1, toIndex));
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return reindexItems([...items]);
  next.splice(clampedTo, 0, moved);
  return reindexItems(next);
}

/** Media có thể thêm vào playlist: READY + cùng đơn vị + chưa có trong playlist. */
export function availableForPlaylist(
  media: readonly MediaDto[],
  unitId: string,
  existingIds: ReadonlySet<string>,
  search: string,
): MediaDto[] {
  const q = search.trim().toLowerCase();
  return media
    .filter((m) => m.unitId === unitId && m.status === 'READY' && !existingIds.has(m.id))
    .filter((m) => (q ? m.name.toLowerCase().includes(q) : true))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Đổi PlaylistDto → danh sách mục của trình biên tập. */
export function toEditorItems(playlist: PlaylistDto): EditorItem[] {
  return [...playlist.items]
    .sort((a, b) => a.position - b.position)
    .map((it, i) => ({ key: it.mediaId, mediaId: it.mediaId, imageDurationSec: it.imageDurationSec, position: i }));
}

/** Kiểm tra dữ liệu form mục: thời lượng ảnh phải > 0 (ảnh); video luôn null. Trả mảng lỗi theo index. */
export function validateEditorItems(items: readonly EditorItem[], mediaById: ReadonlyMap<string, MediaDto>): Record<number, string> {
  const errors: Record<number, string> = {};
  items.forEach((it, i) => {
    const m = mediaById.get(it.mediaId);
    if (m?.type !== 'IMAGE') return;
    const v = it.imageDurationSec;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) errors[i] = 'invalid';
  });
  return errors;
}

/** Đánh dấu khác/như cũ để bật nút Lưu. */
export function editorDirty(
  name: string,
  description: string,
  items: readonly EditorItem[],
  original: PlaylistDto,
): boolean {
  if (name.trim() !== original.name) return true;
  if ((description.trim() || null) !== original.description) return true;
  const orig = [...original.items].sort((a, b) => a.position - b.position);
  if (orig.length !== items.length) return true;
  for (let i = 0; i < orig.length; i += 1) {
    const a = orig[i];
    const b = items[i];
    if (!a || !b) return true;
    if (a.mediaId !== b.mediaId) return true;
    if ((a.imageDurationSec ?? null) !== (b.imageDurationSec ?? null)) return true;
  }
  return false;
}
