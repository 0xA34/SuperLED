import { api } from '@/shared/lib/api';
import {
  defaultContentMutationSchema,
  scheduleDeleteSchema,
  scheduleMutationSchema,
  schedulesResponseSchema,
  type DefaultContentDto,
  type ScheduleDto,
  type ScheduleFormValues,
} from './types';

export interface SchedulesResult {
  schedules: ScheduleDto[];
  defaultContent: Record<string, DefaultContentDto>;
}

/** BE-09 — danh sách lịch trong phạm vi đọc + nội dung mặc định theo đơn vị. */
export async function fetchSchedules(signal?: AbortSignal): Promise<SchedulesResult> {
  return schedulesResponseSchema.parse(await api.get<unknown>('/schedules', { signal }));
}

export async function createSchedule(input: ScheduleFormValues): Promise<ScheduleDto> {
  return scheduleMutationSchema.parse(await api.post<unknown>('/schedules', input)).schedule;
}

export async function updateSchedule(scheduleId: string, input: ScheduleFormValues): Promise<ScheduleDto> {
  return scheduleMutationSchema.parse(await api.patch<unknown>(`/schedules/${encodeURIComponent(scheduleId)}`, input)).schedule;
}

export async function deleteSchedule(scheduleId: string): Promise<{ deleted: boolean }> {
  return scheduleDeleteSchema.parse(await api.delete<unknown>(`/schedules/${encodeURIComponent(scheduleId)}`));
}

export async function updateDefaultContent(
  unitId: string,
  payload: { playlistId: string | null; text: string | null },
): Promise<DefaultContentDto> {
  return defaultContentMutationSchema.parse(
    await api.put<unknown>(`/units/${encodeURIComponent(unitId)}/default-content`, payload),
  ).defaultContent;
}
