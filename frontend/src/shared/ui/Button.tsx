import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { IconLoader } from './icons/status';
import { IconLock } from './icons/actions';
import { Tooltip } from './Tooltip';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent-outline';
export type ButtonSize = 'xs' | 'sm' | 'md';

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-ink border border-transparent hover:bg-accent-hover active:bg-accent-press font-semibold',
  secondary: 'bg-surface-2 text-ink border border-line hover:border-line-strong hover:bg-surface-3',
  ghost: 'bg-transparent text-ink-2 border border-transparent hover:bg-surface-2 hover:text-ink',
  danger: 'bg-danger-bg text-danger-fg border border-danger-line hover:bg-danger hover:text-white',
  'accent-outline': 'bg-accent-soft text-accent-text border border-accent-line hover:bg-accent hover:text-accent-ink',
};

const SIZE: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-2xs gap-1 rounded-sm',
  sm: 'h-7 px-2.5 text-xs gap-1.5 rounded-sm',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-md',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  /**
   * Lý do nút bị khóa theo quyền (đã dịch). Khi có, nút tự disabled và bọc Tooltip giải thích.
   * Dùng cho các hành động bị ẩn/vô hiệu theo ma trận quyền.
   */
  lockedReason?: string | null;
  /** Hiển thị icon ổ khóa nhỏ cạnh nhãn khi bị khóa theo quyền. */
  showLockIcon?: boolean;
  fullWidth?: boolean;
}

/** Nút chuẩn của hệ thống. Không tự thêm hiệu ứng; chỉ chuyển màu ≤180ms. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    iconLeft,
    iconRight,
    lockedReason,
    showLockIcon = true,
    fullWidth = false,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  const locked = Boolean(lockedReason);
  const isDisabled = disabled || loading || locked;
  const btn = (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      className={cx(
        'inline-flex items-center justify-center whitespace-nowrap select-none',
        'transition-colors duration-[var(--dur-1)] ease-[var(--ease)]',
        'disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANT[variant],
        SIZE[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <IconLoader className="shrink-0" /> : iconLeft}
      {locked && showLockIcon && !loading ? <IconLock className="shrink-0 opacity-80" width={13} height={13} /> : null}
      {children}
      {iconRight}
    </button>
  );
  if (locked && lockedReason) {
    // Bao bọc span để tooltip vẫn hoạt động dù button bị disabled (pointer-events: none của disabled).
    return (
      <Tooltip content={lockedReason}>
        <span className="inline-flex cursor-not-allowed" tabIndex={0} aria-label={lockedReason}>
          {btn}
        </span>
      </Tooltip>
    );
  }
  return btn;
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
  lockedReason?: string | null;
}

/** Nút chỉ có icon, bắt buộc có nhãn ARIA (`label`). */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'md', loading = false, lockedReason, className, children, disabled, ...rest },
  ref,
) {
  const locked = Boolean(lockedReason);
  const dim = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  const btn = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={locked ? undefined : label}
      disabled={disabled || loading || locked}
      className={cx(
        'inline-flex items-center justify-center rounded-md transition-colors duration-[var(--dur-1)]',
        'disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANT[variant],
        dim,
        className,
      )}
      {...rest}
    >
      {loading ? <IconLoader /> : children}
    </button>
  );
  if (locked && lockedReason) {
    return (
      <Tooltip content={lockedReason}>
        <span className="inline-flex cursor-not-allowed" tabIndex={0} aria-label={lockedReason}>
          {btn}
        </span>
      </Tooltip>
    );
  }
  return btn;
});
