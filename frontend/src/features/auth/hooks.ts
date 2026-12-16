import { useCallback } from 'react';
import { useSessionStore } from '@/shared/auth/session-store';
import { writeStoredSession } from '@/shared/lib/api';

/** Đăng xuất cục bộ: xóa session store + token đã lưu. Dữ liệu TanStack Query được xóa ở AppShell. */
export function useLogout(): () => void {
  const logout = useSessionStore((s) => s.logout);
  return useCallback(() => {
    writeStoredSession(null);
    logout();
  }, [logout]);
}
