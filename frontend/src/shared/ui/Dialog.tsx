import * as RDialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { useReturnFocus } from './useReturnFocus';
import { t } from '@/shared/i18n';
import { IconX } from './icons/status';
import { Button } from './Button';

/** Dialog modal dùng Radix (khóa focus, Esc đóng, ARIA đầy đủ). */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const focusHandlers = useReturnFocus();
  const width = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-[var(--z-modal)] bg-[var(--scrim)] data-[state=open]:animate-[fadeIn_var(--dur-2)_var(--ease)]" />
        <RDialog.Content
          {...focusHandlers}
          {...(!description ? {'aria-describedby': undefined} : {})}
          className={cx(
            'fixed left-1/2 top-1/2 z-[var(--z-modal)] flex max-h-[88vh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col',
            'rounded-lg border border-line bg-surface shadow-pop focus:outline-none',
            width,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <RDialog.Title className="text-md font-semibold text-ink">{title}</RDialog.Title>
              {description ? <RDialog.Description className="mt-1 text-xs leading-relaxed text-ink-3">{description}</RDialog.Description> : null}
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
          {children ? <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div> : null}
          {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/** Hộp thoại xác nhận cho thao tác nguy hiểm (thu hồi, xóa, hủy...). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  loading = false,
  confirmDisabled = false,
  lockedReason,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  loading?: boolean;
  confirmDisabled?: boolean;
  lockedReason?: string | null;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!loading) onOpenChange(o);
      }}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel ?? t('common.actions.cancel')}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
            disabled={confirmDisabled}
            lockedReason={lockedReason}
          >
            {confirmLabel ?? t('common.actions.confirm')}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
