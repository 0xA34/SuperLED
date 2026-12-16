import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/lib/api';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import type { ReleaseDetail, ReleaseUnit } from './types';
export type ReleaseAction = 'submit' | 'approve' | 'reject' | 'publish';
export function useReleasesQuery() {
  return useQuery({ queryKey: ['releases', 'list'], queryFn: ({ signal }) => api.get<{ units: ReleaseUnit[] }>('/releases', { signal }) });
}
export function useReleaseDetail(unitId: string | null, historyPage = 1) {
  return useQuery({ queryKey: ['releases', 'detail', unitId, historyPage], queryFn: ({ signal }) => api.get<ReleaseDetail>(`/releases/unit/${encodeURIComponent(unitId!)}?historyPage=${historyPage}`, { signal }), enabled: Boolean(unitId), refetchInterval: 2000 });
}
export function useReleaseAction(unitId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ action, reason }: { action: ReleaseAction; reason?: string }) => api.post<ReleaseDetail>(`/releases/unit/${encodeURIComponent(unitId!)}/${action}`, reason ? { reason } : {}),
    onSuccess: (_data, vars) => { toast.ok(t(`releases.toast.${{ submit: 'submitted', approve: 'approved', reject: 'rejected', publish: 'published' }[vars.action]}`)); },
    onError: (error: Error) => toast.error(t('releases.toast.failedTitle'), error.message),
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['releases'] }); void qc.invalidateQueries({ queryKey: ['devices'] }); },
  });
}

export function useDeliverySimulator() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ deviceId, mode }: { deviceId: string; mode: 'retry' | 'off' | 'CHECKSUM_MISMATCH' | 'MISSING_FILE' }) => api.post(`/releases/sim/${encodeURIComponent(deviceId)}`, { mode }),
    onSuccess: () => { toast.ok('Đã cập nhật mô phỏng Box'); void qc.invalidateQueries({ queryKey: ['releases'] }); },
    onError: (e: Error) => toast.error('Không cập nhật được mô phỏng', e.message),
  });
}
