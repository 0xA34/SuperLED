import { MOCK_ENABLED } from '@/shared/config/mock';
import { NavLink, useLocation } from 'react-router-dom';
import type { NavItem } from '../navigation';
import { useVisibleNav } from './useVisibleNav';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { IconButton } from '@/shared/ui/Button';
import { Tooltip } from '@/shared/ui/Tooltip';
import { Icon, type IconName } from '@/shared/ui/icons';
import { IconPanelLeftClose, IconPanelLeftOpen } from '@/shared/ui/icons/actions';

export interface VisibleNavItem extends NavItem {
  pendingPairingCount?: number;
}

function NavItemLink({
  item,
  collapsed,
  onNavigate,
  pendingPairingCount,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
  pendingPairingCount?: number;
}) {
  const location = useLocation();
  const isActive = item.path === '/' ? location.pathname === '/' : location.pathname === item.path || (item.path !== '/devices' && location.pathname.startsWith(item.path + '/'));

  const link = (
    <NavLink
      to={item.path}
      onClick={onNavigate}
      end={item.path === '/'}
      aria-current={isActive ? 'page' : undefined}
      className={cx(
        'group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors duration-[var(--dur-1)]',
        isActive ? 'bg-accent-soft font-medium text-accent-text' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
        collapsed && 'justify-center px-0',
      )}
    >
      {isActive ? <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent" aria-hidden="true" /> : null}
      <Icon name={item.icon as IconName} width={16} height={16} className="shrink-0" />
      {!collapsed ? <span className="min-w-0 flex-1 truncate">{t(item.labelKey)}</span> : null}
      {!collapsed && item.badge === 'pendingPairing' && pendingPairingCount ? (
        <span className="rounded-full bg-accent px-1.5 text-2xs font-semibold leading-4 text-accent-ink tabular-nums" aria-label={t('nav.pendingPairingTitle')}>
          {pendingPairingCount}
        </span>
      ) : null}
    </NavLink>
  );
  if (collapsed) {
    return (
      <Tooltip content={t(item.labelKey)} side="right">
        {link}
      </Tooltip>
    );
  }
  return link;
}

export function Sidenav({
  collapsed,
  onToggle,
  onNavigate,
  pendingPairingCount,
  mobile = false,
}: {
  collapsed: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
  pendingPairingCount?: number;
  mobile?: boolean;
}) {
  const { sections } = useVisibleNav();
  const isCollapsed = collapsed && !mobile;
  return (
    <nav
      aria-label="Điều hướng chính"
      className={cx(
        'flex h-full flex-col border-r border-line bg-surface',
        isCollapsed ? 'w-[var(--sidenav-w-collapsed)]' : 'w-[var(--sidenav-w)]',
        'transition-[width] duration-[var(--dur-2)]',
      )}
    >
      <div className={cx('flex h-[var(--topbar-h)] shrink-0 items-center gap-2 border-b border-line px-3', isCollapsed && 'justify-center px-0')}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <rect x="3" y="3" width="5" height="5" rx="1" />
            <rect x="9.5" y="3" width="5" height="5" rx="1" opacity="0.8" />
            <rect x="16" y="3" width="5" height="5" rx="1" opacity="0.55" />
            <rect x="3" y="9.5" width="5" height="5" rx="1" opacity="0.8" />
            <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
            <rect x="16" y="9.5" width="5" height="5" rx="1" opacity="0.8" />
            <rect x="3" y="16" width="5" height="5" rx="1" opacity="0.55" />
            <rect x="9.5" y="16" width="5" height="5" rx="1" opacity="0.8" />
            <rect x="16" y="16" width="5" height="5" rx="1" />
          </svg>
        </span>
        {!isCollapsed ? (
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold tracking-tight text-ink">{t('app.name')}</span>
            {MOCK_ENABLED && <span className="block text-2xs text-ink-3">{t('app.demoBadge')}</span>}
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {sections.map((sec) => (
          <div key={sec.id} className="mb-4 last:mb-0">
            {!isCollapsed ? <p className="label-caps mb-1.5 px-2.5">{t(sec.labelKey)}</p> : <div className="mx-2 mb-2 h-px bg-[var(--border)]" aria-hidden="true" />}
            <div className="flex flex-col gap-0.5">
              {sec.items.map((item) => (
                <NavItemLink key={item.path} item={item} collapsed={isCollapsed} onNavigate={onNavigate} pendingPairingCount={item.badge === 'pendingPairing' ? pendingPairingCount : undefined} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {onToggle && !mobile ? (
        <div className="hidden shrink-0 border-t border-line p-2 lg:block">
          <IconButton
            label={collapsed ? t('nav.expand') : t('nav.collapse')}
            size="sm"
            onClick={onToggle}
            className="w-full !w-full"
          >
            {collapsed ? <IconPanelLeftOpen /> : <IconPanelLeftClose />}
          </IconButton>
        </div>
      ) : null}
    </nav>
  );
}
