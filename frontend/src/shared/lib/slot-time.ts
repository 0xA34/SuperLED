/**
 * Kiểm tra một khung lịch có đang hiệu lực tại thời điểm T không (mục 2.3).
 * Dùng cho Dashboard đếm "lịch đang phát"; GĐ3 sẽ dùng lại cùng quy tắc.
 * - Khung [startMin, endMin); endMin < startMin = qua đêm, thứ xét theo lúc BẮT ĐẦU.
 * - startMin === endMin bị coi là không hợp lệ (SRS: từ chối để tránh hiểu nhầm).
 */
import { getZonedParts } from './datetime';
import type { ScheduleSlot } from '@/shared/types/domain';

export interface SlotTime {
  startMin: number;
  endMin: number;
  days: readonly number[];
}

/** Số phút trong ngày theo múi giờ đơn vị (có phần lẻ giây). */
export function minutesOfDayInTz(date: Date | string | number, tz: string): number {
  const p = getZonedParts(date, tz);
  return p.hour * 60 + p.minute + p.second / 60;
}

function prevWeekday(day: number): number {
  return day === 1 ? 7 : day - 1;
}

/**
 * Khung có hiệu lực tại `date` theo múi giờ `tz`?
 * Qua đêm (22:00–02:00 thứ Hai): còn hiệu lực lúc 01:59 thứ Ba (thứ Ba 01:59 < 02:00 và thứ Hai nằm trong days).
 */
export function isSlotActiveAt(slot: SlotTime, date: Date | string | number, tz: string): boolean {
  const { startMin, endMin, days } = slot;
  if (startMin === endMin) return false;
  const d = date instanceof Date ? date : new Date(date);
  const p = getZonedParts(d, tz);
  const nowMin = p.hour * 60 + p.minute + p.second / 60;

  if (startMin < endMin) {
    return days.includes(p.weekday) && nowMin >= startMin && nowMin < endMin;
  }
  // Qua đêm: phần tối nay [startMin, 24:00) tính theo thứ hiện tại;
  // phần rạng sáng [00:00, endMin) tính theo thứ của NGÀY BẮT ĐẦU (hôm trước).
  const eveningPart = days.includes(p.weekday) && nowMin >= startMin;
  const morningPart = days.includes(prevWeekday(p.weekday)) && nowMin < endMin;
  return eveningPart || morningPart;
}

export function countActiveSlots(slots: readonly ScheduleSlot[], date: Date | string | number, tz: string): number {
  let n = 0;
  for (const s of slots) if (isSlotActiveAt(s, date, tz)) n += 1;
  return n;
}
