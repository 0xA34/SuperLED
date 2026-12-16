import { api } from '@/shared/lib/api';
import { confirmResponseSchema, lookupResponseSchema, pendingListSchema, type PendingPairing } from './types';

/** FE-02 · BE-06 — hàng chờ ghép (danh sách chờ KHÔNG có mã 6 số). */
export async function fetchPendingPairings(signal?: AbortSignal): Promise<PendingPairing[]> {
  return pendingListSchema.parse(await api.get<unknown>('/pairing/pending', { signal })).items;
}

/** Mục 2.1 Bước 2 — tra phiên chờ khớp mã 6 số người dùng nhập. */
export async function lookupPairingCode(code: string): Promise<PendingPairing> {
  return lookupResponseSchema.parse(await api.post<unknown>('/pairing/lookup', { code })).session;
}

/** Mục 2.1 Bước 3 — xác nhận một lần: gắn phiên với đơn vị và cấp device_token cho Box. */
export async function confirmPairing(sessionId: string, unitId: string) {
  return confirmResponseSchema.parse(await api.post<unknown>('/pairing/confirm', { sessionId, unitId }));
}
