import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { formatClock } from '@/shared/lib/format';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { Button, IconButton } from '@/shared/ui/Button';
import { summarizePlaylist } from '../logic';
import type { MediaDto } from '@/features/media/types';
import type { PlaylistDto, PlaylistMetaDto } from '../types';
import { IconPencil, IconTrash } from '@/shared/ui/icons/actions';
import { IconListMusic } from '@/shared/ui/icons/nav';
import { IconHourglass, IconTriangleAlert } from '@/shared/ui/icons/status';

export function PlaylistCard({
  playlist,
  meta,
  unitName,
  mediaById,
  canManage,
  lockedReason,
  onDelete,
}: {
  playlist: PlaylistDto;
  meta: PlaylistMetaDto | undefined;
  unitName: string;
  mediaById: ReadonlyMap<string, MediaDto>;
  canManage: boolean;
  lockedReason: string | null;
  onDelete: () => void;
}) {
  const now = Date.now();
  const totals = useMemo(
    () => summarizePlaylist(playlist.items, mediaById, now),
    [playlist.items, mediaById, now],
  );
  const releaseCount = meta?.releaseCount ?? 0;
  const scheduleCount = meta?.usedBySchedules.length ?? 0;

  return (
    <article className="panel flex flex-col gap-3 p-4" aria-label={playlist.name}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-ink">
            <Link to={`/playlists/${playlist.id}`} className="hover:text-accent-text hover:underline">
              {playlist.name}
            </Link>
          </h2>
          <p className="mt-0.5 truncate text-2xs text-ink-3">
            {unitName} · {t('playlists.card.items', { count: playlist.items.length })} · {t('playlists.card.totalDuration', { duration: formatClock(totals.totalSeconds) })}
          </p>
        </div>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-3">
          <IconListMusic width={16} height={16} aria-hidden="true" />
        </span>
      </div>

      {playlist.description ? <p className="line-clamp-2 text-xs text-ink-2">{playlist.description}</p> : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge tone={releaseCount > 0 ? 'accent' : 'idle'} size="sm">
          {releaseCount > 0
            ? t('playlists.card.usedByReleases', { count: releaseCount })
            : t('playlists.card.usedByReleasesZero')}
        </StatusBadge>
        {scheduleCount > 0 ? (
          <StatusBadge tone="info" size="sm">{t('playlists.card.usedBySchedules', { count: scheduleCount })}</StatusBadge>
        ) : null}
        {totals.expiryExpired > 0 ? (
          <StatusBadge tone="danger" size="sm" icon={<IconTriangleAlert width={12} height={12} />}>
            {t('playlists.card.expiryExpired', { count: totals.expiryExpired })}
          </StatusBadge>
        ) : null}
        {totals.expirySoon > 0 ? (
          <StatusBadge tone="warn" size="sm" icon={<IconHourglass width={12} height={12} />}>
            {t('playlists.card.expirySoon', { count: totals.expirySoon })}
          </StatusBadge>
        ) : null}
        {totals.notReady > 0 ? (
          <StatusBadge tone="warn" size="sm">{t('playlists.card.notReady', { count: totals.notReady })}</StatusBadge>
        ) : null}
      </div>

      <div className="mt-auto flex items-center justify-end gap-1.5 border-t border-line pt-3">
        <Link
          to={`/playlists/${playlist.id}`}
          className={cx(
            'inline-flex h-7 items-center gap-1.5 rounded-sm border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink',
            'transition-colors hover:border-line-strong hover:bg-surface-3',
          )}
        >
          <IconPencil width={13} height={13} aria-hidden="true" /> {t('playlists.card.edit')}
        </Link>
        <IconButton
          label={t('playlists.card.delete')}
          size="sm"
          variant="ghost"
          disabled={!canManage}
          title={lockedReason ?? undefined}
          onClick={onDelete}
        >
          <IconTrash width={14} height={14} aria-hidden="true" />
        </IconButton>
      </div>
    </article>
  );
}

/** Nút xóa bị khóa theo quyền: dùng Button thay IconButton để hiện tooltip lý do. */
export function LockedDeleteButton({ lockedReason, onDelete }: { lockedReason: string | null; onDelete: () => void }) {
  return (
    <Button size="sm" variant="ghost" iconLeft={<IconTrash width={13} height={13} />} lockedReason={lockedReason} onClick={onDelete}>
      {t('playlists.card.delete')}
    </Button>
  );
}
