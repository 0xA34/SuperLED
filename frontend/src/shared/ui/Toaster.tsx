import { useToastStore, type ToastTone } from './toast-store';
import { cx } from '@/shared/lib/cx';
import { t } from '@/shared/i18n';
import { IconCircleCheck, IconCircleAlert, IconInfo, IconTriangleAlert, IconX } from './icons/status';

const TONE: Record<ToastTone, { cls: string; icon: JSX.Element }> = {
  ok: { cls: 'border-ok-line bg-ok-bg text-ok-fg', icon: <IconCircleCheck /> },
  danger: { cls: 'border-danger-line bg-danger-bg text-danger-fg', icon: <IconCircleAlert /> },
  warn: { cls: 'border-warn-line bg-warn-bg text-warn-fg', icon: <IconTriangleAlert /> },
  info: { cls: 'border-info-line bg-info-bg text-info-fg', icon: <IconInfo /> },
};

/** Vùng toast cố định góc dưới phải; đọc được bằng trình đọc màn hình (aria-live). */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-4 right-4 z-[var(--z-toast)] flex w-[min(92vw,380px)] flex-col gap-2"
    >
      {toasts.map((tst) => {
        const tone = TONE[tst.tone];
        return (
          <div
            key={tst.id}
            role="status"
            className={cx(
              'pointer-events-auto flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 shadow-pop',
              'animate-[toastIn_var(--dur-2)_var(--ease)]',
              tone.cls,
            )}
          >
            <span className="mt-0.5 shrink-0">{tone.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{tst.title}</p>
              {tst.description ? <p className="mt-0.5 text-xs leading-snug opacity-90">{tst.description}</p> : null}
            </div>
            <button
              type="button"
              aria-label={t('common.actions.close')}
              onClick={() => dismiss(tst.id)}
              className="-mr-1 shrink-0 rounded-sm p-0.5 opacity-70 transition-opacity hover:opacity-100"
            >
              <IconX width={14} height={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
