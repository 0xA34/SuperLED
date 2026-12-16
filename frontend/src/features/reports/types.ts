import { z } from 'zod';
export const playRecordSchema=z.object({playId:z.string().min(1),deviceId:z.string().min(1),unitId:z.string().min(1),mediaId:z.string().min(1),campaign:z.string().nullable(),scheduleVersion:z.number().int().nullable(),startedAt:z.string().datetime(),durationSec:z.number().nonnegative(),result:z.enum(['COMPLETED','INTERRUPTED','ERROR','UNKNOWN']),receivedAt:z.string().datetime(),source:z.literal('ANDROID_PLAYER')});
export const playsSchema=z.object({plays:z.array(playRecordSchema)});
export type PlayRecord=z.infer<typeof playRecordSchema>;
