import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { cx } from '@/shared/lib/cx';
import { t } from '@/shared/i18n';
import { IconUpload } from './icons/actions';

/**
 * Vùng kéo thả + nút chọn nhiều tệp (FE-03).
 * Hỗ trợ bàn phím: focus → Enter/Space mở hộp thoại chọn tệp; kéo thả chỉ là tiện ích.
 */
export function FileDropzone({
  onFiles,
  accept,
  disabled = false,
  title,
  hint,
  activeLabel,
  buttonLabel,
}: {
  onFiles: (files: File[]) => void;
  /** Giá trị cho input accept, ví dụ ".mp4,.mov,…" */
  accept: string;
  disabled?: boolean;
  title?: string;
  hint?: string;
  activeLabel?: string;
  buttonLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (list: FileList | null): void => {
    if (!list || list.length === 0) return;
    onFiles(Array.from(list));
  };

  const onDrop = (e: DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    handleFiles(e.dataTransfer.files);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      aria-label={title ?? t('media.upload.dropzoneTitle')}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={onKey}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cx(
        'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center transition-colors duration-[var(--dur-1)]',
        dragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface-2/40 hover:border-accent-line hover:bg-surface-2',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
      )}
    >
      <span className={cx('flex h-10 w-10 items-center justify-center rounded-md border', dragging ? 'border-accent-line bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-ink-3')}>
        <IconUpload width={18} height={18} />
      </span>
      <p className="text-sm font-medium text-ink">{dragging ? (activeLabel ?? t('media.upload.dropzoneActive')) : (title ?? t('media.upload.dropzoneTitle'))}</p>
      <p className="text-xs text-ink-3">{hint ?? t('media.upload.dropzoneHint')}</p>
      <span className="mt-1 inline-flex h-7 items-center rounded-md border border-line-strong bg-surface-2 px-2.5 text-xs font-medium text-ink">
        {buttonLabel ?? t('media.upload.chooseFiles')}
      </span>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={accept}
        disabled={disabled}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = ''; // cho phép chọn lại cùng tệp
        }}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}
