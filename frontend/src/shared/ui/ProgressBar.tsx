import { cx } from '@/shared/lib/cx';

const TONE: Record<string, string> = {
  accent: 'bg-accent',
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  info: 'bg-info',
  idle: 'bg-idle',
};

/** Thanh tiến trình đơn giản, có nhãn ARIA. Dùng cho upload, xử lý FFmpeg, dung lượng. */
export function ProgressBar({
  value,
  tone = 'accent',
  label,
  size = 'md',
  showPercent = false,
  className,
}: {
  /** 0–100 */
  value: number;
  tone?: 'accent' | 'ok' | 'warn' | 'danger' | 'info' | 'idle';
  /** Nhãn trợ năng (bắt buộc để trình đọc màn hình hiểu đang đo gì). */
  label: string;
  size?: 'sm' | 'md';
  showPercent?: boolean;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className={cx('relative w-full overflow-hidden rounded-full bg-surface-3', size === 'sm' ? 'h-1.5' : 'h-2')}
      >
        <div
          className={cx('h-full rounded-full transition-[width] duration-[var(--dur-2)] ease-[var(--ease)]', TONE[tone])}
          style={{ width: `${pct}%` }}
        />
      </div>
      {showPercent ? <span className="w-9 shrink-0 text-right text-2xs tabular-nums text-ink-3">{pct}%</span> : null}
    </div>
  );
}
