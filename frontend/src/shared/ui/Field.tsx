import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cx } from '@/shared/lib/cx';
import { IconChevronDown } from './icons/actions';

const CONTROL =
  'w-full rounded-md border border-line bg-inset text-ink placeholder:text-ink-3 ' +
  'transition-colors duration-[var(--dur-1)] hover:border-line-strong ' +
  'focus-visible:border-accent disabled:opacity-50 disabled:cursor-not-allowed ' +
  'aria-[invalid=true]:border-danger aria-[invalid=true]:hover:border-danger';

export interface FieldProps {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  className?: string;
  /** Chú thích bên phải nhãn (ví dụ: đơn vị thời gian). */
  aside?: ReactNode;
}

/** Bọc nhãn + điều khiển + gợi ý/lỗi với liên kết ARIA đúng chuẩn. */
export function Field({ label, htmlFor, hint, error, required, children, className, aside }: FieldProps) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-medium text-ink-2">
          {label}
          {required ? (
            <span className="text-danger-fg" aria-hidden="true">
              {' '}
              *
            </span>
          ) : null}
        </label>
        {aside ? <span className="text-2xs text-ink-3">{aside}</span> : null}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-danger-fg">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  /** Icon hoặc nút phụ bên phải (ví dụ: nút hiện mật khẩu). */
  suffix?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ invalid, suffix, className, ...rest }, ref) {
  if (suffix) {
    return (
      <div className="relative">
        <input
          ref={ref}
          aria-invalid={invalid || undefined}
          className={cx(CONTROL, 'h-9 px-3 pr-10 text-sm', className)}
          {...rest}
        />
        <div className="absolute inset-y-0 right-1 flex items-center">{suffix}</div>
      </div>
    );
  }
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cx(CONTROL, 'h-9 px-3 text-sm', className)}
      {...rest}
    />
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ invalid, className, children, ...rest }, ref) {
  return (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cx(CONTROL, 'h-9 appearance-none pl-3 pr-8 text-sm', className)}
        {...rest}
      >
        {children}
      </select>
      <IconChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3"
        width={14}
        height={14}
      />
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 3, ...rest }, ref) {
    return <textarea ref={ref} rows={rows} className={cx(CONTROL, 'px-3 py-2 text-sm leading-relaxed', className)} {...rest} />;
  },
);

/** Checkbox có nhãn bấm được cả vùng. */
export function Checkbox({
  checked,
  onChange,
  label,
  disabled,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded-xs border border-line-strong bg-inset accent-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
      />
      <label htmlFor={id} className={cx('text-sm leading-snug', disabled ? 'text-ink-3' : 'cursor-pointer text-ink')}>
        {label}
        {hint ? <span className="mt-0.5 block text-xs text-ink-3">{hint}</span> : null}
      </label>
    </div>
  );
}

/** Nhóm chọn một-trong-nhiều dạng nút phân đoạn. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; icon?: ReactNode }[];
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border border-line bg-inset p-0.5">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-sm font-medium transition-colors duration-[var(--dur-1)]',
              size === 'sm' ? 'h-6 px-2 text-2xs' : 'h-7 px-2.5 text-xs',
              active ? 'bg-accent-soft text-accent-text shadow-sm' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
            )}
          >
            {opt.icon}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Công tắc bật/tắt có nhãn ARIA. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  size = 'md',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
}) {
  const w = size === 'sm' ? 'h-4 w-7' : 'h-5 w-9';
  const k = size === 'sm' ? 'h-3 w-3' : 'h-4 w-4';
  const shift = size === 'sm' ? 'translate-x-3' : 'translate-x-4';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-[var(--dur-1)]',
        w,
        checked ? 'border-accent bg-accent' : 'border-line-strong bg-surface-3',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      <span
        className={cx(
          'inline-block rounded-full bg-white shadow-sm transition-transform duration-[var(--dur-1)]',
          k,
          checked ? cx('translate-x-0.5', shift) : 'translate-x-0.5',
        )}
      />
    </button>
  );
}
