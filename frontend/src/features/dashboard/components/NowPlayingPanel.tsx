import { Link } from 'react-router-dom';
import { t } from '@/shared/i18n';
import { formatDateTime, formatAgo } from '@/shared/lib/datetime';
import { DeviceStatusBadge, StatusBadge } from '@/shared/ui/StatusBadge';
import { EmptyState, SkeletonText } from '@/shared/ui/States';
import { InfoNote } from '@/shared/ui/WorkflowBadges';
import type { DeviceDto } from '@/features/devices/types';
import { IconWifiOff, IconInfo } from '@/shared/ui/icons/status';
import { IconChevronRight, IconPlay } from '@/shared/ui/icons/actions';

/**
 * Khối "Đang phát lúc này" (FE-01):
 * - Phân biệt rõ 2 nguồn: "Lịch dự kiến (máy chủ đã giao)" = release đã giao cho Box
 *   vs "Thực phát (Box báo)" = currentPlayback do Box gửi trong heartbeat.
 * - Box Offline vẫn giữ giá trị cuối + thời điểm báo (NT-04).
 */
export function NowPlayingPanel({
  devices,
  unitName,
  timezone,
  loading,
  now,
}: {
  devices: DeviceDto[];
  unitName: (unitId: string) => string;
  timezone: string;
  loading: boolean;
  now: number;
}) {
  const active = devices.filter((d) => !d.isRevoked);
  return (
    <section aria-label={t('dashboard.currentPlaying')} className="panel flex flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('dashboard.currentPlaying')}</h2>
          <p className="mt-0.5 text-xs text-ink-3">{t('dashboard.currentPlayingHint')}</p>
        </div>
        <Link to="/devices" className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-accent-text hover:underline">
          {t('dashboard.viewAll')} <IconChevronRight width={13} height={13} aria-hidden="true" />
        </Link>
      </div>

      <div className="p-3">
        {loading ? (
          <SkeletonText lines={5} />
        ) : active.length === 0 ? (
          <EmptyState compact icon={<IconPlay width={18} height={18} />} title={t('dashboard.currentPlayingEmpty')} />
        ) : (
          <ul className="flex flex-col gap-2">
            {active.slice(0, 6).map((d) => {
              const pb = d.currentPlayback;
              return (
                <li key={d.id} className="rounded-md border border-line bg-surface-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-medium text-ink">{d.name}</span>
                      <span className="shrink-0 text-2xs text-ink-3">{unitName(d.unitId)}</span>
                    </div>
                    <DeviceStatusBadge online={d.isOnline} size="sm" />
                  </div>

                  <div className="mt-2 grid grid-cols-1 gap-x-3 gap-y-1.5 text-xs sm:grid-cols-2">
                    <div>
                      <p className="text-2xs uppercase tracking-wide text-ink-3">{t('dashboard.actualPlaying')}</p>
                      {pb ? (
                        <p className="mt-0.5 flex items-center gap-1 text-ink">
                          <IconPlay width={12} height={12} className="shrink-0 text-accent-text" aria-hidden="true" />
                          <span className="truncate font-medium" title={pb.contentName}>{pb.contentName}</span>
                        </p>
                      ) : (
                        <p className="mt-0.5 text-ink-3">{t('dashboard.noPlaybackReported')}</p>
                      )}
                    </div>
                    <div>
                      <p className="text-2xs uppercase tracking-wide text-ink-3">{t('dashboard.scheduledReleased')}</p>
                      <p className="mt-0.5 text-ink">
                        {d.releaseDeliveredVersion !== null ? (
                          <StatusBadge tone="info" size="sm">
                            {t('dashboard.releaseVersion', { n: d.releaseDeliveredVersion })}
                          </StatusBadge>
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                        {pb?.playlistName ? <span className="ml-1.5 text-ink-3">· {pb.playlistName}</span> : null}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 flex items-center gap-1.5 text-2xs tnum">
                    {d.isOnline ? (
                      <span className="text-ink-3">{t('dashboard.lastReported', { time: pb ? `${formatDateTime(pb.reportedAt, timezone, true)}` : '—' })}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-warn-fg">
                        <IconWifiOff width={11} height={11} aria-hidden="true" />
                        {t('dashboard.currentPlayingOfflineNote', { time: pb ? formatDateTime(pb.reportedAt, timezone, true) : d.lastSeen ? formatDateTime(d.lastSeen, timezone, true) : '—' })}
                      </span>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {active.length > 6 ? (
        <div className="border-t border-line px-4 py-2">
          <InfoNote tone="idle">{t('dashboard.moreDevices', { count: active.length - 6, ago: formatAgo(new Date(now), now) })}</InfoNote>
        </div>
      ) : null}
      {active.some((d) => !d.isOnline) ? (
        <div className="border-t border-line px-4 py-2">
          <Bannerish />
        </div>
      ) : null}
    </section>
  );
}

function Bannerish() {
  return (
    <InfoNote tone="warn" icon={<IconInfo width={13} height={13} />}>
      {t('dashboard.offlineKeepsLast')}
    </InfoNote>
  );
}
