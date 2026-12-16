import * as RTabs from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';

export const Tabs = RTabs.Root;

export function TabsList({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <RTabs.List aria-label={label} className={cx('inline-flex items-center gap-0.5 border-b border-line', className)}>
      {children}
    </RTabs.List>
  );
}

export function TabsTrigger({ value, children, count }: { value: string; children: ReactNode; count?: number }) {
  return (
    <RTabs.Trigger
      value={value}
      className={cx(
        'relative inline-flex h-9 items-center gap-1.5 px-3 text-sm font-medium text-ink-3 outline-none transition-colors duration-[var(--dur-1)]',
        'hover:text-ink focus-visible:text-ink',
        'data-[state=active]:text-ink data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:bg-accent data-[state=active]:after:content-[""]',
      )}
    >
      {children}
      {count !== undefined ? (
        <span className="rounded-xs bg-surface-3 px-1.5 text-2xs tabular-nums text-ink-2">{count}</span>
      ) : null}
    </RTabs.Trigger>
  );
}

export function TabsContent({ value, children, className }: { value: string; children: ReactNode; className?: string }) {
  return (
    <RTabs.Content value={value} className={cx('outline-none', className)}>
      {children}
    </RTabs.Content>
  );
}
