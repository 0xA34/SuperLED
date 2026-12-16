import type { Column } from '@/shared/ui/DataTable';
import type { DeviceDto } from '../types';
import { t } from '@/shared/i18n';
import { formatAgo, formatDateTimeShort } from '@/shared/lib/datetime';
import { formatBytes, formatPercent } from '@/shared/lib/format';
import { DeviceStatusBadge, StatusBadge } from '@/shared/ui/StatusBadge';
import { IconClock, IconTriangleAlert } from '@/shared/ui/icons/status';
import { IconPlay } from '@/shared/ui/icons/actions';
import { ProgressBar } from '@/shared/ui/ProgressBar';
import { hasVersionDrift } from '../logic';

export interface DeviceColumnCtx {
  unitName: (unitId: string) => string;
  timezone: string;
  now: number;
  onOpen: (d: DeviceDto) => void;
}

/** Cột của bảng thiết bị (FE-02): tên, đơn vị, kết nối, bản đang hoạt động, dung lượng trống, nội dung, last_seen. */
export function buildDeviceColumns({ unitName, timezone, now }: DeviceColumnCtx): Column<DeviceDto>[] {
  return [
    {
      key: 'name',
      header: t('devices.col.name'),
      sortValue: (d) => d.name,
      cell: (d) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{d.name}</p>
          <p className="truncate font-mono text-2xs text-ink-3">
            {d.hardwareId} · {d.ipAddress}
          </p>
        </div>
      ),
    },
    {
      key: 'unit',
      header: t('devices.col.unit'),
      hideBelow: 'lg',
      sortValue: (d) => unitName(d.unitId),
      cell: (d) => <span className="text-xs text-ink-2">{unitName(d.unitId)}</span>,
    },
    {
      key: 'connection',
      header: t('devices.col.connection'),
      sortValue: (d) => (d.isRevoked ? 'z' : d.isOnline ? 'a' : 'b'),
      cell: (d) =>
        d.isRevoked ? (
          <StatusBadge tone="warn" size="md" icon={<IconClock width={13} height={13} />}>
            {t('status.waitingDevice')}
          </StatusBadge>
        ) : (
          <DeviceStatusBadge online={d.isOnline} />
        ),
    },
    {
      key: 'version',
      header: t('devices.col.activeVersion'),
      sortValue: (d) => d.releaseActiveVersion ?? -1,
      cell: (d) => (
        <div className="flex items-center gap-1.5">
          {d.releaseActiveVersion === null ? (
            <span className="text-xs text-ink-3">{t('devices.row.noVersion')}</span>
          ) : (
            <span className="font-mono text-xs text-ink">{t('devices.row.version', { n: d.releaseActiveVersion })}</span>
          )}
          {hasVersionDrift(d) ? (
            <span title={t('devices.detail.versions.mismatch')}>
              <IconTriangleAlert width={13} height={13} className="text-warn-fg" aria-label={t('devices.detail.versions.mismatch')} />
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'free',
      header: t('devices.col.freeSpace'),
      hideBelow: 'md',
      sortValue: (d) => d.freeBytes ?? -1,
      cell: (d) => {
        if (d.freeBytes === null || d.totalBytes === null) return <span className="text-xs text-ink-3">—</span>;
        const usedPct = 100 - (d.freeBytes / d.totalBytes) * 100;
        return (
          <div className="w-28">
            <p className="text-xs text-ink tnum">
              {formatBytes(d.freeBytes)} <span className="text-ink-3">/ {formatBytes(d.totalBytes)}</span>
            </p>
            <ProgressBar
              value={usedPct}
              size="sm"
              tone={usedPct > 85 ? 'danger' : usedPct > 70 ? 'warn' : 'ok'}
              label={`${t('devices.col.freeSpace')}: ${formatPercent(d.freeBytes, d.totalBytes)} ${t('dashboard.chartReclaimed').toLowerCase()}`}
              className="mt-1"
            />
          </div>
        );
      },
    },
    {
      key: 'playing',
      header: t('devices.col.playing'),
      hideBelow: 'xl',
      cell: (d) =>
        d.currentPlayback ? (
          <div className="flex max-w-56 items-center gap-1.5">
            <IconPlay width={12} height={12} className="shrink-0 text-ink-3" aria-hidden="true" />
            <span className="truncate text-xs text-ink-2" title={d.currentPlayback.contentName}>
              {d.currentPlayback.contentName}
            </span>
          </div>
        ) : (
          <span className="text-xs text-ink-3">{t('devices.row.noPlayback')}</span>
        ),
    },
    {
      key: 'lastSeen',
      header: t('devices.col.lastSeen'),
      sortValue: (d) => (d.lastSeen ? Date.parse(d.lastSeen) : 0),
      cell: (d) => (
        <div className="text-xs leading-tight">
          {d.lastSeen ? (
            <>
              <p className="text-ink tnum">{formatDateTimeShort(d.lastSeen, timezone)}</p>
              <p className={d.isOnline ? 'text-ok-fg' : 'text-ink-3'}>{formatAgo(d.lastSeen, now)}</p>
            </>
          ) : (
            <p className="text-ink-3">{t('devices.row.lastSeenNever')}</p>
          )}
        </div>
      ),
    },
  ];
}
