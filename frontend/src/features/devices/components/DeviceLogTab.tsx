import type { DeviceEventDto } from '../types';
import { t } from '@/shared/i18n';
import { formatDateTime } from '@/shared/lib/datetime';
import { ErrorState, EmptyState, SkeletonText } from '@/shared/ui/States';
import { StatusBadge, type Tone } from '@/shared/ui/StatusBadge';
import { IconWifi, IconWifiOff, IconCheck, IconCircleX, IconClock } from '@/shared/ui/icons/status';
import { IconLock, IconPlay } from '@/shared/ui/icons/actions';
import { IconLink, IconLink as IconLinkNav } from '@/shared/ui/icons/nav';

const TYPE_META: Record<DeviceEventDto['type'], { key: string; tone: Tone; icon: JSX.Element }> = {
  HEARTBEAT: { key: 'devices.detail.log.heartbeat', tone: 'idle', icon: <IconClock width={12} height={12} /> },
  ONLINE: { key: 'devices.detail.log.online', tone: 'ok', icon: <IconWifi width={12} height={12} /> },
  OFFLINE: { key: 'devices.detail.log.offline', tone: 'warn', icon: <IconWifiOff width={12} height={12} /> },
  SYNC_OK: { key: 'devices.detail.log.syncOk', tone: 'ok', icon: <IconCheck width={12} height={12} /> },
  SYNC_FAIL: { key: 'devices.detail.log.syncFail', tone: 'danger', icon: <IconCircleX width={12} height={12} /> },
  REVOKED: { key: 'devices.detail.log.revoked', tone: 'warn', icon: <IconLock width={12} height={12} /> },
  PAIRED: { key: 'devices.detail.log.paired', tone: 'info', icon: <IconLinkNav width={12} height={12} /> },
  PLAYBACK: { key: 'devices.detail.log.heartbeat', tone: 'info', icon: <IconPlay width={12} height={12} /> },
};

/** Tab Nhật ký: các sự kiện gần nhất của thiết bị (mock). */
export function DeviceLogTab({
  events,
  loading,
  error,
  onRetry,
  timezone,
}: {
  events: DeviceEventDto[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  timezone: string;
}) {
  if (loading) {
    return (
      <div className="flex flex-col gap-2">
        <SkeletonText lines={5} />
      </div>
    );
  }
  if (error) {
    return <ErrorState compact onRetry={onRetry} />;
  }
  if (events.length === 0) {
    return <EmptyState compact icon={<IconLink width={18} height={18} />} title={t('devices.detail.log.empty')} />;
  }
  return (
    <ol className="flex flex-col">
      {events.map((ev, i) => {
        const meta = TYPE_META[ev.type];
        return (
          <li key={ev.id} className="flex gap-3 border-l border-line pb-3 pl-3 last:pb-0">
            <span className="relative -ml-[21px] mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-3">
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge tone={meta.tone} size="sm" icon={meta.icon}>
                  {ev.type === 'SYNC_OK' || ev.type === 'SYNC_FAIL'
                    ? t(meta.key as 'devices.detail.log.syncOk', { n: ev.version ?? '?' })
                    : t(meta.key as 'devices.detail.log.heartbeat')}
                </StatusBadge>
                {ev.type === 'PLAYBACK' && ev.message ? <span className="truncate text-xs text-ink-2">{ev.message}</span> : null}
              </div>
              {ev.message && ev.type !== 'PLAYBACK' ? <p className="mt-1 text-xs text-ink-2">{ev.message}</p> : null}
              <p className="mt-0.5 text-2xs text-ink-3 tnum">{formatDateTime(ev.at, timezone, true)}</p>
            </div>
            {i === 0 ? <span className="sr-only">{t('devices.detail.log.title')}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
