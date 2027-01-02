import { z } from 'zod';
import { api } from '@/shared/lib/api';
import { MOCK_ENABLED } from '@/shared/config/mock';
import type { ScheduleRule } from '@/shared/schedule-engine';
import type { PlaylistLike } from '@/shared/lib/schedule-adapt';

/** Sự cố đang mở (VH-01) — chỉ ĐỌC ở GĐ2 để hiển thị khối "Sự cố đang mở"; quản trị đầy đủ ở GĐ4. */
export const incidentSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  deviceId: z.string(),
  deviceName: z.string(),
  type: z.enum(['DISCONNECTED', 'MISSING_CONTENT']),
  status: z.enum(['OPEN', 'RESOLVED']),
  startedAt: z.string(),
  branchName: z.string(),
  lastReportAt: z.string().nullable(),
  detail: z.string(),
});
export type Incident = z.infer<typeof incidentSchema>;
export const incidentsResponseSchema = z.object({ incidents: z.array(incidentSchema) });

export async function fetchOpenIncidents(signal?: AbortSignal): Promise<Incident[]> {
  return incidentsResponseSchema.parse(await api.get<unknown>('/incidents?status=open', { signal })).incidents;
}

/* ------------------------------------------------------------------ */
/* GĐ3 · C5 — Lịch phát + nội dung mặc định + playlist cho engine      */
/* ------------------------------------------------------------------ */

const scheduleRuleSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  scope: z.enum(['device', 'unit', 'group']),
  groupId: z.string().optional(),
  groupName: z.string().optional(),
  groupDeviceIds: z.array(z.string()).optional(),
  deviceId: z.string().nullable(),
  title: z.string(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  days: z.array(z.number()),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  startMin: z.number(),
  endMin: z.number(),
  playlistId: z.string(),
  enabled: z.boolean(),
});

const defaultContentEntrySchema = z.object({
  playlistId: z.string().nullable(),
  text: z.string().nullable(),
  updatedAt: z.string(),
});

const schedulesResponseSchema = z.object({
  schedules: z.array(scheduleRuleSchema),
  defaultContent: z.record(defaultContentEntrySchema),
});

export interface ScheduleDefaultsResult {
  schedules: ScheduleRule[];
  defaults: Map<string, { playlistId: string | null; text: string | null }>;
}

/** Lịch phát (đủ trường nghiệp vụ cho engine) + nội dung mặc định theo đơn vị. */
export async function fetchSchedulesAndDefaults(signal?: AbortSignal): Promise<ScheduleDefaultsResult> {
  const parsed = schedulesResponseSchema.parse(await api.get<unknown>(MOCK_ENABLED ? '/schedules' : '/schedules?live=1', { signal }));
  const defaults = new Map<string, { playlistId: string | null; text: string | null }>();
  for (const [unitId, entry] of Object.entries(parsed.defaultContent)) {
    defaults.set(unitId, { playlistId: entry.playlistId, text: entry.text });
  }
  return { schedules: parsed.schedules as ScheduleRule[], defaults };
}

const dashboardPlaylistSchema = z.object({
  playlists: z.array(
    z.object({
      id: z.string(),
      unitId: z.string(),
      name: z.string(),
      items: z.array(z.object({ mediaId: z.string(), position: z.number(), imageDurationSec: z.number().nullable() })),
    }),
  ),
});

export type DashboardPlaylistDto = z.infer<typeof dashboardPlaylistSchema>['playlists'][number];

export async function fetchDashboardPlaylists(signal?: AbortSignal): Promise<DashboardPlaylistDto[]> {
  return dashboardPlaylistSchema.parse(await api.get<unknown>(MOCK_ENABLED ? '/playlists' : '/playlists?live=1', { signal })).playlists;
}

/** Re-export kiểu playlist cho feature Dashboard. */
export type { PlaylistLike };
