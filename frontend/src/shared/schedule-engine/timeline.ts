/**
 * Dòng thời gian 1 ngày của một Box: mỗi đoạn cho biết lịch nào đang hiệu lực, lịch nào thắng,
 * và đoạn có phải vùng xung đột không.
 *
 * CHÍNH XÁC THEO BIÊN (không lấy mẫu): tập lịch hiệu lực chỉ đổi tại các mốc biên của khung giờ,
 * nên chia trục ngày tại toàn bộ biên start/end rồi xét từng đoạn [a, b) là đủ chính xác tuyệt đối.
 */
import type { ScheduleRule } from './types';
import { PRIORITY_RANK } from './types';
import { sameScope } from './conflicts';
import { ruleAppliesToDevice, pickWinningSchedule } from './resolve';
import { segmentsForDay } from './window';

export interface DayTimelineSegment {
  fromMin: number;
  toMin: number;
  /** Các lịch cùng hiệu lực trong đoạn (theo id). */
  ruleIds: string[];
  /** Lịch thắng theo quy tắc engine (priority lớn → lịch riêng thiết bị). */
  winnerId: string | null;
  /** ≥ 2 lịch cùng priority + cùng phạm vi cùng hiệu lực trong đoạn → xung đột (chặn phát hành). */
  conflict: boolean;
  /** Đoạn là phần vắt sang hôm nay của lịch bắt đầu NGÀY HÔM TRƯỚC (qua đêm). */
  fromPrevDay: boolean;
  /** Lịch trong đoạn kéo dài sang ngày kế (qua đêm). */
  toNextDay: boolean;
}

export interface DayTimelineInput {
  /** Toàn bộ lịch (mọi phạm vi) — hàm tự lọc theo đơn vị + thiết bị. */
  rules: readonly ScheduleRule[];
  unitId: string;
  deviceId: string;
  /** Ngày đang vẽ (YYYY-MM-DD theo tz đơn vị). */
  dateKey: string;
}

/** Lọc lịch áp cho thiết bị này (đúng đơn vị; lịch đơn vị áp mọi Box trực thuộc). */
export function rulesForDevice(rules: readonly ScheduleRule[], unitId: string, deviceId: string): ScheduleRule[] {
  return rules.filter(
    (r) => ruleAppliesToDevice(r, { unitId, device: { id: deviceId, unitId, name: '' } }),
  );
}

interface RawSeg {
  rule: ScheduleRule;
  fromMin: number;
  toMin: number;
  fromPrevDay: boolean;
  toNextDay: boolean;
}

export function computeDayTimeline(input: DayTimelineInput): DayTimelineSegment[] {
  const { rules, unitId, deviceId, dateKey } = input;
  const applicable = rulesForDevice(rules, unitId, deviceId);
  const raw: RawSeg[] = [];
  const boundary = new Set<number>([0, 1440]);

  for (const rule of applicable) {
    for (const seg of segmentsForDay(rule, dateKey)) {
      raw.push({
        rule,
        fromMin: seg.fromMin,
        toMin: seg.toMin,
        fromPrevDay: seg.continuesFromPrevDay,
        toNextDay: seg.continuesToNextDay,
      });
      boundary.add(seg.fromMin);
      boundary.add(seg.toMin);
    }
  }

  if (raw.length === 0) return [];

  const cuts = [...boundary].sort((a, b) => a - b);
  const out: DayTimelineSegment[] = [];

  for (let i = 0; i < cuts.length - 1; i += 1) {
    const a = cuts[i];
    const b = cuts[i + 1];
    if (a === undefined || b === undefined || b <= a) continue;
    const covering = raw.filter((s) => s.fromMin <= a && s.toMin >= b);
    if (covering.length === 0) continue;

    const activeRules = covering.map((s) => s.rule);
    const winner = pickWinningSchedule(activeRules);

    // Xung đột: tồn tại 2 lịch cùng priority và cùng phạm vi (cùng thiết bị / cùng đơn vị).
    let conflict = false;
    for (let x = 0; x < activeRules.length && !conflict; x += 1) {
      for (let y = x + 1; y < activeRules.length; y += 1) {
        const r1 = activeRules[x];
        const r2 = activeRules[y];
        if (!r1 || !r2) continue;
        if (r1.priority !== r2.priority) continue;
        if (!sameScope(r1, r2)) continue;
        conflict = true;
        break;
      }
    }

    const seg: DayTimelineSegment = {
      fromMin: a,
      toMin: b,
      ruleIds: activeRules.map((r) => r.id).sort(),
      winnerId: winner?.id ?? null,
      conflict,
      fromPrevDay: covering.every((s) => s.fromPrevDay),
      toNextDay: covering.some((s) => s.toNextDay),
    };

    // Gộp đoạn liền kề giống hệt nhau để DOM gọn.
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.toMin === seg.fromMin &&
      prev.winnerId === seg.winnerId &&
      prev.conflict === seg.conflict &&
      prev.fromPrevDay === seg.fromPrevDay &&
      prev.toNextDay === seg.toNextDay &&
      prev.ruleIds.join(',') === seg.ruleIds.join(',')
    ) {
      prev.toMin = seg.toMin;
    } else {
      out.push(seg);
    }
  }

  return out;
}

/** Thứ tự ưu tiên hiển thị tiện ích cho UI (khớp engine pickWinningSchedule). */
export function ruleOutranks(a: ScheduleRule, b: ScheduleRule): boolean {
  const p = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  if (p !== 0) return p < 0;
  if ((a.scope === 'unit') !== (b.scope === 'unit')) return b.scope === 'unit';
  return a.id < b.id;
}
