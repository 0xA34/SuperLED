import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { ApiError } from '@/shared/lib/api';
import { t } from '@/shared/i18n';
import { IconCircleX, IconLoader } from './icons/status';
import { IconArrowRight } from './icons/extra';

/** Skeleton — khung chờ tải có chuyển động nhẹ, tôn trọng prefers-reduced-motion (tokens set dur 1ms). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('animate-pulse rounded-sm bg-surface-3', className)} />;
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div role="status" aria-label={t('common.state.loading')} className={cx('flex flex-col gap-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={cx('h-3.5', i === lines - 1 ? 'w-2/3' : i % 2 ? 'w-11/12' : 'w-full')} />
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label={t('common.state.loading')} className="flex flex-col divide-y divide-[var(--border)]">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3 px-3 py-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className={cx('h-3.5', c === 0 ? 'w-3/4' : c === cols - 1 ? 'w-1/2' : 'w-5/6')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function KpiSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label={t('common.state.loading')}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="panel flex flex-col gap-3 p-4">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-ink-3" role="status">
      <IconLoader className="animate-spin" />
      {label ?? t('common.state.loading')}
    </span>
  );
}

/** Empty state có hướng dẫn hành động tiếp theo. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center justify-center text-center',
        compact ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-12',
      )}
    >
      {icon ? (
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-3">
          {icon}
        </div>
      ) : null}
      <div className="max-w-md">
        <p className={cx('font-semibold text-ink', compact ? 'text-sm' : 'text-md')}>{title}</p>
        {description ? <p className="mt-1 text-xs leading-relaxed text-ink-3">{description}</p> : null}
      </div>
      {action ? <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}

/** Error state có nút thử lại. */
export function ErrorState({
  title,
  description,
  onRetry,
  compact = false,
  code,
  error,
}: {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  compact?: boolean;
  code?: string;
  error?: unknown;
}) {
  const status = error instanceof ApiError ? error.status : undefined;
  const known = status !== undefined && [401,403,404,409,422,429,503].includes(status);
  const hint = known ? t(`common.state.http${status}`) : description ?? t('common.state.errorHint');
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-center justify-center text-center',
        compact ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-12',
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-danger-line bg-danger-bg text-danger-fg">
        <IconCircleX width={20} height={20} />
      </div>
      <div className="max-w-md">
        <p className={cx('font-semibold text-ink', compact ? 'text-sm' : 'text-md')}>{title ?? t('common.state.errorTitle')}</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">{hint}</p>
        {code ? <p className="mt-1 font-mono text-2xs text-ink-3">{t('common.state.errorCode',{code})}</p> : null}
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface-2 px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-3"
        >
          {t('common.actions.retry')}
          <IconArrowRight width={13} height={13} />
        </button>
      ) : null}
    </div>
  );
}

/** Hộp thông báo nội dòng lớn (ví dụ: cảnh báo quan trọng kèm icon). */
export function Banner({
  tone = 'info',
  title,
  children,
  action,
  icon,
}: {
  tone?: 'ok' | 'warn' | 'danger' | 'info' | 'idle' | 'accent';
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  const map = {
    ok: 'border-ok-line bg-ok-bg text-ok-fg',
    warn: 'border-warn-line bg-warn-bg text-warn-fg',
    danger: 'border-danger-line bg-danger-bg text-danger-fg',
    info: 'border-info-line bg-info-bg text-info-fg',
    idle: 'border-idle-line bg-idle-bg text-idle-fg',
    accent: 'border-accent-line bg-accent-soft text-accent-text',
  } as const;
  return (
    <div role="status" className={cx('flex flex-wrap items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs', map[tone])}>
      {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cx('leading-relaxed', title && 'mt-0.5')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
