import { useMemo } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { SortableItem } from './SortableItem';
import { MediaThumb } from '@/features/media/components/MediaThumb';
import { IconButton } from '@/shared/ui/Button';
import { t } from '@/shared/i18n';
import { formatClock } from '@/shared/lib/format';
import { itemDurationSec, type EditorItem } from '../logic';
import type { MediaDto } from '@/features/media/types';
import { IconChevronDown, IconChevronRight, IconTrash } from '@/shared/ui/icons/actions';
import { IconImage } from '@/shared/ui/icons/media';

/** Giới hạn kéo theo trục dọc (thay cho @dnd-kit/modifiers — không thêm phụ thuộc ngoài). */
const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 });

export interface PlaylistItemsDndProps {
  items: EditorItem[];
  mediaById: ReadonlyMap<string, MediaDto>;
  errors: Record<number, string>;
  disabled?: boolean;
  onChangeOrder: (next: EditorItem[]) => void;
  onChangeImageDuration: (index: number, seconds: number) => void;
  onRemove: (index: number) => void;
}

/**
 * Danh sách mục của trình biên tập: kéo-thả (dnd-kit, bàn phím qua KeyboardSensor) +
 * nút Lên/Xuống dự phòng + ô thời lượng cho ảnh. Thứ tự luôn chuẩn hóa 0..n-1.
 */
export function PlaylistItemsDnd({
  items,
  mediaById,
  errors,
  disabled,
  onChangeOrder,
  onChangeImageDuration,
  onRemove,
}: PlaylistItemsDndProps) {
  const ids = useMemo(() => items.map((it) => it.mediaId), [items]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent): void => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(items, oldIndex, newIndex).map((it, i) => ({ ...it, position: i }));
    onChangeOrder(next);
  };

  const moveBy = (index: number, delta: number): void => {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    const next = arrayMove(items, index, to).map((it, i) => ({ ...it, position: i }));
    onChangeOrder(next);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      modifiers={[restrictToVerticalAxis]}
      accessibility={{
        announcements: undefined, // dùng thông báo mặc định tiếng Anh của dnd-kit; nhãn nút đã dịch tiếng Việt
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col gap-1.5" aria-label={t('playlists.editor.itemsTitle')}>
          {items.map((it, i) => {
            const m = mediaById.get(it.mediaId);
            const isImage = m?.type === 'IMAGE';
            const err = errors[i];
            return (
              <SortableItem key={it.mediaId} item={it} index={i} count={items.length} disabled={disabled}>
                {m ? <MediaThumb media={m} size="sm" /> : null}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-ink" title={m?.name}>
                    {m?.name ?? it.mediaId}
                  </p>
                  <p className="mt-0.5 flex items-center gap-2 text-2xs text-ink-3">
                    <span className="tnum">{formatClock(itemDurationSec(it, m))}</span>
                    {isImage ? <span className="inline-flex items-center gap-0.5"><IconImage width={11} height={11} aria-hidden="true" /> {t('media.type.IMAGE')}</span> : null}
                  </p>
                </div>

                {isImage ? (
                  <label className="flex shrink-0 items-center gap-1 text-2xs text-ink-3">
                    <span className="hidden sm:inline">{t('playlists.editor.imageDuration')}</span>
                    <input
                      type="number"
                      min={1}
                      max={3600}
                      step={1}
                      inputMode="numeric"
                      disabled={disabled}
                      aria-label={`${t('playlists.editor.imageDuration')} — ${m?.name ?? ''}`}
                      aria-invalid={Boolean(err)}
                      aria-describedby={err ? `dur-err-${it.mediaId}` : undefined}
                      value={it.imageDurationSec ?? 10}
                      onChange={(e) => onChangeImageDuration(i, Number(e.target.value))}
                      className="h-7 w-16 rounded-sm border border-line-strong bg-inset px-1.5 text-right text-xs text-ink tnum focus:outline focus:outline-2 focus:outline-accent aria-[invalid=true]:border-danger-line"
                    />
                    <span>{t('playlists.editor.imageDurationUnit')}</span>
                  </label>
                ) : (
                  <span className="shrink-0 text-2xs text-ink-3">{t('playlists.editor.videoDurationFixed')}</span>
                )}

                <div className="flex shrink-0 items-center gap-0.5">
                  <IconButton
                    label={t('playlists.editor.moveUp')}
                    size="sm"
                    disabled={disabled || i === 0}
                    onClick={() => moveBy(i, -1)}
                  >
                    <IconChevronRight width={14} height={14} className="-rotate-90" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={t('playlists.editor.moveDown')}
                    size="sm"
                    disabled={disabled || i === items.length - 1}
                    onClick={() => moveBy(i, 1)}
                  >
                    <IconChevronDown width={14} height={14} aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={t('playlists.editor.remove')}
                    size="sm"
                    disabled={disabled}
                    onClick={() => onRemove(i)}
                  >
                    <IconTrash width={14} height={14} aria-hidden="true" />
                  </IconButton>
                </div>
                {err ? (
                  <p id={`dur-err-${it.mediaId}`} role="alert" className="basis-full pl-8 text-2xs text-danger-fg">
                    {t('playlists.editor.imageDurationInvalid')}
                  </p>
                ) : null}
              </SortableItem>
            );
          })}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
