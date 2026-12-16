import { DownloadWaitBadge } from '@/shared/ui/WorkflowBadges';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Drawer } from '@/shared/ui/Drawer';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/shared/ui/Tabs';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { Banner, EmptyState, ErrorState, SkeletonText } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { useScope } from '@/shared/hooks/useUnits';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { ApiError } from '@/shared/lib/api';
import { useDeviceEventsQuery, useDeviceQuery, useRevokeDeviceMutation, useSimNetworkMutation } from '../hooks';
import { DeviceOverviewTab } from './DeviceOverviewTab';
import { DeviceVersionsTab } from './DeviceVersionsTab';
import { DeviceLogTab } from './DeviceLogTab';
import { IconLock, IconExternal } from '@/shared/ui/icons/actions';
import { IconInfo, IconWifi, IconWifiOff } from '@/shared/ui/icons/status';
import { Tooltip } from '@/shared/ui/Tooltip';

/**
 * Drawer chi tiết thiết bị (FE-02). Mở được từ danh sách hoặc qua route riêng /devices/:deviceId để chia sẻ link.
 * 3 tab: Tổng quan · Phiên bản · Nhật ký. Có hành động Thu hồi thiết bị (ConfirmDialog) theo quyền devices.revoke.
 */
export function DeviceDetailDrawer({ deviceId, onClose }: { deviceId: string | null; onClose: () => void }) {
  const navigate = useNavigate();
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const deviceQ = useDeviceQuery(deviceId);
  const eventsQ = useDeviceEventsQuery(deviceId);
  const revokeMut = useRevokeDeviceMutation();
  const simNetMut = useSimNetworkMutation();
  const revokePerm = usePermission('devices.revoke');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const device = deviceQ.data ?? null;
  const unitName = (unitId: string): string => scope.units.find((u) => u.id === unitId)?.name ?? unitId;
  const timezone = scope.units.find((u) => u.id === device?.unitId)?.timezone ?? scope.timezone;
  const now = Date.now();
  const notFound = deviceQ.error instanceof ApiError && deviceQ.error.status === 404;

  const onConfirmRevoke = (): void => {
    if (!device) return;
    revokeMut.mutate(device.id, {
      onSuccess: () => setConfirmOpen(false),
      onError: () => setConfirmOpen(false),
    });
  };

  return (
    <>
      <Drawer
        open={Boolean(deviceId)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={device ? device.name : t('devices.detail.title')}
        subtitle={device ? t('devices.detail.subtitle', { unit: unitName(device.unitId), hardware: device.hardwareId }) : undefined}
        width="lg"
        footer={
          device ? (
            <>
              {import.meta.env.DEV ? (
                <Tooltip content="Nút mô phỏng NT-04: rút/khôi phục mạng của Box. Không có ở backend thật.">
                  <Button
                    size="sm"
                    variant="ghost"
                    iconLeft={device.isOnline ? <IconWifiOff width={14} height={14} /> : <IconWifi width={14} height={14} />}
                    loading={simNetMut.isPending}
                    onClick={() => simNetMut.mutate({ deviceId: device.id, up: !device.isOnline })}
                  >
                    {device.isOnline ? 'Mô phỏng: rút mạng' : 'Mô phỏng: nối mạng'}
                  </Button>
                </Tooltip>
              ) : null}
              <span className="flex-1" />
              <Button
                size="sm"
                variant="secondary"
                iconLeft={<IconExternal width={14} height={14} />}
                onClick={() => navigate(`/devices/${device.id}`)}
                disabled={Boolean(deviceId && window.location.pathname === `/devices/${device.id}`)}
              >
                {t('devices.detail.openFull')}
              </Button>
              <Button
                size="sm"
                variant="danger"
                iconLeft={<IconLock width={14} height={14} />}
                lockedReason={revokePerm.allowed ? null : revokePerm.reason}
                disabled={device.isRevoked}
                onClick={() => setConfirmOpen(true)}
              >
                {device.isRevoked ? t('devices.revoke.revokedBadge') : t('devices.revoke.button')}
              </Button>
            </>
          ) : null
        }
      >
        {notFound ? (
          <EmptyState
            icon={<IconInfo width={18} height={18} />}
            title="Thiết bị không còn trong danh sách"
            description="Thiết bị có thể đã liên lạc lại sau khi bị thu hồi và chuyển về hàng chờ ghép, hoặc nằm ngoài phạm vi của bạn."
          />
        ) : deviceQ.error ? (
          <ErrorState compact onRetry={() => void deviceQ.refetch()} description={deviceQ.error instanceof Error ? deviceQ.error.message : undefined} />
        ) : deviceQ.isLoading || !device ? (
          <SkeletonText lines={8} />
        ) : (
          <Tabs defaultValue="overview">
            {device.waitingDownloadWindow && <DownloadWaitBadge />}
            <TabsList label={t('devices.detail.title')} className="mb-4">
              <TabsTrigger value="overview">{t('devices.detail.tabOverview')}</TabsTrigger>
              <TabsTrigger value="versions">{t('devices.detail.tabVersions')}</TabsTrigger>
              <TabsTrigger value="log">{t('devices.detail.tabLog')}</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              <DeviceOverviewTab device={device} timezone={timezone} now={now} />
            </TabsContent>
            <TabsContent value="versions">
              <DeviceVersionsTab device={device} timezone={timezone} />
            </TabsContent>
            <TabsContent value="log">
              <DeviceLogTab
                events={eventsQ.data ?? []}
                loading={eventsQ.isLoading}
                error={eventsQ.error}
                onRetry={() => void eventsQ.refetch()}
                timezone={timezone}
              />
            </TabsContent>
          </Tabs>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('devices.revoke.dialogTitle', { name: device?.name ?? '' })}
        description={t('devices.revoke.dialogDesc')}
        confirmLabel={t('devices.revoke.confirm')}
        loading={revokeMut.isPending}
        onConfirm={onConfirmRevoke}
      >
        <div className="flex flex-col gap-2">
          <Banner tone={device?.isOnline ? 'info' : 'warn'} icon={<IconInfo width={15} height={15} />}>
            {device?.isOnline ? t('devices.revoke.consequenceOnline') : t('devices.revoke.consequenceOffline')}
          </Banner>
          <p className="text-xs leading-relaxed text-ink-3">{t('devices.revoke.pendingNote')}</p>
        </div>
      </ConfirmDialog>
    </>
  );
}
