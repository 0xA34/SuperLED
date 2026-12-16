import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cx } from '@/shared/lib/cx';

const ACCENT_LINE: Record<string, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  info: 'bg-info',
  accent: 'bg-accent',
  idle: 'bg-idle',
};

/**
 * Thẻ KPI của phòng điều khiển: vạch màu ngữ nghĩa bên trái + số tabular lớn + mô tả phụ.
 * Bấm được (onClick) hoặc điều hướng (to) — luôn kèm nhãn ARIA rõ ràng.
 */
export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'accent',
  to,
  onClick,
  ariaLabel,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: 'ok' | 'warn' | 'danger' | 'info' | 'accent' | 'idle';
  to?: string;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const inner = (
    <>
      <span className={cx('absolute inset-y-0 left-0 w-[3px]', ACCENT_LINE[tone])} aria-hidden="true" />
      <div className="flex items-start justify-between gap-2">
        <p className="label-caps">{label}</p>
        {icon ? <span className="shrink-0 text-ink-3" aria-hidden="true">{icon}</span> : null}
      </div>
      <p className="mt-1.5 text-3xl font-semibold leading-none tracking-tight text-ink tnum">{value}</p>
      {sub ? <p className="mt-2 text-xs leading-snug text-ink-3">{sub}</p> : null}
    </>
  );
  const cls = 'panel relative flex flex-col overflow-hidden p-4 transition-colors duration-[var(--dur-1)]';
  if (to) {
    return (
      <Link
        to={to}
        aria-label={ariaLabel ?? label}
        className={cx(cls, 'group hover:border-line-strong hover:bg-surface-2 focus-visible:border-accent')}
      >
        {inner}
        <span className="mt-2 text-2xs font-medium text-accent-text opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true">
          Mở →
        </span>
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={ariaLabel ?? label} className={cx(cls, 'w-full text-left hover:border-line-strong hover:bg-surface-2')}>
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} role="group" aria-label={ariaLabel ?? label}>
      {inner}
    </div>
  );
}
