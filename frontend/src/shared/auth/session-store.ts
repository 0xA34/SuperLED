/**
 * Zustand chỉ giữ state phiên đăng nhập + state UI (theme, sidebar, phạm vi đơn vị đang chọn).
 * Dữ liệu server thuộc TanStack Query, KHÔNG nằm ở đây.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser } from './permissions';

export type ThemeMode = 'dark' | 'light' | 'system';

interface SessionState {
  user: AuthUser | null;
  /** Unit id đang chọn ở ScopePicker (null = theo tài khoản). */
  scopeUnitId: string | null;
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  setUser: (user: AuthUser | null) => void;
  setScopeUnitId: (unitId: string | null) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleSidebar: () => void;
  logout: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      user: null,
      scopeUnitId: null,
      theme: 'dark',
      sidebarCollapsed: false,
      setUser: (user) => set({ user }),
      setScopeUnitId: (unitId) => set({ scopeUnitId: unitId }),
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      logout: () => set({ user: null, scopeUnitId: null }),
    }),
    {
      name: 'led-ui',
      partialize: (s) => ({ user: s.user, scopeUnitId: s.scopeUnitId, theme: s.theme, sidebarCollapsed: s.sidebarCollapsed }),
    },
  ),
);

/** Khôi phục user sau khi persist rehydrate (gọi một lần lúc khởi động). */
export function getPersistedUser(): AuthUser | null {
  return useSessionStore.getState().user;
}
