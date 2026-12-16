/**
 * Thời gian hiển thị theo múi giờ của đơn vị (mặc định Asia/Ho_Chi_Minh).
 * Mọi hàm nhận `tz` tường minh để không phụ thuộc múi giờ máy người dùng.
 */

export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';

export interface ZonedParts {
  year: number;
  month: number; // 1–12
  day: number; // 1–31
  hour: number;
  minute: number;
  second: number;
  /** ISO weekday: 1 = Thứ Hai … 7 = Chủ Nhật */
  weekday: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

const partsCache = new Map<string, Intl.DateTimeFormat>();

function dtf(tz: string): Intl.DateTimeFormat {
  let f = partsCache.get(tz);
  if (!f) {
    // locale en-GB để có thứ tự ngày/giờ ổn định; ta chỉ đọc từng phần.
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    });
    partsCache.set(tz, f);
  }
  return f;
}

export function getZonedParts(date: Date | string | number, tz: string = DEFAULT_TZ): ZonedParts {
  const d = date instanceof Date ? date : new Date(date);
  const parts = dtf(tz).formatToParts(d);
  const pick = (type: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === type)?.value ?? '0';
  return {
    year: Number(pick('year')),
    month: Number(pick('month')),
    day: Number(pick('day')),
    hour: Number(pick('hour')),
    minute: Number(pick('minute')),
    second: Number(pick('second')),
    weekday: WEEKDAY_MAP[pick('weekday')] ?? 1,
  };
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** 16/12/2026 */
export function formatDate(date: Date | string | number, tz: string = DEFAULT_TZ): string {
  const p = getZonedParts(date, tz);
  return `${pad(p.day)}/${pad(p.month)}/${p.year}`;
}

/** 14:05:33 */
export function formatTime(date: Date | string | number, tz: string = DEFAULT_TZ, withSeconds = false): string {
  const p = getZonedParts(date, tz);
  return withSeconds ? `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}` : `${pad(p.hour)}:${pad(p.minute)}`;
}

/** 16/12/2026 14:05:33 */
export function formatDateTime(
  date: Date | string | number,
  tz: string = DEFAULT_TZ,
  withSeconds = false,
): string {
  return `${formatDate(date, tz)} ${formatTime(date, tz, withSeconds)}`;
}

/** 16/12 14:05 — dùng cho bảng dày đặc. */
export function formatDateTimeShort(date: Date | string | number, tz: string = DEFAULT_TZ): string {
  const p = getZonedParts(date, tz);
  return `${pad(p.day)}/${pad(p.month)} ${pad(p.hour)}:${pad(p.minute)}`;
}

/** Khoảng thời gian tương đối: "12 giây trước", "3 phút trước", "2 giờ trước". */
export function formatAgo(date: Date | string | number, now: number = Date.now()): string {
  const t = date instanceof Date ? date.getTime() : new Date(date).getTime();
  const diff = Math.max(0, Math.floor((now - t) / 1000));
  if (diff < 5) return 'vừa xong';
  if (diff < 60) return `${diff} giây trước`;
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  return `${Math.floor(diff / 86400)} ngày trước`;
}

/** "HH:mm" hoặc "HH:mm:ss" → số phút tính từ 00:00. Trả về NaN nếu không hợp lệ. */
export function parseTimeToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(hhmm.trim());
  if (!m) return Number.NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = m[3] ? Number(m[3]) : 0;
  if (h > 23 || min > 59 || sec > 59) return Number.NaN;
  return h * 60 + min + sec / 60;
}

/** Chuẩn hóa "8:5" → "08:05". */
export function normalizeTime(value: string): string {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(value.trim());
  if (!m) return value;
  return `${pad(Number(m[1]))}:${pad(Number(m[2]))}`;
}

/** "YYYY-MM-DD" so sánh được theo thứ tự chuỗi. */
export function isoDateInTz(date: Date | string | number, tz: string = DEFAULT_TZ): string {
  const p = getZonedParts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Độ lệch (ms) của múi giờ `tz` so với UTC tại thời điểm `date`. */
export function tzOffsetMs(date: Date, tz: string): number {
  const p = getZonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export interface WallTime {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
}

/**
 * Đổi "giờ tường" (giờ tại đơn vị, không kèm offset) → thời điểm UTC tuyệt đối.
 * Ví dụ nhập 08:00 ngày 16/12 theo Asia/Ho_Chi_Minh → 2026-12-16T01:00:00.000Z.
 * Lặp 2 lượt để đúng cả với múi giờ có DST.
 */
export function zonedWallTimeToUtc(w: WallTime, tz: string = DEFAULT_TZ): Date {
  const naive = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, 0);
  let ts = naive - tzOffsetMs(new Date(naive), tz);
  ts = naive - tzOffsetMs(new Date(ts), tz);
  return new Date(ts);
}

/** Giá trị cho <input type="datetime-local"> theo múi giờ đơn vị: "YYYY-MM-DDTHH:mm". */
export function toDatetimeLocalInTz(date: Date | string | number, tz: string = DEFAULT_TZ): string {
  const p = getZonedParts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Đọc giá trị từ <input type="datetime-local"> (hiểu là giờ tại đơn vị) → ISO UTC. */
export function fromDatetimeLocalInTz(value: string, tz: string = DEFAULT_TZ): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  const w: WallTime = { year: Number(y), month: Number(mo), day: Number(d), hour: Number(h), minute: Number(mi) };
  if (w.month < 1 || w.month > 12 || w.day < 1 || w.day > 31 || w.hour > 23 || w.minute > 59) return null;
  return zonedWallTimeToUtc(w, tz).toISOString();
}
