/**
 * Hạn sử dụng nội dung (VH-04). Hàm thuần dùng chung cho media page, dashboard và mock "server".
 * Mốc thời gian lưu dạng ISO UTC; giao diện nhập theo giờ tường của đơn vị sở hữu.
 */
import { EXPIRY_SOON_MS } from '@/shared/config/realtime';
import type { ExpiryWindow } from '@/shared/types/domain';

export type ExpiryState = 'NONE' | 'NOT_STARTED' | 'VALID' | 'SOON' | 'EXPIRED';

export function expiryState(expiry: ExpiryWindow | null | undefined, nowMs: number = Date.now()): ExpiryState {
  if (!expiry || (!expiry.startAt && !expiry.endAt)) return 'NONE';
  if (expiry.startAt) {
    const s = Date.parse(expiry.startAt);
    if (!Number.isNaN(s) && nowMs < s) return 'NOT_STARTED';
  }
  if (expiry.endAt) {
    const e = Date.parse(expiry.endAt);
    if (!Number.isNaN(e)) {
      if (nowMs >= e) return 'EXPIRED';
      if (e - nowMs <= EXPIRY_SOON_MS) return 'SOON';
    }
  }
  return 'VALID';
}

export type ExpiryValidation = { ok: true; startAt: string | null; endAt: string | null } | { ok: false; errorKey: 'media.detail.expiry.invalidOrder' | 'media.detail.expiry.invalidFormat' };

/** Chuỗi rỗng = không đặt mốc. Chuỗi không phải ISO hợp lệ → invalidFormat. end phải SAU start. */
export function validateExpiryInput(startIso: string | null, endIso: string | null): ExpiryValidation {
  const norm = (v: string | null): string | null => (v && v.trim() !== '' ? v.trim() : null);
  const s = norm(startIso);
  const e = norm(endIso);
  const sMs = s ? Date.parse(s) : null;
  const eMs = e ? Date.parse(e) : null;
  if ((s && (sMs === null || Number.isNaN(sMs))) || (e && (eMs === null || Number.isNaN(eMs)))) {
    return { ok: false, errorKey: 'media.detail.expiry.invalidFormat' };
  }
  if (sMs !== null && eMs !== null && eMs <= sMs) {
    return { ok: false, errorKey: 'media.detail.expiry.invalidOrder' };
  }
  return { ok: true, startAt: sMs !== null ? new Date(sMs).toISOString() : null, endAt: eMs !== null ? new Date(eMs).toISOString() : null };
}
