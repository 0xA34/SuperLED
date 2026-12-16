/**
 * Tiện ích thời gian khung lịch — GĐ3: KHÔNG còn quy tắc đếm tạm riêng.
 * Mọi kiểm tra hiệu lực khung giờ đi qua engine `shared/schedule-engine` (một nguồn sự thật).
 * File này giữ lại các hàm tiện ích nhỏ dùng cho form lịch và công cụ "Nội dung tại thời điểm".
 */
import { getZonedParts } from './datetime';
import { isRuleActiveAt, type ScheduleRule } from '@/shared/schedule-engine';

export interface SlotTime {
  startMin: number;
  endMin: number;
  days: readonly number[];
  startDate?: string | null;
  endDate?: string | null;
  enabled?: boolean;
}

/** Số phút trong ngày theo múi giờ đơn vị (có phần lẻ giây). */
export function minutesOfDayInTz(date: Date | string | number, tz: string): number {
  const p = getZonedParts(date, tz);
  return p.hour * 60 + p.minute + p.second / 60;
}

/** Khung có hiệu lực tại `date` theo múi giờ `tz`? Ủy quyền cho engine (cùng quy tắc SRS 2.3). */
export function isSlotActiveAt(slot: SlotTime, date: Date | string | number, tz: string): boolean {
  const d = date instanceof Date ? date : new Date(date);
  const rule: ScheduleRule = {
    id: 'slot-time',
    unitId: '',
    scope: 'unit',
    deviceId: null,
    title: '',
    priority: 'MEDIUM',
    days: [...slot.days],
    startDate: slot.startDate ?? null,
    endDate: slot.endDate ?? null,
    startMin: slot.startMin,
    endMin: slot.endMin,
    playlistId: '',
    enabled: slot.enabled ?? true,
  };
  return isRuleActiveAt(rule, d.getTime(), tz);
}
