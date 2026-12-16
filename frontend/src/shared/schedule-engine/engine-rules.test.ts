import { describe, expect, it } from 'vitest';
import {
  conflictsOf,
  epochAtLocal,
  findConflicts,
  isRuleActiveAt,
  nextDateKey,
  rulesConflict,
  segmentsForDay,
  validateSchedule,
  weekdayOfDateKey,
  zonedParts,
} from './index';
import { MON, TZ, TUE, rule } from './engine.fixtures';

describe('tz.ts', () => {
  it('zonedParts trả thứ ISO + giờ địa phương theo tz bất kể máy chạy', () => {
    // 2026-12-14T02:00:00Z = 09:00 giờ VN, Thứ Hai
    const p = zonedParts(Date.UTC(2026, 11, 14, 2, 0, 0), TZ);
    expect(p).toMatchObject({ year: 2026, month: 12, day: 14, weekday: 1, hour: 9, minute: 0 });
  });

  it('epochAtLocal tạo đúng mốc UTC (+07)', () => {
    expect(MON(9)).toBe(Date.UTC(2026, 11, 14, 2, 0));
    expect(epochAtLocal('2026-12-14', 0, 0, TZ)).toBe(Date.UTC(2026, 11, 13, 17, 0));
  });

  it('nextDateKey và weekdayOfDateKey', () => {
    expect(nextDateKey('2026-12-31')).toBe('2027-01-01');
    expect(nextDateKey('2026-12-14')).toBe('2026-12-15');
    expect(weekdayOfDateKey('2026-12-14')).toBe(1);
    expect(weekdayOfDateKey('2026-12-20')).toBe(7);
  });
});

describe('isRuleActiveAt — khung [start, end) và qua đêm', () => {
  const r = rule({ id: 's1' });
  it('biên trái tính, biên phải không tính', () => {
    expect(isRuleActiveAt(r, MON(8, 0), TZ)).toBe(true);
    expect(isRuleActiveAt(r, MON(16, 59), TZ)).toBe(true);
    expect(isRuleActiveAt(r, MON(17, 0), TZ)).toBe(false);
    expect(isRuleActiveAt(r, MON(7, 59), TZ)).toBe(false);
  });

  it('chỉ đúng thứ trong days', () => {
    // 2026-12-19 là Thứ Bảy
    expect(isRuleActiveAt(r, epochAtLocal('2026-12-19', 9, 0, TZ), TZ)).toBe(false);
    expect(isRuleActiveAt(r, epochAtLocal('2026-12-16', 9, 0, TZ), TZ)).toBe(true);
  });

  it('khoảng ngày gồm cả hai đầu', () => {
    const rr = rule({ id: 's1', startDate: '2026-12-15', endDate: '2026-12-16' });
    expect(isRuleActiveAt(rr, TUE(9), TZ)).toBe(true);
    expect(isRuleActiveAt(rr, epochAtLocal('2026-12-16', 16, 59, TZ), TZ)).toBe(true);
    expect(isRuleActiveAt(rr, MON(9), TZ)).toBe(false);
    expect(isRuleActiveAt(rr, epochAtLocal('2026-12-17', 9, 0, TZ), TZ)).toBe(false);
  });

  it('NT-02: T2 22:00–02:00 hiệu lực đến 01:59 T3, hết 02:00 T3, không áp T3 22:00', () => {
    const night = rule({ id: 'n', days: [1], startMin: 22 * 60, endMin: 2 * 60 });
    expect(isRuleActiveAt(night, MON(22, 0), TZ)).toBe(true);
    expect(isRuleActiveAt(night, MON(23, 59), TZ)).toBe(true);
    expect(isRuleActiveAt(night, TUE(0, 0), TZ)).toBe(true);
    expect(isRuleActiveAt(night, TUE(1, 59), TZ)).toBe(true);
    expect(isRuleActiveAt(night, TUE(2, 0), TZ)).toBe(false);
    // Thứ Ba 22:00 không thuộc lịch (chỉ T2 bắt đầu)
    expect(isRuleActiveAt(night, TUE(22, 0), TZ)).toBe(false);
    // Chủ nhật 22:00 cũng không
    expect(isRuleActiveAt(night, epochAtLocal('2026-12-13', 22, 0, TZ), TZ)).toBe(false);
  });

  it('qua đêm xét thứ theo ngày BẮT ĐẦU — Chủ nhật 22:00 kéo sang T2 01:00', () => {
    const night = rule({ id: 'n', days: [7], startMin: 22 * 60, endMin: 2 * 60 });
    expect(isRuleActiveAt(night, epochAtLocal('2026-12-13', 23, 0, TZ), TZ)).toBe(true);
    expect(isRuleActiveAt(night, MON(1, 59), TZ)).toBe(true);
    expect(isRuleActiveAt(night, MON(2, 0), TZ)).toBe(false);
  });

  it('qua đêm tôn trọng khoảng ngày theo ngày bắt đầu', () => {
    const night = rule({ id: 'n', days: [1], startDate: '2026-12-14', endDate: '2026-12-14', startMin: 22 * 60, endMin: 2 * 60 });
    expect(isRuleActiveAt(night, TUE(1, 59), TZ)).toBe(true);
    expect(isRuleActiveAt(night, TUE(22, 0), TZ)).toBe(false);
  });

  it('start = end không bao giờ hiệu lực', () => {
    const bad = rule({ id: 'b', startMin: 600, endMin: 600 });
    expect(isRuleActiveAt(bad, MON(10, 0), TZ)).toBe(false);
  });

  it('lịch tắt (enabled=false) không hiệu lực', () => {
    expect(isRuleActiveAt(rule({ id: 'x', enabled: false }), MON(9), TZ)).toBe(false);
  });

  it('segmentsForDay vẽ phần vắt qua đêm sang ngày kế', () => {
    const night = rule({ id: 'n', days: [1], startMin: 22 * 60, endMin: 2 * 60 });
    const mon = segmentsForDay(night, '2026-12-14');
    expect(mon).toEqual([{ ruleId: 'n', fromMin: 1320, toMin: 1440, continuesFromPrevDay: false, continuesToNextDay: true }]);
    const tue = segmentsForDay(night, '2026-12-15');
    expect(tue).toEqual([{ ruleId: 'n', fromMin: 0, toMin: 120, continuesFromPrevDay: true, continuesToNextDay: false }]);
    const wed = segmentsForDay(night, '2026-12-16');
    expect(wed).toEqual([]);
  });
});


describe('validateSchedule', () => {
  const good = {
    unitId: 'u-hcm',
    scope: 'unit' as const,
    deviceId: null,
    title: 'Lịch sáng',
    priority: 'MEDIUM' as const,
    days: [1, 2],
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    startMin: 480,
    endMin: 1020,
    playlistId: 'pl-1',
    enabled: true,
  };

  it('đầu vào hợp lệ → ok', () => {
    expect(validateSchedule(good)).toEqual({ ok: true, issues: [] });
  });

  it('start = end bị từ chối (kể cả qua đêm 00:00 = 00:00)', () => {
    const r = validateSchedule({ ...good, startMin: 600, endMin: 600 });
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.code)).toContain('START_EQUALS_END');
    const z = validateSchedule({ ...good, startMin: 0, endMin: 0 });
    expect(z.issues.map((i) => i.code)).toContain('START_EQUALS_END');
  });

  it('qua đêm hợp lệ (22:00 → 02:00)', () => {
    expect(validateSchedule({ ...good, startMin: 1320, endMin: 120 }).ok).toBe(true);
  });

  it('endDate < startDate bị từ chối', () => {
    const r = validateSchedule({ ...good, startDate: '2026-12-31', endDate: '2026-12-01' });
    expect(r.issues.map((i) => i.code)).toContain('BAD_DATE_ORDER');
  });

  it('thứ ngoài 1..7 hoặc trùng bị từ chối', () => {
    expect(validateSchedule({ ...good, days: [0] }).ok).toBe(false);
    expect(validateSchedule({ ...good, days: [8] }).ok).toBe(false);
    expect(validateSchedule({ ...good, days: [2, 2] }).ok).toBe(false);
  });

  it('scope=device thiếu deviceId bị từ chối', () => {
    const r = validateSchedule({ ...good, scope: 'device', deviceId: null });
    expect(r.issues.map((i) => i.code)).toContain('SCOPE_DEVICE_REQUIRED');
  });

  it('giờ ngoài 0..1439 hoặc không nguyên bị từ chối', () => {
    expect(validateSchedule({ ...good, startMin: 1440 }).ok).toBe(false);
    expect(validateSchedule({ ...good, endMin: -1 }).ok).toBe(false);
    expect(validateSchedule({ ...good, startMin: 600.5 }).ok).toBe(false);
  });

  it('thiếu playlist / tiêu đề / đơn vị bị từ chối', () => {
    expect(validateSchedule({ ...good, playlistId: '' }).ok).toBe(false);
    expect(validateSchedule({ ...good, title: ' ' }).ok).toBe(false);
    expect(validateSchedule({ ...good, unitId: '' }).ok).toBe(false);
  });
});


describe('findConflicts — chính xác trên lưới', () => {
  it('cùng priority, cùng phạm vi, chồng giờ → xung đột', () => {
    const a = rule({ id: 'a', startMin: 480, endMin: 1020 });
    const b = rule({ id: 'b', startMin: 540, endMin: 915 });
    const c = findConflicts([a, b]);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ aId: 'a', bId: 'b', scope: 'unit', priority: 'MEDIUM' });
  });

  it('khác priority → không xung đột', () => {
    const a = rule({ id: 'a', priority: 'HIGH' });
    const b = rule({ id: 'b', priority: 'LOW' });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('khác phạm vi (đơn vị vs thiết bị) → không xung đột', () => {
    const a = rule({ id: 'a', scope: 'unit' });
    const b = rule({ id: 'b', scope: 'device', deviceId: 'd1' });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('cùng priority, hai thiết bị khác nhau → không xung đột', () => {
    const a = rule({ id: 'a', scope: 'device', deviceId: 'd1' });
    const b = rule({ id: 'b', scope: 'device', deviceId: 'd2' });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('khung giờ chỉ chạm biên [start, end) → không xung đột', () => {
    const a = rule({ id: 'a', startMin: 480, endMin: 540 });
    const b = rule({ id: 'b', startMin: 540, endMin: 600 });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('chồng dù chỉ 1 phút → xung đột', () => {
    const a = rule({ id: 'a', startMin: 480, endMin: 541 });
    const b = rule({ id: 'b', startMin: 540, endMin: 600 });
    expect(findConflicts([a, b])).toHaveLength(1);
  });

  it('không giao ngày trong tuần → không xung đột', () => {
    const a = rule({ id: 'a', days: [1, 3] });
    const b = rule({ id: 'b', days: [2, 4] });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('khoảng ngày rời nhau → không xung đột', () => {
    const a = rule({ id: 'a', startDate: '2026-12-01', endDate: '2026-12-10' });
    const b = rule({ id: 'b', startDate: '2026-12-11', endDate: '2026-12-20' });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('khoảng ngày chỉ giao ở một ngày đúng thứ → xung đột', () => {
    // 2026-12-15 là Thứ Ba: cả hai cùng phủ đúng ngày 15/12 → chồng
    const a = rule({ id: 'a', days: [2], startDate: '2026-12-01', endDate: '2026-12-15' });
    const b = rule({ id: 'b', days: [2], startDate: '2026-12-15', endDate: '2026-12-31' });
    expect(findConflicts([a, b])).toHaveLength(1);
  });

  it('khoảng ngày CHỈ giao ở ngày không đúng thứ → không xung đột', () => {
    // Giao duy nhất ngày 15/12 (Thứ Ba) nhưng cả hai chỉ chạy Thứ Tư → không chồng
    const a = rule({ id: 'a', days: [3], startDate: '2026-12-01', endDate: '2026-12-15' });
    const b = rule({ id: 'b', days: [3], startDate: '2026-12-15', endDate: '2026-12-31' });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('qua đêm chồng với lịch sáng hôm sau → xung đột', () => {
    const night = rule({ id: 'n', days: [1], startMin: 22 * 60, endMin: 2 * 60 });
    const early = rule({ id: 'e', days: [2], startMin: 1 * 60, endMin: 3 * 60 });
    expect(rulesConflict(night, early)).toBe(true);
    expect(findConflicts([night, early])).toHaveLength(1);
  });

  it('qua đêm nhưng ngày kế không có lịch sáng → không xung đột', () => {
    const night = rule({ id: 'n', days: [1], startMin: 22 * 60, endMin: 2 * 60 });
    const early = rule({ id: 'e', days: [3], startMin: 1 * 60, endMin: 3 * 60 });
    expect(findConflicts([night, early])).toEqual([]);
  });

  it('qua đêm với ngày kế bị giới hạn ngoài khoảng → không xung đột', () => {
    const night = rule({ id: 'n', days: [1], startDate: '2026-12-14', endDate: '2026-12-14', startMin: 22 * 60, endMin: 2 * 60 });
    // Lịch sáng T3 chỉ bắt đầu từ 16/12, không phủ 15/12
    const early = rule({ id: 'e', days: [2], startDate: '2026-12-16', endDate: '2026-12-31', startMin: 60, endMin: 180 });
    expect(findConflicts([night, early])).toEqual([]);
  });

  it('qua đêm rơi vào Thứ Bảy bị lịch T7 phủ → xung đột', () => {
    // T6 22:00–02:00 kéo sang T7 01:59; lịch T7 01:00–03:00 → chồng
    const night = rule({ id: 'n', days: [5], startMin: 1320, endMin: 120 });
    const early = rule({ id: 'e', days: [6], startMin: 60, endMin: 180 });
    expect(rulesConflict(night, early)).toBe(true);
  });

  it('bỏ qua lịch tắt', () => {
    const a = rule({ id: 'a', enabled: true });
    const b = rule({ id: 'b', enabled: false });
    expect(findConflicts([a, b])).toEqual([]);
  });

  it('conflictsOf loại chính ứng viên + trả lịch đối đầu', () => {
    const a = rule({ id: 'a' });
    const b = rule({ id: 'b', startMin: 540, endMin: 600 });
    const hits = conflictsOf(b, [a, b]);
    expect(hits.map((s) => s.id)).toEqual(['a']);
  });

  it('NT-02: lịch đơn vị 08–17, lịch riêng Box Sảnh 09:00–09:15 cùng priority → KHÔNG xung đột (khác phạm vi)', () => {
    const unit = rule({ id: 'sch-1', scope: 'unit', priority: 'MEDIUM', startMin: 480, endMin: 1020 });
    const lobby = rule({ id: 'sch-2', scope: 'device', deviceId: 'dev-hcm-1', priority: 'MEDIUM', startMin: 540, endMin: 555 });
    expect(findConflicts([unit, lobby])).toEqual([]);
  });
});

