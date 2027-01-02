import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchDevice, fetchDeviceEvents, fetchDevices, revokeDevice, simSetDeviceNetwork } from './api';
import { DEVICE_SCAN_INTERVAL_MS } from '@/shared/config/realtime';
import { invalidateBackendPlans } from '@/shared/lib/plan-queries';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';

/**
 * Danh sách thiết bị tự làm mới mỗi DEVICE_SCAN_INTERVAL_MS (5 giây) → khi Box ngừng heartbeat,
 * giao diện đổi Offline trong ≤ 40 giây (SLA BE-06, mục 5.2). Server tính lại isOnline từ last_seen mỗi lần trả.
 */
export function useDevicesQuery() {
  return useQuery({
    queryKey: ['devices'],
    queryFn: ({ signal }) => fetchDevices(signal),
    refetchInterval: DEVICE_SCAN_INTERVAL_MS,
    staleTime: 0,
    placeholderData: (prev) => prev,
  });
}

export function useDeviceQuery(deviceId: string | null) {
  return useQuery({
    queryKey: ['devices', 'detail', deviceId],
    queryFn: ({ signal }) => fetchDevice(deviceId as string, signal),
    enabled: Boolean(deviceId),
    refetchInterval: DEVICE_SCAN_INTERVAL_MS,
    staleTime: 0,
    placeholderData: (prev) => prev,
  });
}

export function useDeviceEventsQuery(deviceId: string | null) {
  return useQuery({
    queryKey: ['devices', 'events', deviceId],
    queryFn: () => fetchDeviceEvents(deviceId as string),
    enabled: Boolean(deviceId),
    staleTime: 10_000,
  });
}

/** BE-06 · SRS 3.1 — thu hồi thiết bị; sau khi thành công, làm mới danh sách + hàng chờ ghép. */
export function useRevokeDeviceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (deviceId: string) => revokeDevice(deviceId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['screen-groups'] });
      invalidateBackendPlans(qc);
      toast.ok(t('devices.revoke.success'), t('devices.revoke.pendingNote'));
      void qc.invalidateQueries({ queryKey: ['devices'] });
      void qc.invalidateQueries({ queryKey: ['pairing'] });
    },
    onError: (err: Error) => toast.error(t('toast.error'), err.message),
  });
}

/** [MOCK ONLY] Bật/tắt mạng Box — chỉ hiện trong môi trường phát triển. */
export function useSimNetworkMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ deviceId, up }: { deviceId: string; up: boolean }) => simSetDeviceNetwork(deviceId, up),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['devices'] });
    },
    onError: (err: Error) => toast.error(t('toast.error'), err.message),
  });
}
