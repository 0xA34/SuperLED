import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import * as RDialog from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { useSessionStore } from '@/shared/auth/session-store';
import { hasPermission } from '@/shared/auth/permissions';
import { api, setSessionExpiredHandler } from '@/shared/lib/api';
import { t } from '@/shared/i18n';
import { Topbar } from './Topbar';
import { Sidenav } from './Sidenav';
import { ThemeSync } from './ThemeToggle';
import { usePaletteStore } from './palette-store';
import { CommandPalette } from './CommandPalette';
import { Spinner } from '@/shared/ui/States';
import { toast } from '@/shared/ui/toast-store';
import { IconX } from '@/shared/ui/icons/status';
import { z } from 'zod';
import { CompanyFooter } from '@/shared/ui/CompanyFooter';

/** Đếm số Box đang chờ ghép (mã còn hiệu lực) cho badge trên menu — FE-02. */
function usePendingPairingCount(): number {
  const user = useSessionStore((s) => s.user);
  const canPair = !!user && hasPermission(user.role, 'devices.pair');
  const q = useQuery({
    queryKey: ['pairing', 'pending-count'],
    enabled: canPair,
    refetchInterval: 15_000,
    queryFn: async () => {
      const data = await api.get<unknown>('/pairing/pending');
      const parsed = z.object({ items: z.array(z.unknown()), count: z.number().optional() }).parse(data);
      return parsed.count ?? parsed.items.length;
    },
  });
  return q.data ?? 0;
}

export function AppShell() {
  const collapsed = useSessionStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useSessionStore((s) => s.toggleSidebar);
  const logout = useSessionStore((s) => s.logout);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const pendingCount = usePendingPairingCount();
  const setPaletteOpen = usePaletteStore((s) => s.setOpen);

  // Đóng drawer mobile khi đổi trang.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Phiên hết hạn (refresh thất bại) → về trang đăng nhập kèm thông báo.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      logout();
      toast.warn(t('auth.errors.sessionExpired'));
    });
    return () => setSessionExpiredHandler(null);
  }, [logout]);

  // Phím tắt mở Command Palette (Ctrl/Cmd+K).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPaletteOpen]);

  return (
    <div className="flex min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:border focus:border-accent-line focus:bg-surface-2 focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        {t('common.actions.skipToContent')}
      </a>
      <ThemeSync />
      <aside className="sticky top-0 hidden h-screen shrink-0 lg:block">
        <Sidenav collapsed={collapsed} onToggle={toggleSidebar} pendingPairingCount={pendingCount} />
      </aside>

      {/* Drawer điều hướng cho tablet/điện thoại */}
      <RDialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <RDialog.Portal>
          <RDialog.Overlay className="fixed inset-0 z-[var(--z-modal)] bg-[var(--scrim)] lg:hidden" />
          <RDialog.Content className="fixed inset-y-0 left-0 z-[var(--z-modal)] w-[var(--sidenav-w)] focus:outline-none lg:hidden" aria-label="Điều hướng">
            <RDialog.Title className="sr-only">Điều hướng chính</RDialog.Title>
            <Sidenav collapsed={false} mobile onNavigate={() => setMobileOpen(false)} pendingPairingCount={pendingCount} />
            <RDialog.Close asChild>
              <button
                type="button"
                aria-label={t('common.actions.closeMenu')}
                className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink"
              >
                <IconX width={14} height={14} />
              </button>
            </RDialog.Close>
          </RDialog.Content>
        </RDialog.Portal>
      </RDialog.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileOpen(true)} />
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          <Suspense fallback={<div className="flex items-center justify-center py-24"><Spinner /></div>}>
            <Outlet />
          </Suspense>
        </main>
        <CompanyFooter />
      </div>
      <CommandPalette />
    </div>
  );
}
