import { describe, expect, it } from 'vitest';
import { expiryState, validateExpiryInput } from './expiry';

const NOW = Date.parse('2026-12-16T03:00:00Z');
const H = 3_600_000;
const iso = (ms: number): string => new Date(ms).toISOString();

describe('expiryState — trạng thái hạn sử dụng (VH-04)', () => {
  it('không đặt hạn → NONE', () => {
    expect(expiryState(null, NOW)).toBe('NONE');
    expect(expiryState({ startAt: null, endAt: null }, NOW)).toBe('NONE');
  });
  it('chưa tới thời điểm bắt đầu → NOT_STARTED', () => {
    expect(expiryState({ startAt: iso(NOW + H), endAt: iso(NOW + 48 * H) }, NOW)).toBe('NOT_STARTED');
  });
  it('trong khoảng hiệu lực, còn xa hạn → VALID', () => {
    expect(expiryState({ startAt: iso(NOW - H), endAt: iso(NOW + 48 * H) }, NOW)).toBe('VALID');
    expect(expiryState({ startAt: iso(NOW - H), endAt: null }, NOW)).toBe('VALID');
  });
  it('còn ≤ 24 giờ tới hạn → SOON', () => {
    expect(expiryState({ startAt: null, endAt: iso(NOW + 12 * H) }, NOW)).toBe('SOON');
    expect(expiryState({ startAt: iso(NOW - H), endAt: iso(NOW + 1) }, NOW)).toBe('SOON');
  });
  it('qua thời điểm hết hiệu lực → EXPIRED', () => {
    expect(expiryState({ startAt: null, endAt: iso(NOW) }, NOW)).toBe('EXPIRED');
    expect(expiryState({ startAt: iso(NOW - 10 * H), endAt: iso(NOW - H) }, NOW)).toBe('EXPIRED');
  });
});

describe('validateExpiryInput — validation hết hiệu lực phải SAU bắt đầu', () => {
  it('bỏ trống cả hai → lâu dài (hợp lệ)', () => {
    expect(validateExpiryInput(null, null)).toEqual({ ok: true, startAt: null, endAt: null });
    expect(validateExpiryInput('', '  ')).toEqual({ ok: true, startAt: null, endAt: null });
  });
  it('chỉ có end (không có start) → hợp lệ', () => {
    const v = validateExpiryInput(null, '2026-12-20T00:00:00Z');
    expect(v).toEqual({ ok: true, startAt: null, endAt: '2026-12-20T00:00:00.000Z' });
  });
  it('end <= start → lỗi invalidOrder', () => {
    const v = validateExpiryInput('2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z');
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errorKey).toBe('media.detail.expiry.invalidOrder');
    const v2 = validateExpiryInput('2026-12-21T00:00:00Z', '2026-12-20T00:00:00Z');
    expect(v2.ok).toBe(false);
  });
  it('end sau start → hợp lệ, chuẩn hóa ISO', () => {
    const v = validateExpiryInput('2026-12-16T01:00:00.000Z', '2026-12-17T01:00:00.000Z');
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.startAt).toBe('2026-12-16T01:00:00.000Z');
      expect(v.endAt).toBe('2026-12-17T01:00:00.000Z');
    }
  });
  it('chuỗi không phải ngày hợp lệ → invalidFormat', () => {
    const v = validateExpiryInput('khong-phai-ngay', null);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errorKey).toBe('media.detail.expiry.invalidFormat');
  });
});
