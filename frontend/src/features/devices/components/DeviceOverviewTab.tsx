import type { DeviceDto } from '../types';
import { t } from '@/shared/i18n';
import { formatAgo, formatDateTime } from '@/shared/lib/datetime';
import { formatBytes, formatPercent } from '@/shared/lib/format';
import { DetailList, DetailRow } from '@/shared/ui/Drawer';
import { Banner } from '@/shared/ui/States';
import { DeviceStatusBadge } from '@/shared/ui/StatusBadge';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { ProgressBar } from '@/shared/ui/ProgressBar';
import { InfoNote } from '@/shared/ui/WorkflowBadges';
import { IconWifiOff } from '@/shared/ui/icons/status';
import { IconPlay } from '@/shared/ui/icons/actions';

/** Tab Tổng quan của Drawer chi tiết thiết bị (FE-02): trạng thái, heartbeat, thông số, dung lượng, nội dung đang phát. */
export function DeviceOverviewTab({ device, timezone, now }: { device: DeviceDto; timezone: string; now: number }) {
  const usedPct = device.freeBytes !== null && device.totalBytes ? 100 - (device.freeBytes / device.totalBytes) * 100 : null;
  const pb = device.currentPlayback;
  return (
    <div className="flex flex-col gap-4">
      {device.isRevoked ? (
        <Banner tone="warn" title={t('devices.revoke.pendingTitle')}>
          {t('devices.revoke.pendingNote')}
        </Banner>
      ) : !device.isOnline ? (
        <Banner tone="warn" icon={<IconWifiOff width={15} height={15} />}>
          {t('devices.detail.overview.offlineNote')}
        </Banner>
      ) : null}

      <DetailList>
        <DetailRow label={t('devices.detail.overview.connection')}>
          {device.isRevoked ? (
            <StatusBadge tone="warn" icon={<span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden="true" />}>
              {t('status.waitingDevice')}
            </StatusBadge>
          ) : (
            <DeviceStatusBadge online={device.isOnline} />
          )}
        </DetailRow>
        <DetailRow label={t('devices.detail.overview.lastSeen')}>
          <span className="tnum">
            {device.lastSeen ? `${formatDateTime(device.lastSeen, timezone, true)} · ${formatAgo(device.lastSeen, now)}` : t('devices.row.lastSeenNever')}
          </span>
        </DetailRow>
        <DetailRow label={t('devices.detail.overview.heartbeat')}>
          {device.isOnline ? '15–30 giây/lần' : '—'}
        </DetailRow>
        <DetailRow label={t('devices.detail.overview.ip')} mono>{device.ipAddress}</DetailRow>
        <DetailRow label={t('devices.detail.overview.sdk')}>{device.androidSdk}</DetailRow>
        <DetailRow label={t('devices.detail.overview.resolution')}>{device.screenResolution}</DetailRow>
        <DetailRow label={t('devices.detail.overview.model')}>{device.model}</DetailRow>
        <DetailRow label={t('devices.detail.overview.hardwareId')} mono>{device.hardwareId}</DetailRow>
        <DetailRow label={t('devices.detail.overview.freeSpace')}>
          {device.freeBytes !== null && device.totalBytes ? (
            <div className="w-52">
              <p className="tnum">
                {t('devices.detail.overview.freeSpaceOf', { free: formatBytes(device.freeBytes), total: formatBytes(device.totalBytes) })}
              </p>
              <ProgressBar
                value={usedPct ?? 0}
                size="sm"
                tone={(usedPct ?? 0) > 85 ? 'danger' : (usedPct ?? 0) > 70 ? 'warn' : 'ok'}
                label={`${t('devices.detail.overview.freeSpace')} ${formatPercent(device.freeBytes, device.totalBytes)}`}
                className="mt-1.5"
              />
            </div>
          ) : (
            '—'
          )}
        </DetailRow>
      </DetailList>

      <section aria-label={t('devices.detail.overview.currentPlayback')}>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-3">{t('devices.detail.overview.currentPlayback')}</h3>
        {pb ? (
          <div className="rounded-md border border-line bg-surface-2 p-3">
            <div className="flex items-start gap-2">
              <IconPlay width={14} height={14} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{pb.contentName}</p>
                <p className="mt-0.5 text-xs text-ink-3">
                  {pb.playlistName} · {t(`dashboard.source${pb.source === 'schedule' ? 'Schedule' : pb.source === 'announcement' ? 'Announcement' : pb.source === 'default' ? 'Default' : 'Idle'}` as 'dashboard.sourceSchedule')}
                </p>
              </div>
              {pb.version !== null ? <span className="shrink-0 font-mono text-2xs text-ink-3">v{pb.version}</span> : null}
            </div>
            <p className="mt-2 text-2xs text-ink-3 tnum">{t('devices.detail.overview.reportedAt')}: {formatDateTime(pb.reportedAt, timezone, true)}</p>
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-line px-3 py-4 text-center text-xs text-ink-3">{t('devices.detail.overview.noPlayback')}</p>
        )}
      </section>

      {device.isOnline ? null : <InfoNote tone="idle">{t('dashboard.currentPlayingOfflineNote', { time: device.lastSeen ? formatDateTime(device.lastSeen, timezone) : '—' })}</InfoNote>}
    </div>
  );
}
