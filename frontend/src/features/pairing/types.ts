import { z } from 'zod';

/** Phiên chờ ghép trả về web — KHÔNG có trường `code` (SRS 2.1: danh sách chờ ẩn mã). */
export const pendingPairingSchema = z.object({
  id: z.string(),
  deviceName: z.string(),
  hardwareId: z.string(),
  ipAddress: z.string(),
  androidSdk: z.string(),
  screenResolution: z.string(),
  freeBytes: z.number(),
  createdAt: z.string(),
  expiresAt: z.string(),
  usedAt: z.string().nullable(),
  status: z.enum(['PENDING', 'USED', 'EXPIRED', 'REVOKED']),
});
export type PendingPairing = z.infer<typeof pendingPairingSchema>;

export const pendingListSchema = z.object({ items: z.array(pendingPairingSchema) });

export const lookupResponseSchema = z.object({ session: pendingPairingSchema });

export const confirmResponseSchema = z.object({
  device: z.object({ id: z.string(), name: z.string(), unitId: z.string() }),
  unitName: z.string(),
});

export type PairingErrorCode =
  | 'PAIR_CODE_NOT_FOUND'
  | 'PAIR_CODE_EXPIRED'
  | 'PAIR_CODE_USED'
  | 'PAIR_SESSION_REVOKED'
  | 'PAIR_ALREADY_CONFIRMED'
  | 'DEVICE_TOKEN_ISSUE_FAILED'
  | 'UNIT_REQUIRED'
  | 'UNIT_OUT_OF_SCOPE'
  | 'FORBIDDEN';
