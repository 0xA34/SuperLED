import { useSessionStore } from '@/shared/auth/session-store';
import { hasPermission } from '@/shared/auth/permissions';
import { useScope } from '@/shared/hooks/useUnits';
import { NAV_SECTIONS, type NavItem } from '../navigation';

export interface VisibleNavItem extends NavItem {
  pendingPairingCount?: number;
}

/** Ẩn mục theo quyền VÀ theo cờ tính năng của đơn vị (SRS 1.2: tính năng tắt thì không hiện trong menu). */
export function useVisibleNav(): { sections: { id: string; labelKey: NavItem['labelKey']; items: VisibleNavItem[] }[] } {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  if (!user) return { sections: [] };
  const sections = NAV_SECTIONS.map((sec) => ({
    id: sec.id,
    labelKey: sec.labelKey,
    items: sec.items.filter((item) => {
      if (!hasPermission(user.role, item.permission)) return false;
      if (item.feature && !scope.features[item.feature]) return false;
      return true;
    }),
  })).filter((s) => s.items.length > 0);
  return { sections };
}
