import { describe, expect, it } from 'vitest';
import { EMPTY_MEDIA_FILTER, collectFacets, expiryBadgeOf, filterMedia, durationLabel, summarizeStorageByUnit } from './logic';
import type { MediaDto } from './types';

const m = (over: Partial<MediaDto> & { id: string }): MediaDto => ({
  unitId: 'u1',
  name: `${over.id}.mp4`,
  type: 'VIDEO',
  mimeType: 'video/mp4',
  sizeBytes: 1_000_000,
  durationSec: 45,
  width: 1920,
  height: 1080,
  folder: null,
  tags: [],
  status: 'READY',
  failureReason: null,
  checksumSha256: 'abc',
  uploadedBy: 'A',
  uploadedAt: '2026-12-01T00:00:00.000Z',
  thumbSeed: 1,
  outputs: [],
  expiry: null,
  ...over,
});

const LIST: MediaDto[] = [
  m({ id: 'a', name: 'Khuyến mãi Tết.mp4', folder: 'Quảng cáo', tags: ['tet', 'uu-dai'], unitId: 'u1' }),
  m({ id: 'b', name: 'Logo.png', type: 'IMAGE', mimeType: 'image/png', folder: 'Thương hiệu', tags: ['logo'], unitId: 'u2' }),
  m({ id: 'c', name: 'Bản tin.mp4', status: 'PROCESSING', folder: 'Quảng cáo', unitId: 'u1' }),
  m({ id: 'd', name: 'Video lỗi.mp4', status: 'FAILED', unitId: 'u2' }),
];

describe('filterMedia', () => {
  it('không lọc → toàn bộ', () => {
    expect(filterMedia(LIST, EMPTY_MEDIA_FILTER)).toHaveLength(4);
  });
  it('lọc theo thư mục, thẻ, trạng thái, loại, đơn vị', () => {
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, folder: 'Quảng cáo' }).map((x) => x.id)).toEqual(['a', 'c']);
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, tag: 'logo' }).map((x) => x.id)).toEqual(['b']);
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, status: 'FAILED' }).map((x) => x.id)).toEqual(['d']);
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, type: 'IMAGE' }).map((x) => x.id)).toEqual(['b']);
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, unitId: 'u2' }).map((x) => x.id)).toEqual(['b', 'd']);
  });
  it('tìm kiếm theo tên/thẻ/thư mục không phân biệt hoa thường', () => {
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, search: 'tết' }).map((x) => x.id)).toEqual(['a']);
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, search: 'UU-DAI' }).map((x) => x.id)).toEqual(['a']);
    expect(filterMedia(LIST, { ...EMPTY_MEDIA_FILTER, search: 'khong-co' })).toEqual([]);
  });
});

describe('collectFacets', () => {
  it('chỉ gom thư mục/thẻ có thật, đã sắp xếp', () => {
    const f = collectFacets(LIST);
    expect(f.folders).toEqual(['Quảng cáo', 'Thương hiệu']);
    expect(f.tags).toEqual(['logo', 'tet', 'uu-dai']);
  });
});

describe('expiryBadgeOf (VH-04)', () => {
  const now = Date.parse('2026-12-16T03:00:00Z');
  it('không đặt hạn → null', () => {
    expect(expiryBadgeOf(m({ id: 'x', expiry: null }), now)).toBeNull();
  });
  it('sắp hết hạn trong 24 giờ', () => {
    expect(expiryBadgeOf(m({ id: 'x', expiry: { startAt: null, endAt: '2026-12-16T12:00:00Z' } }), now)).toBe('SOON');
  });
  it('đã hết hạn', () => {
    expect(expiryBadgeOf(m({ id: 'x', expiry: { startAt: null, endAt: '2026-12-15T00:00:00Z' } }), now)).toBe('EXPIRED');
  });
});

describe('durationLabel', () => {
  it('ảnh tĩnh hiển thị "Ảnh tĩnh", video dạng mm:ss', () => {
    expect(durationLabel(m({ id: 'i', type: 'IMAGE' }))).toBe('Ảnh tĩnh');
    expect(durationLabel(m({ id: 'v', type: 'VIDEO', durationSec: 125 }))).toBe('02:05');
  });
});

describe('summarizeStorageByUnit — thống kê dung lượng đầu trang media', () => {
  it('cộng đúng theo đơn vị, khớp tổng danh sách', () => {
    const units = [
      { id: 'u1', name: 'Đơn vị 1' },
      { id: 'u2', name: 'Đơn vị 2' },
      { id: 'u3', name: 'Đơn vị trống' },
    ];
    const res = summarizeStorageByUnit(LIST, units);
    expect(res.totalCount).toBe(4);
    expect(res.totalBytes).toBe(4_000_000);
    expect(res.byUnit.map((u) => u.unitId)).toEqual(['u1', 'u2']);
    const u1 = res.byUnit.find((u) => u.unitId === 'u1');
    expect(u1).toMatchObject({ count: 2, usedBytes: 2_000_000, readyCount: 1, readyBytes: 1_000_000 });
    const u2 = res.byUnit.find((u) => u.unitId === 'u2');
    expect(u2).toMatchObject({ count: 2, readyCount: 1 });
  });
});
