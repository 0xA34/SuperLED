/** Tiện ích múi giờ IANA thuần, không phụ thuộc múi giờ của máy chạy. */

export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';

export interface ZonedParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  weekday: number; // 1 = Thứ Hai … 7 = Chủ Nhật
  hour: number;
  minute: number;
  second: number;
}

function assertTz(tz: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    throw new RangeError(`Múi giờ không hợp lệ: ${tz}`);
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    assertTz(tz);
    return true;
  } catch {
    return false;
  }
}

const WEEKDAY_INDEX: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(tz: string): Intl.DateTimeFormat {
  let f = formatterCache.get(tz);
  if (!f) {
    assertTz(tz);
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(tz, f);
  }
  return f;
}

/** Các thành phần lịch (giờ địa phương theo tz) của một mốc UTC. */
export function zonedParts(epochMs: number, tz: string): ZonedParts {
  const parts = getFormatter(tz).formatToParts(new Date(epochMs));
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '0';
  const hour = Number(get('hour'));
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: WEEKDAY_INDEX[get('weekday')] ?? 1,
    hour: hour === 24 ? 0 : hour,
    minute: Number(get('minute')),
    second: Number(get('second')),
  };
}

/** Độ lệch (ms) so với UTC tại mốc epochMs trong tz (dương = đi trước UTC). */
export function tzOffsetMs(epochMs: number, tz: string): number {
  const p = zonedParts(epochMs, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(epochMs / 1000) * 1000;
}

/** Mốc UTC của giờ địa phương (tz) cho ngày/tháng/năm + phút trong ngày. */
export function zonedToEpoch(
  year: number,
  month: number,
  day: number,
  minuteOfDay: number,
  tz: string,
): number {
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offset = tzOffsetMs(guess, tz);
  const adjusted = guess - offset;
  // Hiệu chỉnh lần hai cho trường hợp chuyển giờ mùa (offset đổi giữa 2 lần).
  return guess - tzOffsetMs(adjusted, tz);
}

/** Phút trong ngày (0..1439) + thứ (1..7 ISO) + ngày dạng YYYY-MM-DD theo tz. */
export function localMinuteOf(epochMs: number, tz: string): {
  minuteOfDay: number;
  weekday: number;
  dateKey: string;
} {
  const p = zonedParts(epochMs, tz);
  return {
    minuteOfDay: p.hour * 60 + p.minute,
    weekday: p.weekday,
    dateKey: dateKeyOf(p.year, p.month, p.day),
  };
}

export function dateKeyOf(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  return { year: y, month: m, day: d };
}

/** Ngày kế tiếp của một dateKey (tính theo lịch, không phụ thuộc tz). */
export function nextDateKey(key: string): string {
  const { year, month, day } = parseDateKey(key);
  const t = Date.UTC(year, month - 1, day + 1);
  const d = new Date(t);
  return dateKeyOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Thứ ISO (1..7) của một dateKey. */
export function weekdayOfDateKey(key: string): number {
  const { year, month, day } = parseDateKey(key);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

/** Duyệt từng ngày (dateKey) từ startKey đến endKey, gồm cả hai đầu. */
export function eachDateKey(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  let cur = startKey;
  let guard = 0;
  while (cur <= endKey && guard < 40_000) {
    out.push(cur);
    cur = nextDateKey(cur);
    guard += 1;
  }
  return out;
}
