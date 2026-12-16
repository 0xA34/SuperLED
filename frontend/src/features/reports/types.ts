import { z } from 'zod';
export const playRecordSchema=z.object({playId:z.string().min(1),deviceId:z.string().min(1),unitId:z.string().min(1),mediaId:z.string().min(1),campaign:z.string().nullable(),scheduleVersion:z.number().int().nullable(),startedAt:z.string().datetime(),durationSec:z.number().nonnegative(),result:z.enum(['COMPLETED','INTERRUPTED','ERROR','UNKNOWN']),receivedAt:z.string().datetime(),source:z.literal('ANDROID_PLAYER')});
export const playsSchema=z.object({plays:z.array(playRecordSchema),total:z.number().int().nonnegative(),page:z.number().int().positive(),pageSize:z.number().int().positive(),counts:z.object({COMPLETED:z.number(),INTERRUPTED:z.number(),ERROR:z.number(),UNKNOWN:z.number()}),sync:z.array(z.object({deviceId:z.string(),receivedAt:z.string()}))});
export type PlayFilters={page:number;sort:string;scope:string[];unit:string;device:string;media:string;campaign:string;from:string;to:string};
export type PlayRecord=z.infer<typeof playRecordSchema>;
