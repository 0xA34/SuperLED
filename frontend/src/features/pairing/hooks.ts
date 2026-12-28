import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { confirmPairing, fetchPendingPairings, lookupPairingCode } from './api';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import { backendApiRequest } from '@/shared/lib/api';
import { MOCK_ENABLED } from '@/shared/config/mock';

export function useBackendPendingCount(enabled = true) {
  return useQuery({ queryKey: ['pairing', 'backend-count'], enabled: enabled && !MOCK_ENABLED,
    queryFn: ({ signal }) => backendApiRequest<{ count: number }>('/pair/pending', { signal }), refetchInterval: 5000 });
}

/** Hàng chờ ghép tự làm mới mỗi 4 giây (mã hết hạn 5 phút nên cần đồng bộ nhanh). */
export function usePendingPairingsQuery(enabled = true) {
  return useQuery({
    queryKey: ['pairing', 'pending'],
    queryFn: ({ signal }) => fetchPendingPairings(signal),
    enabled,
    refetchInterval: 4_000,
    staleTime: 0,
    placeholderData: (prev) => prev,
  });
}

export function usePairingLookupMutation() {
  return useMutation({ mutationFn: (code: string) => lookupPairingCode(code) });
}

export function usePairingConfirmMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, unitId }: { sessionId: string; unitId: string }) => confirmPairing(sessionId, unitId),
    onSuccess: (res) => {
      toast.ok(t('pairing.success.title'), t('pairing.success.message', { name: res.device.name, unit: res.unitName }));
      void qc.invalidateQueries({ queryKey: ['pairing'] });
      void qc.invalidateQueries({ queryKey: ['devices'] });
    },
  });
}
