import { describe, expect, it } from 'vitest';
import { resolveContent } from './index';
import type { ScheduleRule } from './index';
import { MEDIA_READY, MON, TUE, ctx, playlist, rule } from './engine.fixtures';

describe('resolveContent — NT-02 theo mọi mốc biên', () => {
  // Seed NT-02: lịch đơn vị 08:00–17:00 (pl-1); lịch riêng Box Sảnh (dev-hcm-1) 09:00–09:15 (pl-2) cùng priority;
  // lịch T2 22:00–02:00 (pl-2) priority HIGH hơn → thắng khi chồng.
  const schedules: ScheduleRule[] = [
    rule({ id: 'sch-1', title: 'Giờ làm việc Toàn Trung', scope: 'unit', priority: 'MEDIUM', days: [], startMin: 480, endMin: 1020, playlistId: 'pl-1' }),
    rule({ id: 'sch-2', title: 'Giới thiệu LED Indoor 15 phút', scope: 'device', deviceId: 'dev-hcm-1', priority: 'MEDIUM', days: [], startMin: 540, endMin: 555, playlistId: 'pl-2' }),
    rule({ id: 'sch-3', title: 'Đêm thứ Hai', scope: 'unit', priority: 'HIGH', days: [1], startMin: 1320, endMin: 120, playlistId: 'pl-2' }),
  ];
  const playlists = [
    playlist('pl-1', [{ mediaId: 'm1', media: MEDIA_READY }]),
    playlist('pl-2', [{ mediaId: 'm2', media: { ...MEDIA_READY, id: 'm2', name: 'B.png', type: 'IMAGE' } }]),
  ];
  const base = ctx({ schedules, playlists, defaultContent: { playlistId: 'pl-1', text: null } });

  it('08:00 Box thường → lịch đơn vị', () => {
    const r = resolveContent(base, MON(8, 0));
    expect(r.kind).toBe('PLAYLIST');
    expect(r.scheduleId).toBe('sch-1');
    expect(r.mediaIds).toEqual(['m1']);
    expect(r.reason.source).toBe('SCHEDULE');
    expect(r.reason.key).toBe('schedules.reason.schedule');
    expect(r.reason.params).toMatchObject({ title: 'Giờ làm việc Toàn Trung' });
  });

  it('08:59 chưa tới lịch riêng → vẫn lịch đơn vị', () => {
    const r = resolveContent(base, MON(8, 59));
    expect(r.scheduleId).toBe('sch-1');
  });

  it('09:00 Box Sảnh → lịch riêng thắng (hòa priority, riêng thiết bị thắng)', () => {
    const lobby = { ...base, device: { id: 'dev-hcm-1', unitId: 'u-hcm', name: 'Sảnh' } };
    const r = resolveContent(lobby, MON(9, 0));
    expect(r.scheduleId).toBe('sch-2');
    expect(r.mediaIds).toEqual(['m2']);
  });

  it('09:00 Box khác → vẫn lịch đơn vị', () => {
    const other = { ...base, device: { id: 'dev-hcm-2', unitId: 'u-hcm', name: 'Box 2' } };
    const r = resolveContent(other, MON(9, 0));
    expect(r.scheduleId).toBe('sch-1');
  });

  it('09:14:59 còn lịch riêng; 09:15:00 về lịch đơn vị', () => {
    const lobby = { ...base, device: { id: 'dev-hcm-1', unitId: 'u-hcm', name: 'Sảnh' } };
    expect(resolveContent(lobby, MON(9, 14) + 59_000).scheduleId).toBe('sch-2');
    expect(resolveContent(lobby, MON(9, 15)).scheduleId).toBe('sch-1');
  });

  it('17:00 hết lịch đơn vị → xuống nội dung mặc định', () => {
    const r = resolveContent(base, MON(17, 0));
    expect(r.reason.source).toBe('DEFAULT');
    expect(r.playlistId).toBe('pl-1');
    expect(r.scheduleId).toBeUndefined();
  });

  it('22:00 T2 → lịch đêm (HIGH) thắng lịch đơn vị (đã hết) và hiệu lực sang T3 01:59', () => {
    const r = resolveContent(base, MON(22, 0));
    expect(r.scheduleId).toBe('sch-3');
    expect(resolveContent(base, TUE(1, 59)).scheduleId).toBe('sch-3');
  });

  it('02:00 T3 → hết lịch đêm → mặc định', () => {
    const r = resolveContent(base, TUE(2, 0));
    expect(r.reason.source).toBe('DEFAULT');
  });

  it('01:59 T3 vẫn thuộc lịch T2 22–02; 02:00 hết', () => {
    expect(resolveContent(base, TUE(1, 59)).scheduleId).toBe('sch-3');
    expect(resolveContent(base, TUE(2, 0)).scheduleId).toBeUndefined();
  });

  it('khác priority: priority lớn thắng kể cả khi là lịch đơn vị', () => {
    const s = [
      rule({ id: 'hi', scope: 'unit', priority: 'HIGH', startMin: 480, endMin: 1020, playlistId: 'pl-2' }),
      rule({ id: 'lo', scope: 'device', deviceId: 'd1', priority: 'LOW', startMin: 480, endMin: 1020, playlistId: 'pl-1' }),
    ];
    const r = resolveContent(ctx({ schedules: s, playlists }), MON(9));
    expect(r.scheduleId).toBe('hi');
    expect(r.reason.params).toMatchObject({ priority: 'Cao' });
  });

  it('lịch của đơn vị khác không áp cho thiết bị này', () => {
    const s = [rule({ id: 'other', unitId: 'u-hn', startMin: 480, endMin: 1020 })];
    const r = resolveContent(ctx({ schedules: s, defaultContent: { text: 'Xin chào' } }), MON(9));
    expect(r.reason.source).toBe('DEFAULT');
    expect(r.text).toBe('Xin chào');
  });

  it('lịch đơn vị chỉ áp thiết bị trực thuộc đúng đơn vị', () => {
    const r = resolveContent(
      ctx({
        device: { id: 'd9', unitId: 'u-hcm-q1', name: 'Box Q1' },
        defaultContent: null,
      }),
      MON(9),
    );
    expect(r.reason.source).toBe('PENDING_INTEGRATION');
    expect(r.text).toBe('Chờ tích hợp nội dung');
    expect(r.mediaIds).toEqual([]);
  });

  it('media hết hạn/chưa READY bị bỏ qua; nếu playlist rỗng còn lại → xuống mặc định', () => {
    const p2 = [
      playlist('pl-1', [
        { mediaId: 'ok', media: { ...MEDIA_READY, id: 'ok' } },
        { mediaId: 'exp', media: { ...MEDIA_READY, id: 'exp', expiryEndAt: '2026-12-01T00:00:00Z' } },
        { mediaId: 'proc', media: { ...MEDIA_READY, id: 'proc', status: 'PROCESSING' } },
      ]),
    ];
    const r = resolveContent(ctx({ playlists: p2 }), MON(9));
    expect(r.mediaIds).toEqual(['ok']);
    expect(r.skippedMediaIds).toEqual(['exp', 'proc']);

    const pEmpty = [playlist('pl-1', [{ mediaId: 'exp', media: { ...MEDIA_READY, id: 'exp', expiryEndAt: '2026-12-01T00:00:00Z' } }])];
    const r2 = resolveContent(ctx({ playlists: pEmpty, defaultContent: { text: 'Mặc định' } }), MON(9));
    expect(r2.reason.source).toBe('DEFAULT');
    expect(r2.text).toBe('Mặc định');
    expect(r2.skippedMediaIds).toEqual(['exp']);
  });

  it('thứ tự ưu tiên: mẫu kiểm tra > thông báo > lịch', () => {
    const withAnn = ctx({
      announcements: [
        { id: 'ann-1', unitId: 'u-hcm', title: 'Khẩn cấp', startAt: new Date(MON(0)).toISOString(), endAt: new Date(TUE(0)).toISOString(), active: true },
      ],
    });
    const a = resolveContent(withAnn, MON(9));
    expect(a.reason.source).toBe('ANNOUNCEMENT');
    expect(a.text).toBe('Khẩn cấp');

    const withPattern = { ...withAnn, testPatterns: [{ id: 'tp', unitId: 'u-hcm', active: true }] };
    expect(resolveContent(withPattern, MON(9)).reason.source).toBe('TEST_PATTERN');

    // Thông báo hết hạn → quay về lịch
    const expired = ctx({
      announcements: [
        { id: 'ann-2', unitId: 'u-hcm', title: 'Cũ', startAt: new Date(MON(0)).toISOString(), endAt: new Date(MON(8)).toISOString(), active: true },
      ],
    });
    expect(resolveContent(expired, MON(9)).reason.source).toBe('SCHEDULE');
  });

  it('đồng hồ không tin cậy → nội dung chờ tích hợp', () => {
    const r = resolveContent(ctx({ clockTrusted: false }), MON(9));
    expect(r.reason.source).toBe('PENDING_INTEGRATION');
    expect(r.reason.key).toBe('schedules.reason.clockUntrusted');
    expect(r.kind).toBe('TEXT');
  });

  it('thiết bị thu hồi liên lạc → không phát nội dung', () => {
    const r = resolveContent(ctx({ device: { id: 'd1', unitId: 'u-hcm', name: 'Box 1', revoked: true } }), MON(9));
    expect(r.kind).toBe('NONE');
    expect(r.reason.key).toBe('schedules.reason.deviceInactive');
  });

  it('reason có cấu trúc (key + params) cho mọi nhánh', () => {
    const r = resolveContent(ctx({ defaultContent: { playlistId: 'pl-1', text: null }, schedules: [] }), MON(9));
    expect(r.reason).toMatchObject({ source: 'DEFAULT', key: 'schedules.reason.defaultPlaylist' });
    expect(typeof r.reason.detail).toBe('string');
  });
});

describe('mốc biên NT-02 bằng epochAtLocal — không phụ thuộc múi giờ máy', () => {
  it('cùng một mốc UTC luôn cho cùng kết quả', () => {
    const at = Date.UTC(2026, 11, 14, 2, 0); // 09:00 VN thứ Hai
    const schedules = [
      rule({ id: 'u', scope: 'unit', days: [], startMin: 480, endMin: 1020, playlistId: 'pl-1' }),
      rule({ id: 'l', scope: 'device', deviceId: 'dev-hcm-1', days: [], startMin: 540, endMin: 555, playlistId: 'pl-2' }),
    ];
    const playlists = [playlist('pl-1', [{ mediaId: 'm1', media: MEDIA_READY }]), playlist('pl-2', [{ mediaId: 'm2', media: MEDIA_READY }])];
    const lobby = ctx({ schedules, playlists, device: { id: 'dev-hcm-1', unitId: 'u-hcm', name: 'Sảnh' } });
    expect(resolveContent(lobby, at).scheduleId).toBe('l');
    expect(resolveContent(lobby, at + 15 * 60_000).scheduleId).toBe('u');
  });
});
