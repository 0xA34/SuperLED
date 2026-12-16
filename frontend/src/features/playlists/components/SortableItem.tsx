import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import type { EditorItem } from '../logic';
import { IconGrip } from '@/shared/ui/icons/actions';

/**
 * Một dòng kéo-thả trong trình biên tập playlist (dnd-kit).
 * - Pointer: kéo cả dòng hoặc núm kéo.
 * - Bàn phím: focus núm kéo → Space nhấc → mũi tên lên/xuống → Space thả (announce ARIA của dnd-kit).
 */
export function SortableItem({
  item,
  index,
  count,
  disabled,
  children,
}: {
  item: EditorItem;
  index: number;
  count: number;
  disabled?: boolean;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.mediaId,
    disabled: Boolean(disabled),
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        'flex items-center gap-2 rounded-md border bg-surface-2 px-2 py-2',
        isDragging ? 'z-10 border-accent-line shadow-pop' : 'border-line',
      )}
      aria-label={`Mục ${index + 1}/${count}`}
    >
      <button
        type="button"
        className={cx(
          'inline-flex h-7 w-6 shrink-0 touch-none items-center justify-center rounded-sm text-ink-3',
          'cursor-grab hover:bg-surface-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
          disabled && 'cursor-not-allowed opacity-40',
        )}
        aria-label={`Sắp xếp mục ${index + 1}`}
        {...attributes}
        {...listeners}
      >
        <IconGrip width={14} height={14} aria-hidden="true" />
      </button>
      {children}
    </li>
  );
}
