/** Định dạng mã ghép OTP 6 số (mục 2.1). Hàm thuần, dùng cho OtpInput và mock "server". */
export const OTP_LENGTH = 6;

/** Chỉ giữ chữ số, cắt còn 6 ký tự. " 48-29 13 " → "482913". */
export function sanitizeOtp(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, OTP_LENGTH);
}

export function isOtpComplete(value: string): boolean {
  return sanitizeOtp(value).length === OTP_LENGTH;
}

/** Chia chuỗi số thành mảng từng ô cho OtpInput. */
export function splitOtp(value: string): string[] {
  const clean = sanitizeOtp(value);
  return Array.from({ length: OTP_LENGTH }, (_, i) => clean[i] ?? '');
}

/** Định dạng hiển thị khi cần: "482 913". */
export function formatOtpGrouped(value: string): string {
  const clean = sanitizeOtp(value);
  return clean.length > 3 ? `${clean.slice(0, 3)} ${clean.slice(3)}` : clean;
}
