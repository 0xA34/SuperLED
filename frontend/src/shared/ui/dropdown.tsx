import * as RDropdown from '@radix-ui/react-dropdown-menu';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';

export const DropdownMenu = RDropdown.Root;
export const DropdownTrigger = RDropdown.Trigger;

export function DropdownContent({ children, align = 'end', className }: { children: ReactNode; align?: 'start' | 'center' | 'end'; className?: string }) {
  return (
    <RDropdown.Portal>
      <RDropdown.Content
        align={align}
        sideOffset={6}
        collisionPadding={8}
        className={cx(
          'z-[95] min-w-48 rounded-md border border-line bg-surface-2 p-1 shadow-pop',
          'data-[state=open]:animate-[fadeIn_var(--dur-1)_var(--ease)] focus:outline-none',
          className,
        )}
      >
        {children}
      </RDropdown.Content>
    </RDropdown.Portal>
  );
}

export function DropdownItem({
  children,
  onSelect,
  icon,
  danger = false,
  disabled = false,
  hint,
}: {
  children: ReactNode;
  onSelect?: () => void;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <RDropdown.Item
      disabled={disabled}
      title={hint}
      onSelect={onSelect}
      className={cx(
        'flex cursor-pointer select-none items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm outline-none',
        'data-[highlighted]:bg-surface-3 focus-visible:bg-surface-3',
        danger ? 'text-danger-fg' : 'text-ink',
        disabled && 'cursor-not-allowed opacity-45',
      )}
    >
      {icon ? <span className="shrink-0 text-ink-3">{icon}</span> : null}
      <span className="min-w-0 flex-1">{children}</span>
    </RDropdown.Item>
  );
}

export function DropdownLabel({ children }: { children: ReactNode }) {
  return <RDropdown.Label className="px-2.5 pb-1 pt-1.5 text-2xs font-semibold uppercase tracking-wider text-ink-3">{children}</RDropdown.Label>;
}

export function DropdownSeparator() {
  return <RDropdown.Separator className="my-1 h-px bg-[var(--border)]" />;
}

export type { ComponentPropsWithoutRef };
