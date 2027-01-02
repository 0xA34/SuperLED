/**
 * Phát hiện xung đột lịch CHÍNH XÁC trên lưới (thứ, khoảng ngày, khung giờ kể cả qua đêm) —
 * không lấy mẫu gần đúng. Xung đột = cùng đơn vị + cùng phạm vi (cùng thiết bị hoặc cùng toàn đơn vị)
 * + cùng priority + có ít nhất một phút cả hai cùng hiệu lực.
 */
import type { ConflictPair, ScheduleRule } from './types';
import { describeScheduleShort } from './labels';
import { sessionLength } from './window';
import { nextDateKey, weekdayOfDateKey, parseDateKey, dateKeyOf } from './tz';

const DAY_MS = 86_400_000;

function toDayNum(key: string): number {
  const { year, month, day } = parseDateKey(key);
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

function fromDayNum(n: number): string {
  const d = new Date(n * DAY_MS);
  return dateKeyOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

function shiftKey(key: string | null, delta: number): string | null {
  if (key == null) return null;
  return fromDayNum(toDayNum(key) + delta);
}

/** Ngày đầu tiên ≥ loKey (hoặc bất kỳ ngày nào nếu loKey = null) có thứ = weekday (1..7). */
function firstDateWithWeekday(loKey: string | null, weekday: number): string {
  const base = loKey ?? '1970-01-05'; // 1970-01-05 là Thứ Hai
  const wd = weekdayOfDateKey(base);
  const diff = (weekday - wd + 7) % 7;
  let k = base;
  for (let i = 0; i < diff; i += 1) k = nextDateKey(k);
  return k;
}

function effectiveDays(rule: Pick<ScheduleRule, 'days'>): number[] {
  return rule.days.length === 0 ? [1, 2, 3, 4, 5, 6, 7] : [...rule.days].sort((a, b) => a - b);
}

/** Hai khung [aStart, aStart+aLen) của ngày D_A và [bStart, bStart+bLen) của ngày D_B=D_A+delta có chồng nhau? */
function intervalsOverlap(aStart: number, aLen: number, bStart: number, bLen: number, delta: number): boolean {
  const lA = aStart;
  const rA = aStart + aLen;
  const lB = delta * 1440 + bStart;
  const rB = lB + bLen;
  return Math.max(lA, lB) < Math.min(rA, rB);
}

// A group targets each of its members like a device-specific schedule.
export function sameScope(a: ScheduleRule, b: ScheduleRule): boolean {
  if (a.scope === 'unit' || b.scope === 'unit') return a.scope === b.scope;
  if (a.scope === 'device' && b.scope === 'device') return !!a.deviceId && a.deviceId === b.deviceId;
  const targets = (r: ScheduleRule) => r.scope === 'group' ? r.groupDeviceIds ?? [] : r.deviceId ? [r.deviceId] : [];
  const ids = new Set(targets(a));
  return targets(b).some(id => ids.has(id));
}

/** Hai lịch có xung đột không (đã giả định enabled + cùng đơn vị + cùng priority)? */
export function rulesConflict(a: ScheduleRule, b: ScheduleRule): boolean {
  if (!a.enabled || !b.enabled) return false;
  if (a.unitId !== b.unitId) return false;
  if (a.priority !== b.priority) return false;
  if (!sameScope(a, b)) return false;
  if (a.startMin === a.endMin || b.startMin === b.endMin) return false;

  const aLen = sessionLength(a.startMin, a.endMin);
  const bLen = sessionLength(b.startMin, b.endMin);
  const aDays = effectiveDays(a);
  const bDays = new Set(effectiveDays(b));

  // Qua đêm: phiên của ngày D_A kéo sang D_A+1; với B bắt đầu ở D_B = D_A + delta (delta ∈ {-1,0,1}).
  for (const delta of [-1, 0, 1]) {
    if (!intervalsOverlap(a.startMin, aLen, b.startMin, bLen, delta)) continue;

    // Cửa sổ ngày D_A để cả A (ngày D_A) và B (ngày D_A + delta) đều nằm trong khoảng ngày của mình.
    const bStartShifted = shiftKey(b.startDate, -delta);
    const bEndShifted = shiftKey(b.endDate, -delta);
    const lo = maxKey(a.startDate, bStartShifted);
    const hi = minKey(a.endDate, bEndShifted);
    if (lo != null && hi != null && lo > hi) continue;

    for (const wa of aDays) {
      const wb = ((wa - 1 + delta + 7 * 4) % 7) + 1;
      if (!bDays.has(wb)) continue;
      const first = firstDateWithWeekday(lo, wa);
      if (hi == null || first <= hi) return true;
    }
  }
  return false;
}

function maxKey(a: string | null, b: string | null): string | null {
  if (a == null) return b;
  if (b == null) return a;
  return a >= b ? a : b;
}

function minKey(a: string | null, b: string | null): string | null {
  if (a == null) return b;
  if (b == null) return a;
  return a <= b ? a : b;
}

export function findConflicts(schedules: ScheduleRule[]): ConflictPair[] {
  const out: ConflictPair[] = [];
  const list = schedules.filter((s) => s.enabled);
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      if (!a || !b) continue;
      if (rulesConflict(a, b)) {
        out.push({
          aId: a.id,
          bId: b.id,
          unitId: a.unitId,
          scope: a.scope,
          deviceId: a.scope === 'device' ? a.deviceId : null,
          priority: a.priority,
          detail: `${describeScheduleShort(a)} ⨯ ${describeScheduleShort(b)}`,
        });
      }
    }
  }
  return out;
}

/** Các xung đột của một lịch ứng viên với danh sách lịch hiện có (bỏ qua chính nó nếu đã có trong danh sách). */
export function conflictsOf(candidate: ScheduleRule, schedules: ScheduleRule[]): ScheduleRule[] {
  const others = schedules.filter((s) => s.id !== candidate.id);
  return others.filter((s) => rulesConflict(candidate, s));
}
