import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cx } from '@/shared/lib/cx';
import { OTP_LENGTH, sanitizeOtp, splitOtp } from '@/shared/lib/otp';

/**
 * Ô nhập mã OTP 6 chữ số (mục 2.1):
 * - Bàn phím số (inputMode="numeric"), tự chuyển ô khi gõ, Backspace lùi ô.
 * - Dán được cả chuỗi 6 số (Ctrl/Cmd+V hoặc dán vào bất kỳ ô nào) → phân bổ tất cả các ô.
 * - Điều hướng ← → giữa các ô; Enter gọi onSubmit khi đủ 6 số.
 */
export function OtpInput({
  value,
  onChange,
  onSubmit,
  invalid = false,
  disabled = false,
  label,
  idPrefix = 'otp',
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit?: () => void;
  invalid?: boolean;
  disabled?: boolean;
  /** Nhãn trợ năng cho nhóm ô. */
  label: string;
  idPrefix?: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = splitOtp(value);

  const focusAt = (i: number): void => {
    const el = refs.current[Math.max(0, Math.min(OTP_LENGTH - 1, i))];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const setFrom = (raw: string, startIndex: number): void => {
    // Chèn chuỗi số vào vị trí ô hiện tại rồi chuẩn hóa toàn bộ (dán giữa chuỗi vẫn đúng).
    const current = sanitizeOtp(value).padEnd(OTP_LENGTH, ' ').split('');
    const chars = raw.replace(/\D/g, '');
    for (let k = 0; k < chars.length && startIndex + k < OTP_LENGTH; k += 1) {
      current[startIndex + k] = chars[k] as string;
    }
    const next = sanitizeOtp(current.join('').replace(/ /g, ''));
    onChange(next);
    focusAt(Math.min(startIndex + chars.length, OTP_LENGTH - 1));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, i: number): void => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const arr = sanitizeOtp(value).padEnd(OTP_LENGTH, ' ').split('');
      if (arr[i] !== ' ' && arr[i] !== undefined) {
        arr[i] = ' ';
        onChange(sanitizeOtp(arr.join('').replace(/ /g, '')));
        focusAt(i);
      } else if (i > 0) {
        arr[i - 1] = ' ';
        onChange(sanitizeOtp(arr.join('').replace(/ /g, '')));
        focusAt(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusAt(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusAt(i + 1);
    } else if (e.key === 'Enter' && onSubmit) {
      e.preventDefault();
      onSubmit();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>, i: number): void => {
    e.preventDefault();
    const text = e.clipboardData.getData('text');
    if (text) setFrom(text, i);
  };

  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5 sm:gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={`${idPrefix}-${i}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          disabled={disabled}
          aria-label={`${label} — chữ số ${i + 1}`}
          aria-invalid={invalid || undefined}
          value={d}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '') {
              // Xóa ô hiện tại
              const arr = sanitizeOtp(value).padEnd(OTP_LENGTH, ' ').split('');
              arr[i] = ' ';
              onChange(sanitizeOtp(arr.join('').replace(/ /g, '')));
            } else {
              setFrom(v, i);
            }
          }}
          onKeyDown={(e) => onKeyDown(e, i)}
          onPaste={(e) => onPaste(e, i)}
          onFocus={(e) => e.currentTarget.select()}
          className={cx(
            'h-12 w-9 rounded-md border bg-inset text-center font-mono text-xl font-semibold text-ink outline-none transition-colors sm:w-11',
            'focus-visible:border-accent disabled:opacity-50',
            invalid ? 'border-danger' : 'border-line hover:border-line-strong',
          )}
        />
      ))}
    </div>
  );
}
