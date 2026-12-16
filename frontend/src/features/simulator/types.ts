import { z } from 'zod';
const schedule = z.object({id:z.string(),unitId:z.string(),title:z.string(),scope:z.enum(['unit','device']),deviceId:z.string().nullable(),priority:z.enum(['LOW','MEDIUM','HIGH']),days:z.array(z.number()),startDate:z.string().nullable(),endDate:z.string().nullable(),startMin:z.number(),endMin:z.number(),playlistId:z.string(),enabled:z.boolean()});
const playlist = z.object({id:z.string(),unitId:z.string(),name:z.string(),items:z.array(z.object({mediaId:z.string(),media:z.object({id:z.string(),name:z.string(),type:z.enum(['IMAGE','VIDEO']),durationSec:z.number(),status:z.enum(['PENDING','PROCESSING','READY','FAILED']),expiryStartAt:z.string().nullable(),expiryEndAt:z.string().nullable()})}))});
export const simulatorResponseSchema=z.object({context:z.object({tz:z.string(),schedules:z.array(schedule),playlists:z.array(playlist),defaultContent:z.object({playlistId:z.string().nullable(),text:z.string().nullable()}),announcements:z.array(z.object({id:z.string(),unitId:z.string(),title:z.string(),deviceIds:z.array(z.string()),startAt:z.string(),endAt:z.string(),active:z.boolean()})).optional()}).nullable()});
export type SimulatorContext=z.infer<typeof simulatorResponseSchema>['context'];
export type Pattern='RED'|'GREEN'|'BLUE'|'GRID'|'CIRCLE'|'CORNERS';

export const pairingDemoSchema=z.object({sessions:z.array(z.object({id:z.string(),code:z.string(),name:z.string(),ip:z.string(),sdk:z.string()}))});
