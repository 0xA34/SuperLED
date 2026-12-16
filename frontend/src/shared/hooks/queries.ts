import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '@/shared/lib/api';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';

/** Zod schema dùng chung cho vài trường hay lặp. */
export const isoDateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD');
export const hhmmString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ phải có dạng HH:mm');

/** Helper mutation có toast lỗi thống nhất (message từ ApiError). */
export function useToastMutation<TData, TVars>(
  fn: (vars: TVars) => Promise<TData>,
  opts: { onSuccess?: (data: TData) => void; successMessage?: string; silentError?: boolean } = {},
) {
  const qc = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn: fn,
    onSuccess: (data) => {
      if (opts.successMessage) toast.ok(opts.successMessage);
      opts.onSuccess?.(data);
      void qc.invalidateQueries();
    },
    onError: (err) => {
      if (!opts.silentError) toast.error(t('toast.error'), err.message);
    },
  });
}

export { api };
