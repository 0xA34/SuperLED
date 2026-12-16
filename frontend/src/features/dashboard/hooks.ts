import { useQuery } from '@tanstack/react-query';
import { fetchDashboardPlaylists, fetchOpenIncidents, fetchSchedulesAndDefaults } from './api';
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

/** Lịch phát + nội dung mặc định cho engine chọn nội dung (C5). */
export function useSchedulesForEngineQuery() {
  return useQuery({
    queryKey: ['schedules', 'engine'],
    queryFn: ({ signal }) => fetchSchedulesAndDefaults(signal),
    refetchInterval: 30_000,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });
}

/** Playlist (kèm mediaId) để engine tính nội dung phát. */
export function useDashboardPlaylistsQuery() {
  return useQuery({
    queryKey: ['playlists', 'dashboard'],
    queryFn: ({ signal }) => fetchDashboardPlaylists(signal),
    refetchInterval: 30_000,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });
}
