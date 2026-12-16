import { z } from 'zod';
import { api } from '@/shared/lib/api';

/** Sự cố đang mở (VH-01) — chỉ ĐỌC ở GĐ2 để hiển thị khối "Sự cố đang mở"; quản trị đầy đủ ở GĐ4. */
export const incidentSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  deviceId: z.string(),
  deviceName: z.string(),
  type: z.enum(['CONNECTION_LOST', 'MISSING_RELEASE_AT_SCHEDULE']),
  status: z.enum(['OPEN', 'RESOLVED']),
  startedAt: z.string(),
  resolvedAt: z.string().nullable(),
  message: z.string(),
});
export type Incident = z.infer<typeof incidentSchema>;
export const incidentsResponseSchema = z.object({ incidents: z.array(incidentSchema) });

export async function fetchOpenIncidents(signal?: AbortSignal): Promise<Incident[]> {
  return incidentsResponseSchema.parse(await api.get<unknown>('/incidents?status=open', { signal })).incidents;
}

const schedulesSchema = z.object({
  schedules: z.array(
    z.object({
      id: z.string(),
      unitId: z.string(),
      name: z.string(),
      startMin: z.number(),
      endMin: z.number(),
      days: z.array(z.number()),
    }),
  ),
});
export type ScheduleSlotLite = z.infer<typeof schedulesSchema>['schedules'][number];

/** Khung lịch (chỉ đọc) — Dashboard đếm "lịch đang phát" bằng hàm thuần isSlotActiveAt theo múi giờ đơn vị. */
export async function fetchScheduleSlots(signal?: AbortSignal): Promise<ScheduleSlotLite[]> {
  return schedulesSchema.parse(await api.get<unknown>('/schedules', { signal })).schedules;
}
