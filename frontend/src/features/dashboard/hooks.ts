import { useQuery } from '@tanstack/react-query';
import { fetchOpenIncidents, fetchScheduleSlots } from './api';
import { DEVICE_SCAN_INTERVAL_MS } from '@/shared/config/realtime';

/** Sự cố đang mở — tự làm mới cùng nhịp quét thiết bị để khối sự cố không lệch trạng thái Online/Offline. */
export function useOpenIncidentsQuery() {
  return useQuery({
    queryKey: ['incidents', 'open'],
    queryFn: ({ signal }) => fetchOpenIncidents(signal),
    refetchInterval: DEVICE_SCAN_INTERVAL_MS,
    staleTime: 0,
    placeholderData: (prev) => prev,
  });
}

export function useScheduleSlotsQuery() {
  return useQuery({
    queryKey: ['schedules', 'slots'],
    queryFn: ({ signal }) => fetchScheduleSlots(signal),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}
