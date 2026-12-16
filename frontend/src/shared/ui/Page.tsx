import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { useScope } from '@/shared/hooks/useUnits';
import { useSessionStore } from '@/shared/auth/session-store';

/** Tiêu đề trang đồng nhất: mã SRS nhỏ, tiêu đề, mô tả, hành động bên phải. */
export function PageHeader({
  title,
  description,
  actions,
  badge,
  srs,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  badge?: ReactNode;
  /** Mã yêu cầu SRS để đối chiếu truy vết, ví dụ "FE-02 · BE-06". */
  srs?: string;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 pb-1">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
          {srs ? (
            <span className="rounded-xs border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-ink-3" title={`Yêu cầu SRS: ${srs}`}>
              {srs}
            </span>
          ) : null}
          {badge}
        </div>
        {description ? <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-3">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Bố cục nội dung trang: padding đều, giới hạn bề rộng. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mx-auto flex w-full max-w-[var(--content-max)] flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5', className)}>{children}</div>;
}

/** Chip lọc dạng nút nhỏ. */
export function FilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors duration-[var(--dur-1)]',
        active ? 'border-accent-line bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink',
      )}
    >
      {children}
      {count !== undefined ? <span className="tabular-nums opacity-70">{count}</span> : null}
    </button>
  );
}

/** Nhãn nhỏ gắn cạnh tiêu đề mục (dùng chung). */
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-sm font-semibold tracking-tight text-ink">{children}</h2>
      {aside ? <div className="text-xs text-ink-3">{aside}</div> : null}
    </div>
  );
}

/** Hiển thị múi giờ đơn vị đang xem — nhắc người dùng giờ hiển thị theo múi giờ nào. */
export function TimezoneNote({ className }: { className?: string }) {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  return (
    <span className={cx('text-2xs text-ink-3', className)} title="Mọi thời gian hiển thị theo múi giờ của đơn vị">
      {scope.timezone}
    </span>
  );
}
