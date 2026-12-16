import { t } from '@/shared/i18n';
import { formatBytes } from '@/shared/lib/format';
import { formatDateTime } from '@/shared/lib/datetime';
import { StatusBadge, MediaStatusBadge, type Tone } from '@/shared/ui/StatusBadge';
import { Tooltip } from '@/shared/ui/Tooltip';
import { IconLock, IconTrash } from '@/shared/ui/icons/actions';
import { IconTag } from '@/shared/ui/icons/media';
import { MediaThumb } from './MediaThumb';
import { durationLabel, expiryBadgeOf } from '../logic';
import type { MediaDto } from '../types';
import type { ExpiryState } from '@/shared/lib/expiry';
import { cx } from '@/shared/lib/cx';

const EXPIRY_TONE: Record<Exclude<ExpiryState, 'NONE'>, Tone> = {
  SOON: 'warn',
  EXPIRED: 'danger',
  NOT_STARTED: 'idle',
  VALID: 'ok',
};
const EXPIRY_KEY: Record<Exclude<ExpiryState, 'NONE'>, string> = {
  SOON: 'media.expiryBadge.soon',
  EXPIRED: 'media.expiryBadge.expired',
  NOT_STARTED: 'media.expiryBadge.notStarted',
  VALID: 'media.expiryBadge.valid',
};

export function ExpiryBadge({ expiry, nowMs, size = 'sm' }: { expiry: MediaDto['expiry']; nowMs?: number; size?: 'sm' | 'md' }) {
  const state = expiryBadgeOf({ expiry }, nowMs);
  if (!state) return null;
  return (
    <StatusBadge tone={EXPIRY_TONE[state]} size={size}>
      {t(EXPIRY_KEY[state] as 'media.expiryBadge.soon')}
    </StatusBadge>
  );
}

/**
 * Thẻ media trong lưới (FE-03): ảnh đại diện, tên, loại, dung lượng, thời lượng, đơn vị sở hữu, thư mục/thẻ, trạng thái.
 * Media Lỗi bị khóa không cho chọn dùng (tooltip lý do) + nút xóa.
 */
export function MediaCard({
  media,
  unitName,
  nowMs,
  selectable,
  onOpen,
  onDelete,
}: {
  media: MediaDto;
  unitName: (unitId: string) => string;
  nowMs: number;
  selectable: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const locked = media.status === 'FAILED' || media.status === 'PENDING' || media.status === 'PROCESSING';
  const lockReason =
    media.status === 'FAILED'
      ? t('media.errors.lockedFailed')
      : locked
        ? t('media.errors.lockedProcessing')
        : null;

  return (
    <article className="panel flex flex-col overflow-hidden" aria-label={media.name}>
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-left focus-visible:outline-none"
        aria-label={t('media.card.open', { name: media.name })}
      >
        <MediaThumb media={media} />
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <Tooltip content={lockReason}>
            <button
              type="button"
              onClick={onOpen}
              disabled={!selectable || locked}
              aria-disabled={locked || undefined}
              className={cx(
                'min-w-0 flex-1 truncate text-left text-sm font-medium',
                locked ? 'cursor-not-allowed text-ink-3' : 'text-ink hover:underline',
              )}
            >
              {locked ? <IconLock width={12} height={12} className="mr-1 inline" aria-hidden="true" /> : null}
              {media.name}
            </button>
          </Tooltip>
          <MediaStatusBadge status={media.status} size="sm" />
        </div>

        <p className="text-2xs text-ink-3 tnum">
          {t(`media.type.${media.type}` as 'media.type.VIDEO')} · {formatBytes(media.sizeBytes)} · {durationLabel(media)}
        </p>
        <p className="truncate text-2xs text-ink-2">{unitName(media.unitId)}</p>

        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          {media.folder ? (
            <span className="rounded-xs border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-ink-3">{media.folder}</span>
          ) : (
            <span className="text-2xs text-ink-3">{t('media.card.noFolder')}</span>
          )}
          {media.tags.slice(0, 2).map((tg) => (
            <span key={tg} className="inline-flex items-center gap-0.5 rounded-xs border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-ink-3">
              <IconTag width={9} height={9} aria-hidden="true" />
              {tg}
            </span>
          ))}
          <ExpiryBadge expiry={media.expiry} nowMs={nowMs} />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="truncate text-2xs text-ink-3 tnum">{formatDateTime(media.uploadedAt, undefined, true)}</span>
          {locked ? (
            <Tooltip content={t('media.errors.lockedFailed')}>
              <button
                type="button"
                onClick={onDelete}
                aria-label={t('media.upload.deleteFailed', { name: media.name })}
                className="inline-flex h-6 w-6 items-center justify-center rounded-sm text-ink-3 transition-colors hover:bg-danger-bg hover:text-danger-fg"
              >
                <IconTrash width={13} height={13} />
              </button>
            </Tooltip>
          ) : null}
        </div>
      </div>
    </article>
  );
}
