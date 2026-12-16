import { DataTable, type Column, type SortState } from '@/shared/ui/DataTable';
import { MediaStatusBadge } from '@/shared/ui/StatusBadge';
import { Tooltip } from '@/shared/ui/Tooltip';
import { IconLock } from '@/shared/ui/icons/actions';
import { t } from '@/shared/i18n';
import { formatBytes } from '@/shared/lib/format';
import { formatDateTime } from '@/shared/lib/datetime';
import { MediaThumb } from './MediaThumb';
import { ExpiryBadge } from './MediaCard';
import { durationLabel } from '../logic';
import type { MediaDto } from '../types';

/** Chế độ Danh sách của kho media (FE-03) — cùng dữ liệu, bố cục bảng, sắp xếp theo cột. */
export function MediaList({
  media,
  unitName,
  nowMs,
  timezone,
  onOpen,
  selectableIds,
  empty,
  sort, onSortChange,
}: {
  media: MediaDto[];
  unitName: (unitId: string) => string;
  nowMs: number;
  timezone: string;
  onOpen: (m: MediaDto) => void;
  selectableIds: ReadonlySet<string>;
  empty?: React.ReactNode;
  sort: SortState;
  onSortChange: (sort: SortState) => void;
}) {
  const columns: Column<MediaDto>[] = [
    {
      key: 'name',
      header: t('media.col.name'),
      sortValue: (m) => m.name.toLowerCase(),
      cell: (m) => (
        <div className="flex min-w-0 items-center gap-2">
          <MediaThumb media={m} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{m.name}</p>
            <p className="truncate text-2xs text-ink-3">
              {m.folder ?? t('media.card.noFolder')}
              {m.tags.length ? ` · ${m.tags.join(', ')}` : ''}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: t('media.col.type'),
      hideBelow: 'sm',
      sortValue: (m) => m.type,
      cell: (m) => <span className="text-xs text-ink-2">{t(`media.type.${m.type}` as 'media.type.VIDEO')}</span>,
    },
    {
      key: 'size',
      header: t('media.col.size'),
      hideBelow: 'md',
      sortValue: (m) => m.sizeBytes,
      cell: (m) => <span className="text-xs text-ink tnum">{formatBytes(m.sizeBytes)}</span>,
    },
    {
      key: 'duration',
      header: t('media.col.duration'),
      hideBelow: 'lg',
      sortValue: (m) => m.durationSec,
      cell: (m) => <span className="text-xs text-ink-2 tnum">{durationLabel(m)}</span>,
    },
    {
      key: 'unit',
      header: t('media.col.unit'),
      hideBelow: 'lg',
      sortValue: (m) => unitName(m.unitId),
      cell: (m) => <span className="text-xs text-ink-2">{unitName(m.unitId)}</span>,
    },
    {
      key: 'status',
      header: t('media.col.status'),
      sortValue: (m) => m.status,
      cell: (m) => {
        const locked = m.status !== 'READY';
        const badge = <MediaStatusBadge status={m.status} size="sm" />;
        return locked ? (
          <Tooltip content={m.status === 'FAILED' ? t('media.errors.lockedFailed') : t('media.errors.lockedProcessing')}>
            <span className="inline-flex items-center gap-1">
              {badge}
              <IconLock width={11} height={11} className="text-ink-3" aria-label={t('media.errors.lockedProcessing')} />
            </span>
          </Tooltip>
        ) : (
          badge
        );
      },
    },
    {
      key: 'expiry',
      header: t('media.col.expiry'),
      hideBelow: 'xl',
      cell: (m) => <ExpiryBadge expiry={m.expiry} nowMs={nowMs} />,
    },
    {
      key: 'uploadedAt',
      header: t('media.col.uploadedAt'),
      hideBelow: 'xl',
      sortValue: (m) => Date.parse(m.uploadedAt),
      cell: (m) => <span className="text-xs text-ink-3 tnum">{formatDateTime(m.uploadedAt, timezone)}</span>,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={media}
      rowKey={(m) => m.id}
      onRowClick={(m) => {
        if (selectableIds.has(m.id) || m.status !== 'FAILED') onOpen(m);
      }}
      serverSort={sort}
      onServerSortChange={onSortChange}
      caption={t('media.title')}
      empty={empty}
    />
  );
}
