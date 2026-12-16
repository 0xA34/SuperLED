import { formatDateTime, fromDatetimeLocalInTz, tzOffsetMs, toDatetimeLocalInTz } from '@/shared/lib/datetime';
import { Field } from './Field';
import { IconX } from './icons/status';

/**
 * Ô nhập ngày-giờ theo MÚI GIỜ ĐƠN VỊ (VH-04): người dùng nhập giờ tường của đơn vị,
 * giá trị lưu và trả ra là ISO UTC. Hiển thị rõ múi giờ đang nhập và bản đọc được của giá trị.
 */
export function DateTimeField({
  id,
  label,
  value,
  onChange,
  timezone,
  error,
  hint,
  required,
  clearable = false,
  placeholder,
  disabled,
}: {
  id: string;
  label: string;
  /** ISO UTC hoặc '' nếu trống. */
  value: string;
  onChange: (isoUtc: string) => void;
  timezone: string;
  error?: string | null;
  hint?: string;
  required?: boolean;
  clearable?: boolean;
  placeholder?: string;
  disabled?: boolean;
}) {
  const local = value ? toDatetimeLocalInTz(value, timezone) : '';
  const offsetMin = value ? Math.round(tzOffsetMs(new Date(value), timezone) / 60000) : null;
  const offsetLabel = offsetMin === null ? '' : `UTC${offsetMin >= 0 ? '+' : ''}${Math.floor(Math.abs(offsetMin) / 60)}${Math.abs(offsetMin) % 60 ? `:${String(Math.abs(offsetMin) % 60).padStart(2, '0')}` : ''}`;

  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required={required} aside={timezone}>
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="datetime-local"
          value={local}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-label={`${label} (múi giờ ${timezone})`}
          placeholder={placeholder}
          onChange={(e) => {
            const v = e.target.value;
            if (!v) {
              onChange('');
              return;
            }
            const iso = fromDatetimeLocalInTz(v, timezone);
            onChange(iso ?? '');
          }}
          className="h-9 w-full rounded-md border border-line bg-inset px-3 text-sm text-ink [color-scheme:dark] transition-colors hover:border-line-strong focus-visible:border-accent disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger"
        />
        {clearable && value ? (
          <button
            type="button"
            aria-label={`Xóa ${label}`}
            onClick={() => onChange('')}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-3 transition-colors hover:border-line-strong hover:text-ink"
          >
            <IconX width={14} height={14} />
          </button>
        ) : null}
      </div>
      {value ? (
        <p className="text-2xs text-ink-3 tnum">
          {formatDateTime(value, timezone)} ({offsetLabel}) · {value}
        </p>
      ) : null}
    </Field>
  );
}
