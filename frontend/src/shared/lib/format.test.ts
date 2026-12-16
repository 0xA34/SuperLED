import { describe, expect, it } from 'vitest';
import { formatBitrate, formatBytes, formatClock, formatDuration, formatInt } from './format';
import { formatAgo, formatDateTime, formatTime, getZonedParts, isoDateInTz, parseTimeToMinutes } from './datetime';

describe('format — định dạng số liệu', () => {
  it('formatBytes theo chuẩn B/KB/MB/GB', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(10 * 1024 * 1024)).toBe('10 MB');
    expect(formatBytes(1.2 * 1024 ** 3)).toBe('1,2 GB');
    expect(formatBytes(-5)).toBe('—');
  });

  it('formatClock mm:ss và h:mm:ss', () => {
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(3661)).toBe('1:01:01');
    expect(formatClock(0)).toBe('00:00');
  });

  it('formatDuration bằng chữ', () => {
    expect(formatDuration(45)).toBe('45 giây');
    expect(formatDuration(120)).toBe('2 phút');
    expect(formatDuration(3900)).toBe('1 giờ 5 phút');
  });

  it('formatBitrate và formatInt', () => {
    expect(formatBitrate(800)).toBe('800 kbps');
    expect(formatBitrate(4500)).toBe('4,5 Mbps');
    expect(formatInt(1234567)).toBe('1.234.567');
  });
});

describe('datetime — múi giờ đơn vị (mặc định Asia/Ho_Chi_Minh)', () => {
  it('getZonedParts trả đúng giờ theo múi giờ đơn vị bất kể múi giờ máy', () => {
    // 2026-12-16T00:30:00Z = 07:30 giờ VN (UTC+7), thứ Tư
    const p = getZonedParts('2026-12-16T00:30:00Z', 'Asia/Ho_Chi_Minh');
    expect(p).toMatchObject({ year: 2026, month: 12, day: 16, hour: 7, minute: 30, weekday: 3 });
  });

  it('đổi ngày đúng khi vượt nửa đêm UTC', () => {
    // 2026-12-15T17:30:00Z = 00:30 ngày 16 giờ VN
    expect(isoDateInTz('2026-12-15T17:30:00Z', 'Asia/Ho_Chi_Minh')).toBe('2026-12-16');
  });

  it('formatDateTime/Time hiển thị đúng', () => {
    const d = '2026-12-16T07:05:09Z'; // 14:05:09 giờ VN
    expect(formatTime(d)).toBe('14:05');
    expect(formatTime(d, 'Asia/Ho_Chi_Minh', true)).toBe('14:05:09');
    expect(formatDateTime(d, 'Asia/Ho_Chi_Minh', true)).toBe('16/12/2026 14:05:09');
  });

  it('formatAgo tính tương đối', () => {
    const now = Date.parse('2026-12-16T10:00:00Z');
    expect(formatAgo('2026-12-16T09:59:40Z', now)).toBe('20 giây trước');
    expect(formatAgo('2026-12-16T09:55:00Z', now)).toBe('5 phút trước');
    expect(formatAgo('2026-12-16T07:00:00Z', now)).toBe('3 giờ trước');
  });

  it('parseTimeToMinutes từ chối giờ không hợp lệ', () => {
    expect(parseTimeToMinutes('08:30')).toBe(510);
    expect(parseTimeToMinutes('22:00')).toBe(1320);
    expect(Number.isNaN(parseTimeToMinutes('25:00'))).toBe(true);
    expect(Number.isNaN(parseTimeToMinutes('8h'))).toBe(true);
  });
});
