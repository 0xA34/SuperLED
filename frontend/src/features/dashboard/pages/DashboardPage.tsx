import { DownloadWaitBadge } from '@/shared/ui/WorkflowBadges';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page, PageHeader } from '@/shared/ui/Page';
import { StatCard } from '@/shared/ui/StatCard';
import { Banner, ErrorState, KpiSkeleton, SkeletonText } from '@/shared/ui/States';
import { Button } from '@/shared/ui/Button';
import { t } from '@/shared/i18n';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { useScope } from '@/shared/hooks/useUnits';
import { formatBytes } from '@/shared/lib/format';
import { formatTime } from '@/shared/lib/datetime';
import { DEVICE_SCAN_INTERVAL_MS } from '@/shared/config/realtime';
import { useDevicesQuery } from '@/features/devices/hooks';
import { useMediaQuery } from '@/features/media/hooks';
import { usePendingPairingsQuery, useBackendPendingCount } from '@/features/pairing/hooks';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { useOpenIncidentsQuery, useSchedulesForEngineQuery, useDashboardPlaylistsQuery } from '../hooks';
import { aggregateDashboard } from '../aggregate';
import { joinPlaylistsWithMedia } from '@/shared/lib/schedule-adapt';
import { DeviceStatusChart } from '../components/DeviceStatusChart';
import { StorageByUnitChart } from '../components/StorageByUnitChart';
import { NowPlayingPanel } from '../components/NowPlayingPanel';
import { OpenIncidentsPanel } from '../components/OpenIncidentsPanel';
import { IconRefreshCw } from '@/shared/ui/icons/actions';
import { IconCalendarClock, IconLink } from '@/shared/ui/icons/nav';
import { IconHardDrive } from '@/shared/ui/icons/extra';
import { IconInfo, IconWifi, IconWifiOff } from '@/shared/ui/icons/status';

/**
 * FE-01 — Dashboard tổng quan phòng điều khiển.
 * Mọi số liệu tính bằng hàm thuần aggregateDashboard() từ đúng nguồn của trang Thiết bị + kho Media
 * trong phạm vi ScopePicker → luôn khớp khi đổi phạm vi (có unit test).
 */
export default function DashboardPage() {
  const navigate = useNavigate();
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const pairPerm = usePermission('devices.pair');

  const devicesQ = useDevicesQuery();
  const mediaQ = useMediaQuery();
  const pendingQ = usePendingPairingsQuery(pairPerm.allowed && MOCK_ENABLED);
  const backendPending = useBackendPendingCount(pairPerm.allowed);
  const incidentsQ = useOpenIncidentsQuery();
  const schedulesQ = useSchedulesForEngineQuery();
  const playlistsQ = useDashboardPlaylistsQuery();
  const [tick, setTick] = useState(0);

  const now = useMemo(() => new Date(), [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = devicesQ.isLoading || mediaQ.isLoading;
  const error = devicesQ.error ?? mediaQ.error;

  const agg = useMemo(() => {
    if (!devicesQ.data || !mediaQ.data) return null;
    const media = mediaQ.data.media;
    const playlists = joinPlaylistsWithMedia(playlistsQ.data ?? [], media);
    return aggregateDashboard({
      devices: devicesQ.data,
      media,
      schedules: schedulesQ.data?.schedules ?? [],
      playlists,
      contentDefaults: schedulesQ.data?.defaults ?? new Map(),
      units: scope.units,
      visibleUnitIds: scope.visibleUnitIds,
      now,
    });
  }, [devicesQ.data, mediaQ.data, schedulesQ.data, playlistsQ.data, scope.units, scope.visibleUnitIds, now]);

  const unitName = (unitId: string): string => scope.units.find((u) => u.id === unitId)?.name ?? unitId;
  const pendingCount = pairPerm.allowed ? MOCK_ENABLED ? (pendingQ.data ?? []).length : backendPending.data?.count ?? 0 : 0;
  const updatedAt = devicesQ.dataUpdatedAt ? formatTime(devicesQ.dataUpdatedAt, scope.timezone, true) : null;
  const mediaCountInScope = agg?.mediaCount ?? 0;

  const refreshAll = (): void => {
    void devicesQ.refetch();
    void mediaQ.refetch();
    void incidentsQ.refetch();
    void schedulesQ.refetch();
    void playlistsQ.refetch();
    if (pairPerm.allowed) { if (MOCK_ENABLED) void pendingQ.refetch(); else void backendPending.refetch(); }
    setTick((x) => x + 1);
  };
  const refreshing = devicesQ.isFetching || mediaQ.isFetching || incidentsQ.isFetching;

  return (
    <Page>
      <PageHeader
        title={t('dashboard.title')}
        srs="FE-01"
        description={t('dashboard.subtitle', { scope: scope.scopeLabel })}
        actions={
          <>
            {updatedAt ? <span className="text-2xs text-ink-3 tnum">{t('dashboard.updatedAt', { time: updatedAt })}</span> : null}
            <Button size="sm" variant="secondary" iconLeft={<IconRefreshCw width={14} height={14} />} loading={refreshing && !loading} onClick={refreshAll}>
              {refreshing && !loading ? t('dashboard.refreshing') : t('dashboard.refresh')}
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState onRetry={refreshAll} description={error instanceof Error ? error.message : undefined} title={t('dashboard.errorTitle')} />
      ) : loading || !agg ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <KpiSkeleton key={i} />
          ))}
          <div className="panel col-span-full p-4">
            <SkeletonText lines={5} />
          </div>
        </div>
      ) : (
        <>
          {devicesQ.data?.some((d) => d.waitingDownloadWindow && scope.visibleUnitIds.has(d.unitId)) && <div><DownloadWaitBadge /> <span className="text-sm text-ink-2">{t('downloadPolicyPage.waitingCount', {count:devicesQ.data.filter((d)=>d.waitingDownloadWindow&&scope.visibleUnitIds.has(d.unitId)).length})}</span></div>}
          {user?.role === 'OPERATOR' ? (
            <Banner tone="info" icon={<IconInfo width={15} height={15} />}>
              {t('dashboard.operatorNote')}
            </Banner>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Chỉ số chính">
            <StatCard
              label={t('dashboard.kpi.online')}
              value={agg.online}
              tone="ok"
              icon={<IconWifi width={16} height={16} />}
              sub={
                <>
                  {t('dashboard.kpi.ofTotal', { total: agg.deviceCount })} · {t('dashboard.kpi.offline')}: {agg.offline}
                </>
              }
              to="/devices"
              ariaLabel={`${t('dashboard.kpi.online')}: ${agg.online}/${agg.deviceCount}`}
            />
            <StatCard
              label={t('dashboard.kpi.offline')}
              value={agg.offline}
              tone={agg.offline > 0 ? 'danger' : 'idle'}
              icon={<IconWifiOff width={16} height={16} />}
              sub={t('dashboard.kpi.devicesTotal', { count: agg.deviceCount })}
              to="/devices?status=offline"
              ariaLabel={`${t('dashboard.kpi.offline')}: ${agg.offline}`}
            />
            <StatCard
              label={t('dashboard.kpi.storage')}
              value={formatBytes(agg.mediaUsedBytes)}
              tone="info"
              icon={<IconHardDrive width={16} height={16} />}
              sub={t('dashboard.kpi.mediaTotal', { count: agg.mediaCount })}
              to="/media"
              ariaLabel={`${t('dashboard.kpi.storage')}: ${formatBytes(agg.mediaUsedBytes)}`}
            />
            <StatCard
              label={t('dashboard.kpi.activeSchedules')}
              value={agg.activeSchedules}
              tone="accent"
              icon={<IconCalendarClock width={16} height={16} />}
              sub={t('dashboard.kpi.engineBreakdown', {
                schedules: agg.activeSchedules,
                defaults: agg.defaultContentDevices,
                pending: agg.pendingIntegrationDevices,
              })}
              to="/schedules"
              ariaLabel={`${t('dashboard.kpi.activeSchedules')}: ${agg.activeSchedules}`}
            />
          </div>

          {pairPerm.allowed ? (
            <button
              type="button"
              onClick={() => navigate('/devices/pair')}
              className="panel panel-accent flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:border-accent-line hover:bg-surface-2"
              aria-label={`${t('dashboard.waitingPairing')}: ${pendingCount} — ${t('dashboard.waitingPairingSub')}`}
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-md border border-accent-line bg-accent-soft text-accent-text">
                  <IconLink width={16} height={16} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{t('dashboard.waitingPairing')}</span>
                  <span className="block text-xs text-ink-3">{t('dashboard.waitingPairingSub')}</span>
                </span>
              </span>
              <span className="text-2xl font-semibold text-ink tnum">{pendingCount}</span>
            </button>
          ) : (
            <p className="text-2xs text-ink-3">{t('dashboard.waitingPairingHidden')}</p>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section aria-label={t('dashboard.chartDevices')} className="panel p-4">
              <h2 className="mb-2 text-sm font-semibold text-ink">{t('dashboard.chartDevices')}</h2>
              <DeviceStatusChart byUnit={agg.byUnit} />
            </section>
            <section aria-label={t('dashboard.chartStorage')} className="panel p-4">
              <h2 className="mb-2 text-sm font-semibold text-ink">{t('dashboard.chartStorage')}</h2>
              <StorageByUnitChart byUnit={agg.byUnit} mediaCount={mediaCountInScope} />
            </section>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <NowPlayingPanel
              devices={agg.devices}
              picks={agg.picks}
              unitName={unitName}
              timezone={scope.timezone}
              loading={false}
              now={now.getTime()}
            />
            <OpenIncidentsPanel
              incidents={incidentsQ.data ?? []}
              loading={incidentsQ.isLoading}
              error={incidentsQ.error}
              onRetry={() => void incidentsQ.refetch()}
              unitName={unitName}
              timezone={scope.timezone}
              onViewAll={() => navigate('/alerts')}
            />
          </div>

          <p className="text-2xs text-ink-3 tnum">
            {t('devices.realtime.note', { sec: DEVICE_SCAN_INTERVAL_MS / 1000, offline: 35 })}
          </p>
        </>
      )}
    </Page>
  );
}
