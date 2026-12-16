import { describe, expect, it } from 'vitest';
import {
  availableForPlaylist,
  editorDirty,
  itemDurationSec,
  moveItem,
  reindexItems,
  summarizePlaylist,
  validateEditorItems,
  type EditorItem,
} from './logic';
import type { MediaDto } from '@/features/media/types';
import type { PlaylistDto } from './types';

const mkMedia = (id: string, unitId: string, type: MediaDto['type'], durationSec: number, status: MediaDto['status'] = 'READY', expiryEndAt: string | null = null): MediaDto => ({
  id, unitId, name: `${id}.${type === 'IMAGE' ? 'jpg' : 'mp4'}`, type, mimeType: 'x', sizeBytes: 100, durationSec, width: 1920, height: 1080,
  folder: null, tags: [], status, checksumSha256: 'x', uploadedBy: 'x', uploadedAt: '2026-01-01T00:00:00Z', thumbSeed: 1, outputs: [],
  expiry: expiryEndAt ? { startAt: null, endAt: expiryEndAt } : null,
});

const MEDIA: MediaDto[] = [
  mkMedia('img1', 'u1', 'IMAGE', 10),
  mkMedia('vid1', 'u1', 'VIDEO', 45),
  mkMedia('img2', 'u1', 'IMAGE', 10, 'READY', '2026-12-17T00:00:00Z'), // sắp hết hạn so với NOW
  mkMedia('exp', 'u1', 'IMAGE', 10, 'READY', '2026-12-01T00:00:00Z'), // đã hết hạn
  mkMedia('proc', 'u1', 'VIDEO', 30, 'PROCESSING'),
  mkMedia('other', 'u2', 'IMAGE', 10),
];
const NOW = Date.parse('2026-12-16T00:00:00Z');
const map = new Map(MEDIA.map((m) => [m.id, m]));

describe('logic playlist', () => {
  it('thời lượng: ảnh lấy imageDurationSec (mặc định 10), video lấy durationSec', () => {
    expect(itemDurationSec({ imageDurationSec: 15 }, map.get('img1'))).toBe(15);
    expect(itemDurationSec({ imageDurationSec: null }, map.get('img1'))).toBe(10);
    expect(itemDurationSec({ imageDurationSec: 99 }, map.get('vid1'))).toBe(45);
    expect(itemDurationSec({ imageDurationSec: 5 }, undefined)).toBe(0);
  });

  it('tổng thời lượng + cảnh báo hết hạn/sắp hết hạn/chưa sẵn sàng', () => {
    const s = summarizePlaylist(
      [
        { mediaId: 'img1', imageDurationSec: 12 },
        { mediaId: 'vid1', imageDurationSec: null },
        { mediaId: 'img2', imageDurationSec: 10 },
        { mediaId: 'exp', imageDurationSec: 10 },
        { mediaId: 'proc', imageDurationSec: null },
      ],
      map,
      NOW,
    );
    expect(s.itemCount).toBe(5);
    expect(s.totalSeconds).toBe(12 + 45 + 10 + 10 + 30);
    expect(s.expiryExpired).toBe(1);
    expect(s.expirySoon).toBe(1);
    expect(s.notReady).toBe(1);
  });

  it('moveItem: đổi thứ tự + đánh lại vị trí duy nhất 0..n-1', () => {
    const items: EditorItem[] = [
      { key: 'a', mediaId: 'a', imageDurationSec: null, position: 0 },
      { key: 'b', mediaId: 'b', imageDurationSec: null, position: 1 },
      { key: 'c', mediaId: 'c', imageDurationSec: null, position: 2 },
    ];
    const moved = moveItem(items, 0, 2);
    expect(moved.map((it) => it.mediaId)).toEqual(['b', 'c', 'a']);
    expect(moved.map((it) => it.position)).toEqual([0, 1, 2]);
    // Chỉ số ngoài phạm vi → giữ nguyên thứ tự, vẫn chuẩn hóa vị trí
    const noop = moveItem(items, 5, 0);
    expect(noop.map((it) => it.mediaId)).toEqual(['a', 'b', 'c']);
    expect(new Set(reindexItems(items).map((it) => it.position)).size).toBe(3);
  });

  it('availableForPlaylist: chỉ READY + cùng đơn vị + chưa có trong playlist + lọc theo tên', () => {
    const existing = new Set(['img1']);
    const avail = availableForPlaylist(MEDIA, 'u1', existing, '');
    // bỏ img1 (đã có), proc (chưa READY), other (khác đơn vị); 'exp' vẫn READY nên còn trong kho
    expect(avail.map((m) => m.id)).toEqual(['exp', 'img2', 'vid1']);
    // lọc tìm kiếm
    const q = availableForPlaylist(MEDIA, 'u1', existing, 'vid');
    expect(q.map((m) => m.id)).toEqual(['vid1']);
  });

  it('validateEditorItems: ảnh phải có thời lượng > 0; video bỏ qua', () => {
    const items: EditorItem[] = [
      { key: 'img1', mediaId: 'img1', imageDurationSec: 0 },
      { key: 'vid1', mediaId: 'vid1', imageDurationSec: null },
      { key: 'img2', mediaId: 'img2', imageDurationSec: 8 },
    ];
    const errors = validateEditorItems(items, map);
    expect(Object.keys(errors)).toEqual(['0']);
  });

  it('editorDirty: phát hiện đổi tên/mô tả/thứ tự/thời lượng', () => {
    const original: PlaylistDto = {
      id: 'pl-1', unitId: 'u1', name: 'Chuẩn', description: null,
      items: [
        { id: 'i1', mediaId: 'img1', position: 0, imageDurationSec: 10 },
        { id: 'i2', mediaId: 'vid1', position: 1, imageDurationSec: null },
      ],
      createdAt: '', updatedAt: '',
    };
    const base: EditorItem[] = [
      { key: 'img1', mediaId: 'img1', imageDurationSec: 10 },
      { key: 'vid1', mediaId: 'vid1', imageDurationSec: null },
    ];
    expect(editorDirty('Chuẩn', '', base, original)).toBe(false);
    expect(editorDirty('Chuẩn 2', '', base, original)).toBe(true);
    expect(editorDirty('Chuẩn', 'mô tả', base, original)).toBe(true);
    expect(editorDirty('Chuẩn', '', [{ key: 'vid1', mediaId: 'vid1', imageDurationSec: null }, { key: 'img1', mediaId: 'img1', imageDurationSec: 10 }], original)).toBe(true);
    expect(editorDirty('Chuẩn', '', [{ ...base[0]!, imageDurationSec: 12 }, base[1]!], original)).toBe(true);
  });
});
