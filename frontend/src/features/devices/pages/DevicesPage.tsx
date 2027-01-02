import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/shared/ui/Tabs';
import { ScreenGroups } from '../components/ScreenGroups';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Page, PageHeader, FilterChip } from '@/shared/ui/Page';
import { DataTable } from '@/shared/ui/DataTable';
import { Button } from '@/shared/ui/Button';
import { EmptyState, ErrorState } from '@/shared/ui/States';
import { Banner } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { useScope } from '@/shared/hooks/useUnits';
import { formatTime } from '@/shared/lib/datetime';
import { DEVICE_SCAN_INTERVAL_MS, OFFLINE_AFTER_MS } from '@/shared/config/realtime';
import { useDevicesQuery } from '../hooks';
import { usePendingPairingsQuery } from '@/features/pairing/hooks';
import { EMPTY_FILTER, filterDevices, type DeviceFilter } from '../logic';
import { DeviceFilters } from '../components/DeviceFilters';
import { buildDeviceColumns } from '../components/deviceColumns';
import { DeviceDetailDrawer } from '../components/DeviceDetailDrawer';
import { IconMonitor, IconLink as IconLinkNav } from '@/shared/ui/icons/nav';
import { IconRefreshCw as IconRefresh, IconRefreshCw } from '@/shared/ui/icons/actions';
import { IconInfo } from '@/shared/ui/icons/status';

/** FE-02 · BE-06 — Danh sách thiết bị theo phạm vi, tự cập nhật trạng thái kết nối. */
export default function DevicesPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const query = useDevicesQuery();
  const pairPerm = usePermission('devices.pair');
  const pendingQ = usePendingPairingsQuery(pairPerm.allowed);
  const pendingCount = pendingQ.data?.length ?? 0;
  // Dashboard có thể mở sẵn bộ lọc Offline: /devices?status=offline
  const initialStatus = params.get('status');
  const [filter, setFilter] = useState<DeviceFilter>(() =>
    initialStatus === 'offline' || initialStatus === 'online' || initialStatus === 'revoked' ? { ...EMPTY_FILTER, status: initialStatus } : EMPTY_FILTER,
  );

  const focusId = params.get('focus');
  const openDevice = (id: string | null): void => {
    const next = new URLSearchParams(params);
    if (id) next.set('focus', id);
    else next.delete('focus');
    setParams(next, { replace: true });
  };

  const devicesInScope = useMemo(() => (query.data ?? []).filter((d) => scope.visibleUnitIds.has(d.unitId)), [query.data, scope.visibleUnitIds]);
  const filtered = useMemo(() => filterDevices(devicesInScope, filter), [devicesInScope, filter]);

  // Chỉ liệt kê đơn vị có trong danh sách thiết bị người dùng thấy.
  const unitOptions = useMemo(() => scope.units.filter((u) => devicesInScope.some((d) => d.unitId === u.id)), [scope.units, devicesInScope]);
  const unitName = (unitId: string): string => scope.units.find((u) => u.id === unitId)?.name ?? unitId;

  const columns = useMemo(
    () => buildDeviceColumns({ unitName, timezone: scope.timezone, now: Date.now(), onOpen: () => undefined }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope.units, scope.timezone],
  );

  const onlineCount = devicesInScope.filter((d) => d.isOnline && !d.isRevoked).length;
  const offlineCount = devicesInScope.filter((d) => !d.isOnline && !d.isRevoked).length;
  const updatedAt = query.dataUpdatedAt ? formatTime(query.dataUpdatedAt, scope.timezone, true) : null;

  return (
    <Page>
      <PageHeader
        title={t('devices.title')}
        srs="FE-02 · BE-06"
        description={params.get('tab') === 'groups'
          ? 'Gom các màn hình cùng đơn vị để dùng chung playlist và lịch phát. Một màn hình có thể thuộc nhiều nhóm.'
          : t('devices.subtitle', { scope: scope.scopeLabel })}
        actions={
          <>
            {updatedAt ? <span className="text-2xs text-ink-3 tnum">{t('devices.updatedAt', { time: updatedAt })}</span> : null}
            <Button size="sm" variant="secondary" iconLeft={<IconRefresh width={14} height={14} />} loading={query.isFetching && !query.isLoading} onClick={() => { void query.refetch(); void client.invalidateQueries({ queryKey: ['screen-groups'] }); }}>
              {t('devices.refresh')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              iconLeft={<IconLinkNav width={14} height={14} />}
              lockedReason={pairPerm.allowed ? null : pairPerm.reason}
              onClick={() => navigate('/devices/pair')}
            >
              {t('devices.empty.action')}
            </Button>
          </>
        }
      />

      {user?.role === 'OPERATOR' ? (
        <Banner tone="info" icon={<IconInfo width={15} height={15} />}>
          {t('devices.operatorScopeNote')}
        </Banner>
      ) : null}

      {pairPerm.allowed && pendingCount > 0 ? (
        <Banner
          tone="accent"
          icon={<IconLinkNav width={15} height={15} />}
          title={pendingCount === 1 ? t('pairing.banner.pendingOne') : t('pairing.banner.pendingMany', { count: pendingCount })}
          action={
            <Button size="sm" variant="accent-outline" onClick={() => navigate('/devices/pair')}>
              {t('pairing.banner.action')}
            </Button>
          }
        />
      ) : null}

      <Tabs value={params.get('tab') === 'groups' ? 'groups' : 'devices'} onValueChange={tab => {
        const next = new URLSearchParams(params);
        if (tab === 'groups') next.set('tab', tab);
        else next.delete('tab');
        setParams(next, { replace: true });
      }}>
        <TabsList label="Quản lý thiết bị">
          <TabsTrigger value="devices" count={devicesInScope.length}>Thiết bị</TabsTrigger>
          <TabsTrigger value="groups">Nhóm màn hình</TabsTrigger>
        </TabsList>
        <TabsContent value="groups" className="mt-4">
          {query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> :
            query.isLoading ? <p role="status">Đang tải thiết bị…</p> : <ScreenGroups devices={devicesInScope} />}
        </TabsContent>
        <TabsContent value="devices" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DeviceFilters filter={filter} onChange={setFilter} units={unitOptions} />
            <div className="flex items-center gap-1.5" role="group" aria-label="Tóm tắt trạng thái">
              <FilterChip active={false} onClick={() => setFilter({ ...filter, status: 'online' })} count={onlineCount}>
                {t('status.online')}
              </FilterChip>
              <FilterChip active={false} onClick={() => setFilter({ ...filter, status: 'offline' })} count={offlineCount}>
                {t('status.offline')}
              </FilterChip>
            </div>
          </div>

          {query.error ? (
            <ErrorState onRetry={() => void query.refetch()} description={query.error instanceof Error ? query.error.message : undefined} />
          ) : (
            <DataTable
              columns={columns}
              rows={filtered}
              rowKey={(d) => d.id}
              loading={query.isLoading}
              error={query.error}
              onRetry={() => void query.refetch()}
              onRowClick={(d) => openDevice(d.id)}
              paginate
              defaultPageSize={15}
              caption={t('devices.title')}
              empty={
                devicesInScope.length === 0 ? (
                  <EmptyState
                    icon={<IconMonitor width={20} height={20} />}
                    title={t('devices.empty.title')}
                    description={t('devices.empty.description')}
                    action={
                      pairPerm.allowed ? (
                        <Button size="sm" variant="primary" onClick={() => navigate('/devices/pair')}>
                          {t('devices.empty.action')}
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <EmptyState
                    compact
                    title={t('devices.empty.filtered')}
                    action={
                      <Button size="sm" variant="secondary" onClick={() => setFilter(EMPTY_FILTER)}>
                        {t('devices.empty.clear')}
                      </Button>
                    }
                  />
                )
              }
            />
          )}

          <p className="flex items-center gap-1.5 text-2xs text-ink-3">
            <IconRefreshCw width={11} height={11} aria-hidden="true" />
            {t('devices.realtime.note', { sec: DEVICE_SCAN_INTERVAL_MS / 1000, offline: OFFLINE_AFTER_MS / 1000 })}
          </p>

        </TabsContent>
      </Tabs>

      <DeviceDetailDrawer deviceId={focusId} onClose={() => openDevice(null)} />
    </Page>
  );
}
