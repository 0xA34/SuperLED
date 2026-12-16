import { describe, expect, it } from 'vitest';
import { OTP_LENGTH, formatOtpGrouped, isOtpComplete, sanitizeOtp, splitOtp } from './otp';

describe('OTP 6 số (mục 2.1)', () => {
  it('OTP_LENGTH = 6', () => {
    expect(OTP_LENGTH).toBe(6);
  });
  it('sanitizeOtp chỉ giữ chữ số và cắt còn 6 ký tự (dán chuỗi có khoảng trắng/gạch)', () => {
    expect(sanitizeOtp(' 48-29 13 ')).toBe('482913');
    expect(sanitizeOtp('4829139999')).toBe('482913');
    expect(sanitizeOtp('abc')).toBe('');
    expect(sanitizeOtp('48291')).toBe('48291');
  });
  it('isOtpComplete chỉ đúng khi đủ 6 số', () => {
    expect(isOtpComplete('482913')).toBe(true);
    expect(isOtpComplete(' 482-913 ')).toBe(true);
    expect(isOtpComplete('48291')).toBe(false);
    expect(isOtpComplete('')).toBe(false);
    expect(isOtpComplete('48291a')).toBe(false);
  });
  it('splitOtp trả đúng 6 ô, ô trống là chuỗi rỗng', () => {
    expect(splitOtp('4829')).toEqual(['4', '8', '2', '9', '', '']);
    expect(splitOtp('482913')).toEqual(['4', '8', '2', '9', '1', '3']);
  });
  it('formatOtpGrouped chèn khoảng trắng sau 3 số', () => {
    expect(formatOtpGrouped('482913')).toBe('482 913');
    expect(formatOtpGrouped('48')).toBe('48');
  });
});
