import { describe, expect, it } from 'vitest';
import { computeDayTimeline } from './index';
import { rule } from './engine.fixtures';

describe('computeDayTimeline — chính xác theo biên, không lấy mẫu', () => {
  const unitRule = rule({ id: 'u1', scope: 'unit', days: [], startMin: 480, endMin: 1020 });
  const lobbyRule = rule({ id: 'l1', scope: 'device', deviceId: 'd-sanh', days: [], startMin: 540, endMin: 555 });

  it('NT-02 ngày thường: Box Sảnh có 3 đoạn — đơn vị, riêng (09:00–09:15), đơn vị', () => {
    const segs = computeDayTimeline({
      rules: [unitRule, lobbyRule],
      unitId: 'u-hcm',
      deviceId: 'd-sanh',
      dateKey: '2026-12-16',
    });
    expect(segs.map((s) => [s.fromMin, s.toMin, s.winnerId])).toEqual([
      [480, 540, 'u1'],
      [540, 555, 'l1'],
      [555, 1020, 'u1'],
    ]);
    expect(segs.every((s) => !s.conflict)).toBe(true);
  });

  it('Box khác chỉ có lịch đơn vị', () => {
    const segs = computeDayTimeline({
      rules: [unitRule, lobbyRule],
      unitId: 'u-hcm',
      deviceId: 'd-khac',
      dateKey: '2026-12-16',
    });
    expect(segs.map((s) => [s.fromMin, s.toMin, s.winnerId])).toEqual([[480, 1020, 'u1']]);
  });

  it('vùng xung đột: 2 lịch cùng priority + cùng phạm vi → conflict = true chỉ trên đoạn chồng', () => {
    const a = rule({ id: 'a', scope: 'unit', days: [], startMin: 480, endMin: 720 });
    const b = rule({ id: 'b', scope: 'unit', days: [], startMin: 660, endMin: 900 });
    const segs = computeDayTimeline({ rules: [a, b], unitId: 'u-hcm', deviceId: 'd1', dateKey: '2026-12-16' });
    expect(segs.map((s) => [s.fromMin, s.toMin, s.conflict])).toEqual([
      [480, 660, false],
      [660, 720, true],
      [720, 900, false],
    ]);
  });

  it('khác priority → không xung đột, priority lớn thắng', () => {
    const lo = rule({ id: 'lo', scope: 'unit', priority: 'LOW', days: [], startMin: 480, endMin: 720 });
    const hi = rule({ id: 'hi', scope: 'unit', priority: 'HIGH', days: [], startMin: 660, endMin: 900 });
    const segs = computeDayTimeline({ rules: [lo, hi], unitId: 'u-hcm', deviceId: 'd1', dateKey: '2026-12-16' });
    // Biên 720 (lo kết thúc) tách đoạn vì tập lịch hiệu lực đổi — vẫn chính xác tuyệt đối
    expect(segs.map((s) => [s.fromMin, s.toMin, s.winnerId, s.conflict])).toEqual([
      [480, 660, 'lo', false],
      [660, 720, 'hi', false],
      [720, 900, 'hi', false],
    ]);
  });

  it('khác phạm vi cùng priority → không xung đột, lịch riêng thiết bị thắng', () => {
    const u = rule({ id: 'u', scope: 'unit', days: [], startMin: 480, endMin: 1020 });
    const d = rule({ id: 'd', scope: 'device', deviceId: 'd1', days: [], startMin: 540, endMin: 555 });
    const segs = computeDayTimeline({ rules: [u, d], unitId: 'u-hcm', deviceId: 'd1', dateKey: '2026-12-16' });
    expect(segs.map((s) => [s.fromMin, s.toMin, s.winnerId, s.conflict])).toEqual([
      [480, 540, 'u', false],
      [540, 555, 'd', false],
      [555, 1020, 'u', false],
    ]);
  });

  it('qua đêm thứ Hai: Thứ Ba có đoạn 00:00–02:00 từ ngày hôm trước', () => {
    const night = rule({ id: 'n', scope: 'unit', days: [1], startMin: 1320, endMin: 120 });
    const tue = computeDayTimeline({ rules: [night], unitId: 'u-hcm', deviceId: 'd1', dateKey: '2026-12-15' });
    expect(tue).toHaveLength(1);
    expect(tue[0]).toMatchObject({ fromMin: 0, toMin: 120, winnerId: 'n', fromPrevDay: true, toNextDay: false });

    const mon = computeDayTimeline({ rules: [night], unitId: 'u-hcm', deviceId: 'd1', dateKey: '2026-12-14' });
    expect(mon).toHaveLength(1);
    expect(mon[0]).toMatchObject({ fromMin: 1320, toMin: 1440, winnerId: 'n', fromPrevDay: false, toNextDay: true });
  });

  it('lịch tắt và lịch đơn vị khác không tham gia', () => {
    const off = rule({ id: 'off', scope: 'unit', days: [], enabled: false });
    const otherUnit = rule({ id: 'o', scope: 'unit', unitId: 'u-hn', days: [] });
    const segs = computeDayTimeline({ rules: [off, otherUnit], unitId: 'u-hcm', deviceId: 'd1', dateKey: '2026-12-16' });
    expect(segs).toEqual([]);
  });
});
