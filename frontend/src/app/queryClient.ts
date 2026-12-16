import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/shared/lib/api';

/** Không retry với lỗi 4xx (trừ 429); retry 1 lần với lỗi mạng/5xx. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403 || error.status === 404) return false;
    if (error.status === 429) return false;
    return failureCount < 1 && error.status >= 500;
  }
  return failureCount < 1;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: shouldRetry },
    mutations: { retry: false },
  },
});
