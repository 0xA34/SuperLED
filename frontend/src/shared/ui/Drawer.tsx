import * as RDialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { useReturnFocus } from './useReturnFocus';
import { t } from '@/shared/i18n';
import { IconX } from './icons/status';

/** Drawer trượt từ phải — dùng khi chỉ xem nhanh chi tiết, không cần rời trang. */
export function Drawer({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  footer,
  width = 'md',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: 'sm' | 'md' | 'lg';
}) {
  const focusHandlers = useReturnFocus();
  const w = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl' }[width];
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-[var(--z-modal)] bg-[var(--scrim)]" />
        <RDialog.Content
          {...focusHandlers}
          {...(!subtitle ? {'aria-describedby': undefined} : {})}
          className={cx(
            'fixed inset-y-0 right-0 z-[var(--z-modal)] flex w-full flex-col border-l border-line bg-surface shadow-pop focus:outline-none',
            'data-[state=open]:animate-[slideIn_var(--dur-2)_var(--ease)]',
            w,
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <RDialog.Title className="truncate-1 text-md font-semibold text-ink">{title}</RDialog.Title>
              {subtitle ? <RDialog.Description className="mt-0.5 text-xs text-ink-3">{subtitle}</RDialog.Description> : null}
            </div>
            <RDialog.Close asChild>
              <button
                type="button"
                aria-label={t('common.actions.close')}
                className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <IconX />
              </button>
            </RDialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/** Hàng nhãn–giá trị dùng trong Drawer/Dialog chi tiết. */
export function DetailRow({ label, children, mono = false }: { label: ReactNode; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line/60 py-2 last:border-b-0">
      <dt className="shrink-0 text-xs text-ink-3">{label}</dt>
      <dd className={cx('min-w-0 text-right text-sm text-ink', mono && 'font-mono text-xs')}>{children}</dd>
    </div>
  );
}

export function DetailList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cx('flex flex-col', className)}>{children}</dl>;
}
