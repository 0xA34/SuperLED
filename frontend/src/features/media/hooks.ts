import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteMedia, fetchMedia, fetchMediaPage, fetchMediaDetail, updateMediaExpiry, uploadMedia, type MediaListResult } from './api';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import type { MediaDto } from './types';
import { invalidateBackendPlans } from '@/shared/lib/plan-queries';

function hasActiveJobs(data: MediaListResult | undefined): boolean {
  if (!data) return false;
  return data.jobs.length > 0 || data.media.some((m) => m.status === 'PENDING' || m.status === 'PROCESSING');
}

/** FE-03 — danh sách media; tự làm mới nhanh khi còn tệp đang xử lý (poll tiến trình FFmpeg mô phỏng). */
export function useMediaQuery() {
  return useQuery({
    queryKey: ['media'],
    queryFn: ({ signal }) => fetchMedia(signal),
    refetchInterval: (query) => (hasActiveJobs(query.state.data) ? 650 : 20_000),
    staleTime: 0,
    placeholderData: (prev) => prev,
  });
}

export function useMediaDetailQuery(mediaId: string | null) {
  return useQuery({
    queryKey: ['media', 'detail', mediaId],
    queryFn: () => fetchMediaDetail(mediaId as string),
    enabled: Boolean(mediaId),
    staleTime: 5_000,
  });
}

/** Tải MỘT tệp — để mỗi tệp có tiến trình/kết quả độc lập (FE-03). */
export function useUploadOneMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, unitId, folder, tags }: { file: File; unitId: string; folder: string; tags: string[] }) =>
      uploadMedia([file], { unitId, folder, tags }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['media'] });
    },
  });
}

/** VH-04 — lưu hạn sử dụng; cờ contentExpiry được server kiểm tra lại. */
export function useUpdateExpiryMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ mediaId, startAt, endAt }: { mediaId: string; startAt: string | null; endAt: string | null }) =>
      updateMediaExpiry(mediaId, startAt, endAt),
    onSuccess: () => {
      toast.ok(t('media.detail.expiry.saved'));
      invalidateBackendPlans(qc);
      void qc.invalidateQueries({ queryKey: ['media'] });
    },
    onError: (err: Error) => toast.error(t('toast.error'), err.message),
  });
}

export function useDeleteMediaMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (mediaId: string) => deleteMedia(mediaId),
    onSuccess: (res) => {
      invalidateBackendPlans(qc);
      if (res.physicalDeleteDelayed) toast.warn(t('media.delete.success'), t('media.delete.successDelayed'));
      else toast.ok(t('media.delete.success'));
      void qc.invalidateQueries({ queryKey: ['media'] });
      void qc.invalidateQueries({ queryKey: ['media', 'detail'] });
    },
    onError: (err: Error) => toast.error(t('media.delete.failedTitle'), err.message),
  });
}

/** Có thể chọn media vào playlist/bản phát hành? Chỉ tệp READY (BE-07/09); còn lại khóa + lý do. */
export function selectableReason(m: Pick<MediaDto, 'status'>): string | null {
  if (m.status === 'READY') return null;
  if (m.status === 'FAILED') return t('media.errors.lockedFailed');
  return t('media.errors.lockedProcessing');
}

/** FE-03: truy vấn theo trang; công việc xử lý ở trang khác vẫn giữ nhịp poll. */
export function useMediaPage(args:Parameters<typeof fetchMediaPage>[0],enabled:boolean) {
 return useQuery({queryKey:['media','page',args],queryFn:({signal})=>fetchMediaPage(args,signal),enabled,refetchInterval:(query)=>query.state.data?.activeJobs?650:20_000});
}
