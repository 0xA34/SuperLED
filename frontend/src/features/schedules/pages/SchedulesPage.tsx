import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Select, Input } from '@/shared/ui/Field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/Tabs';
import { Banner, ErrorState, SkeletonText, EmptyState } from '@/shared/ui/States';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { t } from '@/shared/i18n';
import { formatTime, isoDateInTz } from '@/shared/lib/datetime';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { useScope } from '@/shared/hooks/useUnits';
import { findConflicts } from '@/shared/schedule-engine';
import { useDevicesQuery } from '@/features/devices/hooks';
import { useMediaQuery } from '@/features/media/hooks';
import { usePlaylistsQuery } from '@/features/playlists/hooks';
import { useDeleteScheduleMutation, useSchedulesQuery } from '../hooks';
import { ScheduleListView } from '../components/ScheduleListView';
import { ScheduleWeekView } from '../components/ScheduleWeekView';
import { ScheduleTimelineView } from '../components/ScheduleTimelineView';
import { SchedulePreviewView } from '../components/SchedulePreviewView';
import { ScheduleFormDrawer } from '../components/ScheduleFormDrawer';
import { DefaultContentPanel } from '../components/DefaultContentPanel';
import { BackendPlanTools } from '../components/BackendPlanTools';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { toRule } from '../logic';
import type { ScheduleDto } from '../types';
import { IconPlus, IconRefreshCw } from '@/shared/ui/icons/actions';
import { IconCalendarClock } from '@/shared/ui/icons/nav';
import { IconTriangleAlert } from '@/shared/ui/icons/status';

type TabKey = 'week' | 'timeline' | 'list' | 'preview';

/**
 * FE-04 · BE-09 · NT-02 — Lịch phát: 4 cách xem (tuần, dòng thời gian, danh sách, nội dung tại thời điểm),
 * form tạo/sửa có cảnh báo xung đột realtime, nội dung mặc định theo đơn vị.
 */
export default function SchedulesPage() {
  const [params, setParams] = useSearchParams();
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const schedulesQ = useSchedulesQuery();
  const devicesQ = useDevicesQuery();
  const playlistsQ = usePlaylistsQuery();
  const mediaQ = useMediaQuery();
  const managePerm = usePermission('schedules.manage');
  const deleteMut = useDeleteScheduleMutation();

  const focusId = params.get('focus');
  const [tab, setTab] = useState<TabKey>('week');
  const [unitFilter, setUnitFilter] = useState(params.get('unit') ?? '');
  const [deviceFilter, setDeviceFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const presetGroup = params.get('group');
  const [editing, setEditing] = useState<ScheduleDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduleDto | null>(null);

  const allSchedules = useMemo(() => schedulesQ.data?.schedules ?? [], [schedulesQ.data]);
  const defaultContentMap = useMemo(() => schedulesQ.data?.defaultContent ?? {}, [schedulesQ.data]);
  const devices = useMemo(() => devicesQ.data ?? [], [devicesQ.data]);
  const playlists = useMemo(() => playlistsQ.data?.playlists ?? [], [playlistsQ.data]);
  const media = useMemo(() => mediaQ.data?.media ?? [], [mediaQ.data]);

  const visibleSchedules = useMemo(
    () => allSchedules.filter((s) => scope.visibleUnitIds.has(s.unitId)),
    [allSchedules, scope.visibleUnitIds],
  );

  const devicesById = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);
  const playlistsById = useMemo(() => new Map(playlists.map((p) => [p.id, p])), [playlists]);

  const unitOptions = useMemo(
    () => scope.units.filter((u) => visibleSchedules.some((s) => s.unitId === u.id) || devices.some((d) => d.unitId === u.id)),
    [scope.units, visibleSchedules, devices],
  );

  // Đơn vị đang xem: ưu tiên lựa chọn → focus (schedule từ palette) → đơn vị đầu trong phạm vi.
  const focusSchedule = focusId ? visibleSchedules.find((s) => s.id === focusId) : undefined;
  const effectiveUnitId = useMemo(() => {
    if (unitFilter && unitOptions.some((u) => u.id === unitFilter)) return unitFilter;
    if (focusSchedule) return focusSchedule.unitId;
    if (scope.currentUnitId) return scope.currentUnitId;
    return unitOptions[0]?.id ?? '';
  }, [unitFilter, unitOptions, focusSchedule, scope.currentUnitId]);

  const unitName = scope.units.find((u) => u.id === effectiveUnitId)?.name ?? effectiveUnitId;
  const unitTimezone = scope.units.find((u) => u.id === effectiveUnitId)?.timezone ?? scope.timezone;

  const schedulesForUnit = useMemo(
    () => visibleSchedules.filter((s) => s.unitId === effectiveUnitId),
    [visibleSchedules, effectiveUnitId],
  );
  const filteredBySearch = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? visibleSchedules.filter((s) => [s.title, s.groupName ?? ''].some(v => v.toLowerCase().includes(q))) : visibleSchedules;
    return list.slice().sort((a, b) => a.unitId.localeCompare(b.unitId) || a.startMin - b.startMin || a.title.localeCompare(b.title, 'vi'));
  }, [visibleSchedules, search]);

  const unitDevices = useMemo(
    () => devices.filter((d) => d.unitId === effectiveUnitId && !d.isRevoked),
    [devices, effectiveUnitId],
  );
  const effectiveDeviceId = useMemo(() => {
    if (deviceFilter && unitDevices.some((d) => d.id === deviceFilter)) return deviceFilter;
    if (focusSchedule?.deviceId && unitDevices.some((d) => d.id === focusSchedule.deviceId)) return focusSchedule.deviceId;
    return unitDevices[0]?.id ?? '';
  }, [deviceFilter, unitDevices, focusSchedule]);
  const effectiveDevice = unitDevices.find((d) => d.id === effectiveDeviceId);

  // Ngày hôm nay + Thứ Hai tuần này theo múi giờ đơn vị.
  const todayKey = isoDateInTz(new Date(), unitTimezone);
  const mondayKeyInit = useMemo(() => {
    const [y = 1970, m = 1, d = 1] = todayKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = dt.getUTCDay() === 0 ? 7 : dt.getUTCDay();
    dt.setUTCDate(dt.getUTCDate() - (dow - 1));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }, [todayKey]);
  const [mondayByUnit, setMondayByUnit] = useState<Record<string, string>>({});
  const mondayKey = mondayByUnit[effectiveUnitId] ?? mondayKeyInit;
  const [dateKeyByUnit, setDateKeyByUnit] = useState<Record<string, string>>({});
  const timelineDateKey = dateKeyByUnit[effectiveUnitId] ?? todayKey;

  const conflicts = useMemo(
    () => findConflicts(visibleSchedules.map(toRule)),
    [visibleSchedules],
  );

  const canManage = managePerm.allowed && Boolean(effectiveUnitId) && scope.writableUnitIds.has(effectiveUnitId);
  const lockedReason = managePerm.allowed ? t('schedules.noManage') : managePerm.reason;

  const openCreate = (): void => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (s: ScheduleDto): void => {
    setEditing(s);
    setFormOpen(true);
  };

  const confirmDelete = (): void => {
    if (!deleteTarget) return;
    deleteMut.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
  };

  const loading = schedulesQ.isLoading || devicesQ.isLoading || playlistsQ.isLoading;
  const updatedAt = schedulesQ.dataUpdatedAt ? formatTime(schedulesQ.dataUpdatedAt, unitTimezone, true) : null;

  return (
    <Page>
      <PageHeader
        title={t('schedules.title')}
        srs="FE-04 · BE-09 · NT-02"
        description={t('schedules.subtitle')}
        actions={
          <>
            {updatedAt ? <span className="text-2xs text-ink-3">{t('schedules.updatedAt', { time: updatedAt })}</span> : null}
            <Button
              size="sm"
              variant="secondary"
              iconLeft={<IconRefreshCw width={14} height={14} />}
              onClick={() => {
                void schedulesQ.refetch();
                void devicesQ.refetch();
                void playlistsQ.refetch();
              }}
            >
              {t('schedules.refresh')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              iconLeft={<IconPlus width={14} height={14} />}
              disabled={!managePerm.allowed || !effectiveUnitId}
              lockedReason={managePerm.allowed ? null : managePerm.reason}
              onClick={openCreate}
            >
              {t('schedules.createButton')}
            </Button>
          </>
        }
      />

      {focusId ? (
        <Banner tone="info" action={<button type="button" className="text-xs font-medium underline" onClick={() => { const next = new URLSearchParams(params); next.delete('focus'); setParams(next, { replace: true }); }}>{t('common.actions.close')}</button>}>
          {focusSchedule ? `${focusSchedule.title} · ${t('schedules.list.col.time')}: ${Math.floor(focusSchedule.startMin / 60)}:${String(focusSchedule.startMin % 60).padStart(2, '0')}` : t('common.state.notFoundTitle')}
        </Banner>
      ) : null}

      {conflicts.length > 0 ? (
        <Banner tone="warn" icon={<IconTriangleAlert width={15} height={15} />} title={t('schedules.form.conflictTitle')}>
          {t('schedules.filter.conflictBanner', { count: conflicts.length })}
        </Banner>
      ) : null}

      {!managePerm.allowed ? <Banner tone="idle">{managePerm.reason}</Banner> : null}

      {schedulesQ.error ? (
        <ErrorState onRetry={() => void schedulesQ.refetch()} description={schedulesQ.error instanceof Error ? schedulesQ.error.message : undefined} />
      ) : loading ? (
        <div className="panel p-5"><SkeletonText lines={8} /></div>
      ) : unitOptions.length === 0 ? (
        <EmptyState icon={<IconCalendarClock width={20} height={20} />} title={t('schedules.filter.noUnitInScope')} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
              {t('schedules.filter.unit')}
              <Select
                value={effectiveUnitId}
                onChange={(e) => setUnitFilter(e.target.value)}
                className="w-64"
                aria-label={t('schedules.filter.unit')}
              >
                {unitOptions.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
              {t('schedules.filter.device')}
              <Select
                value={effectiveDeviceId}
                disabled={unitDevices.length === 0}
                onChange={(e) => setDeviceFilter(e.target.value)}
                className="w-64"
                aria-label={t('schedules.filter.device')}
              >
                {unitDevices.length === 0 ? <option value="">{t('schedules.filter.deviceNone')}</option> : null}
                {unitDevices.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
              {t('common.actions.search')}
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('schedules.filter.searchPlaceholder')}
                className="w-56"
              />
            </label>
          </div>

          <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
            <TabsList label={t('schedules.title')}>
              <TabsTrigger value="week">{t('schedules.tab.week')}</TabsTrigger>
              <TabsTrigger value="timeline">{t('schedules.tab.timeline')}</TabsTrigger>
              <TabsTrigger value="list" count={filteredBySearch.length}>{t('schedules.tab.list')}</TabsTrigger>
              <TabsTrigger value="preview">{t('schedules.tab.preview')}</TabsTrigger>
            </TabsList>

            <TabsContent value="week" className="mt-3">
              {effectiveUnitId ? (
                <ScheduleWeekView
                  schedules={visibleSchedules}
                  devices={devices}
                  unitId={effectiveUnitId}
                  unitName={unitName}
                  mondayKey={mondayKey}
                  timezone={unitTimezone}
                  todayKey={todayKey}
                  onMondayChange={(k) => setMondayByUnit((prev) => ({ ...prev, [effectiveUnitId]: k }))}
                />
              ) : null}
            </TabsContent>

            <TabsContent value="timeline" className="mt-3">
              {effectiveUnitId && effectiveDevice ? (
                <ScheduleTimelineView
                  schedules={schedulesForUnit}
                  unitId={effectiveUnitId}
                  deviceId={effectiveDevice.id}
                  deviceName={effectiveDevice.name}
                  dateKey={timelineDateKey}
                  timezone={unitTimezone}
                  onDateKeyChange={(k) => setDateKeyByUnit((prev) => ({ ...prev, [effectiveUnitId]: k }))}
                />
              ) : (
                <EmptyState compact icon={<IconCalendarClock width={18} height={18} />} title={t('schedules.timeline.empty')} />
              )}
            </TabsContent>

            <TabsContent value="list" className="mt-3">
              <ScheduleListView
                schedules={filteredBySearch}
                devicesById={devicesById}
                playlistsById={playlistsById}
                canManage={canManage}
                lockedReason={lockedReason}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
              />
            </TabsContent>

            <TabsContent value="preview" className="mt-3">
              {effectiveUnitId ? (
                <SchedulePreviewView
                  unitId={effectiveUnitId}
                  unitName={unitName}
                  timezone={unitTimezone}
                  schedules={visibleSchedules}
                  devices={devices}
                  playlists={playlists}
                  media={media}
                  defaultContent={defaultContentMap[effectiveUnitId] ?? null}
                />
              ) : null}
            </TabsContent>
          </Tabs>

          {effectiveUnitId && !MOCK_ENABLED ? <BackendPlanTools key={effectiveUnitId} unitId={effectiveUnitId} timezone={unitTimezone} canManage={canManage && user?.role !== 'OPERATOR'} /> : effectiveUnitId ? (
            <DefaultContentPanel
              unitId={effectiveUnitId}
              unitName={unitName}
              current={defaultContentMap[effectiveUnitId] ?? null}
              playlists={playlists}
              canManage={canManage}
              lockedReason={lockedReason}
            />
          ) : null}
        </>
      )}

      <ScheduleFormDrawer
        open={formOpen || Boolean(presetGroup && unitFilter === effectiveUnitId && canManage)}
        presetGroup={presetGroup}
        onOpenChange={open => {
          setFormOpen(open);
          if (!open && presetGroup) {
            const next = new URLSearchParams(params);
            next.delete('group');
            next.delete('unit');
            setParams(next, { replace: true });
          }
        }}
        editing={editing}
        schedules={visibleSchedules}
        defaultUnitId={effectiveUnitId || null}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={deleteTarget ? t('schedules.list.deleteTitle', { title: deleteTarget.title }) : ''}
        description={t('schedules.list.deleteDesc')}
        confirmLabel={t('schedules.list.delete')}
        loading={deleteMut.isPending}
        onConfirm={confirmDelete}
      />
    </Page>
  );
}
