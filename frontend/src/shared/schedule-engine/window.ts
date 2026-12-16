/** Tính khung giờ hiệu lực của một lịch: qua đêm tính theo giờ BẮT ĐẦU, khung [start, end). */
import type { ScheduleRule } from './types';
import {
  dateKeyOf,
  nextDateKey,
  parseDateKey,
  weekdayOfDateKey,
  zonedToEpoch,
  localMinuteOf,
} from './tz';

export const MINUTES_PER_DAY = 1440;

export function isOvernight(startMin: number, endMin: number): boolean {
  return endMin <= startMin;
}

/** Thời lượng một phiên (phút); khung rỗng (start = end) trả 0. */
export function sessionLength(startMin: number, endMin: number): number {
  if (endMin === startMin) return 0;
  if (endMin > startMin) return endMin - startMin;
  return MINUTES_PER_DAY - startMin + endMin;
}

export function dateInRange(rule: Pick<ScheduleRule, 'startDate' | 'endDate'>, dateKey: string): boolean {
  if (rule.startDate && dateKey < rule.startDate) return false;
  if (rule.endDate && dateKey > rule.endDate) return false;
  return true;
}

/** Ngày `dateKey` (ngày BẮT ĐẦU của phiên) có thuộc lịch không (khoảng ngày + thứ). */
export function dayCovered(rule: Pick<ScheduleRule, 'days' | 'startDate' | 'endDate'>, dateKey: string): boolean {
  if (!dateInRange(rule, dateKey)) return false;
  if (rule.days.length === 0) return true;
  return rule.days.includes(weekdayOfDateKey(dateKey));
}

/**
 * Lịch có hiệu lực tại mốc `at` (epoch ms) theo tz đơn vị không.
 * Qua đêm: phiên thuộc ngày bắt đầu; phần sáng sớm (00:00–endMin) tính cho ngày hôm trước.
 */
export function isRuleActiveAt(rule: ScheduleRule, at: number, tz: string): boolean {
  if (!rule.enabled) return false;
  if (rule.startMin === rule.endMin) return false;
  const { minuteOfDay, dateKey } = localMinuteOf(at, tz);

  if (!isOvernight(rule.startMin, rule.endMin)) {
    if (minuteOfDay < rule.startMin || minuteOfDay >= rule.endMin) return false;
    return dayCovered(rule, dateKey);
  }
  // Qua đêm
  if (minuteOfDay >= rule.startMin) {
    return dayCovered(rule, dateKey);
  }
  if (minuteOfDay < rule.endMin) {
    return dayCovered(rule, prevDateKey(dateKey));
  }
  return false;
}

export function prevDateKey(key: string): string {
  const { year, month, day } = parseDateKey(key);
  const d = new Date(Date.UTC(year, month - 1, day - 1));
  return dateKeyOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Mốc epoch của (dateKey, phút trong ngày có thể > 1440 khi tràn ngày). */
export function epochOf(dateKey: string, minuteOfDay: number, tz: string): number {
  const extraDays = Math.floor(minuteOfDay / MINUTES_PER_DAY);
  let key = dateKey;
  for (let i = 0; i < extraDays; i += 1) key = nextDateKey(key);
  const m = minuteOfDay - extraDays * MINUTES_PER_DAY;
  const { year, month, day } = parseDateKey(key);
  return zonedToEpoch(year, month, day, m, tz);
}

/** Đoạn lịch được vẽ trong một ngày cụ thể trên timeline. */
export interface DaySegment {
  ruleId: string;
  /** Phút trong ngày (0..1440) trên lưới của ngày đang vẽ. */
  fromMin: number;
  toMin: number;
  /** true nếu đây là phần vắt từ ngày hôm trước sang (qua đêm). */
  continuesFromPrevDay: boolean;
  /** true nếu phiên kéo sang ngày kế. */
  continuesToNextDay: boolean;
}

/** Các đoạn của một lịch trong ngày `dateKey` (đã tính phần vắt qua đêm). */
export function segmentsForDay(rule: ScheduleRule, dateKey: string): DaySegment[] {
  if (!rule.enabled || rule.startMin === rule.endMin) return [];
  const out: DaySegment[] = [];

  if (!isOvernight(rule.startMin, rule.endMin)) {
    if (dayCovered(rule, dateKey)) {
      out.push({
        ruleId: rule.id,
        fromMin: rule.startMin,
        toMin: rule.endMin,
        continuesFromPrevDay: false,
        continuesToNextDay: false,
      });
    }
    return out;
  }

  // Qua đêm: phần đầu (startMin → 24:00) thuộc ngày hiện tại nếu ngày hiện tại được phủ.
  if (dayCovered(rule, dateKey)) {
    out.push({
      ruleId: rule.id,
      fromMin: rule.startMin,
      toMin: MINUTES_PER_DAY,
      continuesFromPrevDay: false,
      continuesToNextDay: true,
    });
  }
  // Phần đuôi (00:00 → endMin) thuộc ngày hôm trước nếu ngày hôm trước được phủ.
  if (dayCovered(rule, prevDateKey(dateKey))) {
    out.push({
      ruleId: rule.id,
      fromMin: 0,
      toMin: rule.endMin,
      continuesFromPrevDay: true,
      continuesToNextDay: false,
    });
  }
  return out;
}

/** Chuẩn hóa phút trong ngày về 0..1439 theo tz tại mốc `at` (dùng cho ô chọn giờ). */
export function minuteOfDayAt(at: number, tz: string): number {
  return localMinuteOf(at, tz).minuteOfDay;
}

/** Mốc epoch của giờ địa phương (dateKey + giờ:phút) theo tz — tiện cho nút nhảy mốc biên. */
export function epochAtLocal(dateKey: string, hour: number, minute: number, tz: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  return zonedToEpoch(year, month, day, hour * 60 + minute, tz);
}
