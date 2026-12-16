/** Mô tả ngắn lịch phát (dùng chung cho timeline, cảnh báo xung đột, bảng lịch). */
import type { ScheduleRule } from './types';

export const DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

export function formatMinutes(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function daysLabel(days: number[]): string {
  if (days.length === 0 || days.length === 7) return 'Hằng ngày';
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => DAY_LABELS[d - 1] ?? '?')
    .join(', ');
}

export function timeRangeLabel(startMin: number, endMin: number): string {
  const overnight = endMin <= startMin;
  return `${formatMinutes(startMin)}–${formatMinutes(endMin)}${overnight ? ' (+1 ngày)' : ''}`;
}

export function describeScheduleShort(rule: Pick<ScheduleRule, 'days' | 'startMin' | 'endMin'>): string {
  return `${daysLabel(rule.days)} ${timeRangeLabel(rule.startMin, rule.endMin)}`;
}

export function formatVnDate(key: string): string {
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

export function dateRangeLabel(startDate: string | null, endDate: string | null): string {
  if (!startDate && !endDate) return 'Không giới hạn';
  const a = startDate ? formatVnDate(startDate) : '…';
  const b = endDate ? formatVnDate(endDate) : '…';
  return `${a} → ${b}`;
}
