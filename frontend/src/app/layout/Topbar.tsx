import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { useLogout } from '@/features/auth/hooks';
import { logoutRequest } from '@/features/auth/api';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { Button, IconButton } from '@/shared/ui/Button';
import { DropdownMenu, DropdownTrigger, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator } from '@/shared/ui/dropdown';
import { IconChevronDown, IconChevronRight } from '@/shared/ui/icons/actions';
import { IconSearch } from '@/shared/ui/icons/nav';
import { IconCheck, IconInfo } from '@/shared/ui/icons/status';
import { IconLogout, IconUser } from '@/shared/ui/icons/actions';
import { type ScopeNode } from '@/shared/lib/scope';
import { usePaletteStore } from './palette-store';
import { ThemeToggle } from './ThemeToggle';
import { DevSwitcher } from './DevSwitcher';

/** Nút mở Command Palette ở thanh trên cùng (Ctrl/Cmd+K). */
function PaletteTrigger() {
  const setOpen = usePaletteStore((s) => s.setOpen);
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="hidden h-8 w-56 items-center gap-2 rounded-md border border-line bg-inset px-2.5 text-xs text-ink-3 transition-colors hover:border-line-strong hover:text-ink-2 md:flex lg:w-72"
      aria-label={t('nav.commandPalette')}
    >
      <IconSearch width={14} height={14} />
      <span className="flex-1 text-left">{t('nav.commandPalette')}</span>
      <kbd>{t('nav.commandPaletteHint')}</kbd>
    </button>
  );
}

/** Bộ chọn phạm vi đơn vị — cây đơn vị; mọi dữ liệu lọc theo phạm vi này. */
export function ScopePicker() {
  const user = useSessionStore((s) => s.user);
  const scopeUnitId = useSessionStore((s) => s.scopeUnitId);
  const setScopeUnitId = useSessionStore((s) => s.setScopeUnitId);
  const scope = useScope(user);
  const [open, setOpen] = useState(false);
  const isSuper = user?.role === 'SUPER_ADMIN';
  const currentName = scope.scopeNode?.unit.name ?? (isSuper ? t('scope.allSystem') : scope.scopeLabel || t('scope.label'));

  const flat = useMemo(() => {
    const out: ScopeNode[] = [];
    const walk = (n: ScopeNode): void => {
      out.push(n);
      n.children.forEach(walk);
    };
    scope.scopeTree.forEach(walk);
    return out;
  }, [scope.scopeTree]);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownTrigger asChild>
        <button
          type="button"
          aria-label={t('scope.selectTitle')}
          className="flex h-8 min-w-0 max-w-64 items-center gap-2 rounded-md border border-line bg-surface-2 px-2.5 text-xs text-ink transition-colors hover:border-line-strong"
        >
          <span className="label-caps shrink-0 !text-2xs">{t('scope.label')}</span>
          <span className="truncate-1 font-medium">{currentName}</span>
          <IconChevronDown width={13} height={13} className="shrink-0 text-ink-3" />
        </button>
      </DropdownTrigger>
      <DropdownContent align="start" className="w-80 max-w-[92vw] p-0">
        <div className="border-b border-line px-3 py-2">
          <p className="text-xs font-semibold text-ink">{t('scope.selectTitle')}</p>
          <p className="mt-0.5 text-2xs text-ink-3">{t('scope.timezone', { tz: scope.timezone })}</p>
        </div>
        <div className="max-h-80 overflow-y-auto p-1" role="tree" aria-label={t('scope.selectTitle')}>
          {isSuper ? (
            <button
              type="button"
              role="treeitem"
              aria-selected={scopeUnitId === null}
              onClick={() => {
                setScopeUnitId(null);
                setOpen(false);
              }}
              className={cx(
                'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-surface-3',
                scopeUnitId === null ? 'text-accent-text' : 'text-ink',
              )}
            >
              <span className="w-4 shrink-0">{scopeUnitId === null ? <IconCheck width={13} height={13} /> : null}</span>
              <span className="font-medium">{t('scope.allSystem')}</span>
            </button>
          ) : null}
          {flat.map((node) => {
            const selected = scopeUnitId === node.unit.id && scopeUnitId !== null;
            return (
              <button
                key={node.unit.id}
                type="button"
                role="treeitem"
                aria-selected={selected}
                onClick={() => {
                  setScopeUnitId(node.unit.id);
                  setOpen(false);
                }}
                className={cx(
                  'flex w-full items-center gap-2 rounded-sm py-1.5 pr-2 text-left text-sm hover:bg-surface-3',
                  selected ? 'text-accent-text' : 'text-ink',
                )}
                style={{ paddingLeft: 8 + node.depth * 16 }}
              >
                <span className="w-4 shrink-0">{selected ? <IconCheck width={13} height={13} /> : node.depth > 0 ? <span className="text-ink-3">·</span> : null}</span>
                <span className="min-w-0 flex-1">
                  <span className="truncate-1 block">{node.unit.name}</span>
                  <span className="block font-mono text-2xs text-ink-3">{node.unit.code}</span>
                </span>
                {node.readable && !node.writable ? <span className="rounded-xs bg-idle-bg px-1 text-2xs text-idle-fg">{t('scope.readOnlyBadge')}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="border-t border-line px-3 py-2 text-2xs leading-relaxed text-ink-3">
          <span className="inline-flex items-start gap-1.5">
            <IconInfo width={12} height={12} className="mt-0.5 shrink-0" />
            {t('scope.current', { name: currentName })}
          </span>
        </div>
      </DropdownContent>
    </DropdownMenu>
  );
}

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const user = useSessionStore((s) => s.user);
  const logoutMutation = useLogout();
  const navigate = useNavigate();
  if (!user) return null;

  const onLogout = async (): Promise<void> => {
    await logoutRequest();
    logoutMutation();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-[var(--z-nav)] flex h-[var(--topbar-h)] items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <IconButton label={t('nav.mobileMenu')} variant="ghost" size="sm" className="lg:hidden" onClick={onOpenMobileNav}>
        <IconChevronRight />
      </IconButton>
      <ScopePicker />
      <div className="flex-1" />
      <PaletteTrigger />
      {import.meta.env.DEV ? <DevSwitcher /> : null}
      <ThemeToggle />
      <DropdownMenu>
        <DropdownTrigger asChild>
          <button
            type="button"
            className="flex h-8 items-center gap-2 rounded-md border border-transparent px-1.5 text-left transition-colors hover:bg-surface-2"
            aria-label={t('nav.profile')}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-accent-text">
              <IconUser width={13} height={13} />
            </span>
            <span className="hidden min-w-0 leading-tight sm:block">
              <span className="block truncate text-xs font-medium text-ink">{user.fullName}</span>
              <span className="block text-2xs text-ink-3">{t(`roles.short.${user.role}`)}</span>
            </span>
            <IconChevronDown width={13} height={13} className="hidden text-ink-3 sm:block" />
          </button>
        </DropdownTrigger>
        <DropdownContent align="end" className="w-64">
          <DropdownLabel>{t('nav.profile')}</DropdownLabel>
          <div className="px-2.5 pb-2 pt-1">
            <p className="text-sm font-semibold text-ink">{user.fullName}</p>
            <p className="text-xs text-ink-3">{user.username}</p>
            <p className="mt-1 inline-flex rounded-xs border border-accent-line bg-accent-soft px-1.5 py-0.5 text-2xs font-medium text-accent-text">
              {t(`roles.${user.role}`)}
            </p>
          </div>
          <DropdownSeparator />
          <DropdownItem icon={<IconLogout />} danger onSelect={() => void onLogout()}>
            {t('nav.logout')}
          </DropdownItem>
        </DropdownContent>
      </DropdownMenu>
    </header>
  );
}

export { Button };
