import { z } from 'zod';

const deviceErrorSchema = z
  .object({
    code: z.string(),
    message: z.string(),
    at: z.string(),
    version: z.number().nullable().optional(),
  })
  .nullable();

const playbackSchema = z
  .object({
    contentName: z.string(),
    playlistName: z.string(),
    source: z.enum(['schedule', 'announcement', 'default', 'idle']),
    version: z.number().nullable(),
    reportedAt: z.string(),
  })
  .nullable();

/** Thiết bị trả từ API (FE-02 · BE-06). Nguồn kiểu duy nhất cho feature devices. */
export const deviceSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  hardwareId: z.string(),
  name: z.string(),
  model: z.string(),
  ipAddress: z.string(),
  androidSdk: z.string(),
  screenResolution: z.string(),
  isRevoked: z.boolean(),
  revokedAt: z.string().nullable(),
  isOnline: z.boolean(),
  simNetworkUp: z.boolean().optional(),
  waitingDownloadWindow: z.boolean().optional(),
  lastSeen: z.string().nullable(),
  releaseDeliveredVersion: z.number().nullable(),
  releaseReceivedVersion: z.number().nullable(),
  releaseActiveVersion: z.number().nullable(),
  lastError: deviceErrorSchema,
  freeBytes: z.number().nullable(),
  totalBytes: z.number().nullable(),
  currentPlayback: playbackSchema,
  createdAt: z.string(),
});
export type DeviceDto = z.infer<typeof deviceSchema>;

export const devicesResponseSchema = z.object({ devices: z.array(deviceSchema) });
export const deviceResponseSchema = z.object({ device: deviceSchema });

export const deviceEventSchema = z.object({
  id: z.string(),
  deviceId: z.string(),
  at: z.string(),
  type: z.enum(['HEARTBEAT', 'ONLINE', 'OFFLINE', 'SYNC_OK', 'SYNC_FAIL', 'REVOKED', 'PAIRED', 'PLAYBACK']),
  message: z.string().optional(),
  version: z.number().nullable().optional(),
});
export type DeviceEventDto = z.infer<typeof deviceEventSchema>;
export const deviceEventsResponseSchema = z.object({ events: z.array(deviceEventSchema) });
