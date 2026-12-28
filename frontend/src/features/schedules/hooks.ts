import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createSchedule,
  deleteSchedule,
  fetchSchedules,
  updateDefaultContent,
  updateSchedule,
} from './api';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import type { ScheduleFormValues } from './types';
import { invalidateBackendPlans } from '@/shared/lib/plan-queries';
import { ApiError } from '@/shared/lib/api';

export function useSchedulesQuery() {
  return useQuery({
    queryKey: ['schedules', 'list'],
    queryFn: ({ signal }) => fetchSchedules(signal),
    staleTime: 10_000,
    placeholderData: (prev) => prev,
  });
}

export function useCreateScheduleMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ScheduleFormValues) => createSchedule(input),
    onSuccess: () => {
      toast.ok(t('schedules.toast.scheduleCreated'));
      invalidateBackendPlans(qc);
      void qc.invalidateQueries({ queryKey: ['schedules'] });
      void qc.invalidateQueries({ queryKey: ['releases'] });
    },
    onError: (err: Error) => { toast.error(t('schedules.form.saveFailed'), err.message); if (err instanceof ApiError && err.status === 409) invalidateBackendPlans(qc); },
  });
}

export function useUpdateScheduleMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ scheduleId, input }: { scheduleId: string; input: ScheduleFormValues }) => updateSchedule(scheduleId, input),
    onSuccess: () => {
      toast.ok(t('schedules.toast.scheduleUpdated'));
      invalidateBackendPlans(qc);
      void qc.invalidateQueries({ queryKey: ['schedules'] });
      void qc.invalidateQueries({ queryKey: ['releases'] });
    },
    onError: (err: Error) => { toast.error(t('schedules.form.saveFailed'), err.message); if (err instanceof ApiError && err.status === 409) invalidateBackendPlans(qc); },
  });
}

export function useDeleteScheduleMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scheduleId: string) => deleteSchedule(scheduleId),
    onSuccess: () => {
      toast.ok(t('schedules.toast.scheduleDeleted'));
      invalidateBackendPlans(qc);
      void qc.invalidateQueries({ queryKey: ['schedules'] });
      void qc.invalidateQueries({ queryKey: ['releases'] });
    },
    onError: (err: Error) => toast.error(t('schedules.form.saveFailed'), err.message),
  });
}

export function useDefaultContentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ unitId, playlistId, text }: { unitId: string; playlistId: string | null; text: string | null }) =>
      updateDefaultContent(unitId, { playlistId, text }),
    onSuccess: () => {
      toast.ok(t('schedules.defaultContent.saved'));
      invalidateBackendPlans(qc);
      void qc.invalidateQueries({ queryKey: ['schedules'] });
      void qc.invalidateQueries({ queryKey: ['releases'] });
    },
    onError: (err: Error) => toast.error(t('schedules.defaultContent.saveFailed'), err.message),
  });
}
