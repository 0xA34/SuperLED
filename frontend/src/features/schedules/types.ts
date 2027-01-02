import { z } from 'zod';

/** BE-09 · FE-04 — lịch phát (nguồn kiểu duy nhất cho feature schedules). */
export const scheduleSchema = z.object({
  revision: z.number().int().nonnegative().optional(),
  campaign: z.string().nullable().optional(),
  id: z.string(),
  unitId: z.string(),
  title: z.string(),
  scope: z.enum(['device', 'unit', 'group']),
  groupId: z.string().optional(),
  groupName: z.string().optional(),
  groupDeviceIds: z.array(z.string()).optional(),
  deviceId: z.string().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  days: z.array(z.number()),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  startMin: z.number(),
  endMin: z.number(),
  playlistId: z.string(),
  enabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ScheduleDto = z.infer<typeof scheduleSchema>;

export const defaultContentEntrySchema = z.object({
  playlistId: z.string().nullable(),
  text: z.string().nullable(),
  updatedAt: z.string(),
});
export type DefaultContentDto = z.infer<typeof defaultContentEntrySchema>;

export const schedulesResponseSchema = z.object({
  schedules: z.array(scheduleSchema),
  defaultContent: z.record(defaultContentEntrySchema),
});

export const scheduleMutationSchema = z.object({ schedule: scheduleSchema });
export const scheduleDeleteSchema = z.object({ deleted: z.boolean() });
export const defaultContentMutationSchema = z.object({ defaultContent: defaultContentEntrySchema });

export interface ScheduleFormValues {
  revision?: number;
  campaign?: string | null;
  unitId: string;
  title: string;
  scope: 'device' | 'unit' | 'group';
  groupId?: string;
  groupDeviceIds?: string[];
  deviceId: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  days: number[];
  startDate: string | null;
  endDate: string | null;
  startMin: number;
  endMin: number;
  playlistId: string;
  enabled: boolean;
}
