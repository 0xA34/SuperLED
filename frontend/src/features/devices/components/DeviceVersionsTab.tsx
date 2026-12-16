import type { DeviceDto } from '../types';
import { t } from '@/shared/i18n';
import { formatDateTime } from '@/shared/lib/datetime';
import { Banner } from '@/shared/ui/States';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { IconCheck, IconTriangleAlert, IconCircleX, IconClock } from '@/shared/ui/icons/status';
import { IconSend } from '@/shared/ui/icons/nav';
import { hasVersionDrift } from '../logic';

function VersionCell({ value, tone }: { value: number | null; tone: 'info' | 'accent' | 'ok' }) {
  if (value === null) {
    return <span className="text-xs text-ink-3">—</span>;
  }
  return (
    <StatusBadge tone={tone} size="md" icon={<IconCheck width={13} height={13} />}>
      v{value}
    </StatusBadge>
  );
}

/**
 * Tab Phiên bản (SRS 3.1 "Trạng thái máy chủ và trạng thái thực phát"):
 * tách riêng 4 giá trị: đã giao / Box đã nhận / đang hoạt động / lỗi gần nhất. Cảnh báo khi lệch nhau.
 */
export function DeviceVersionsTab({ device, timezone }: { device: DeviceDto; timezone: string }) {
  const drift = hasVersionDrift(device);
  const noRelease = device.releaseDeliveredVersion === null && device.releaseReceivedVersion === null && device.releaseActiveVersion === null;

  return (
    <div className="flex flex-col gap-4">
      {drift ? (
        <Banner tone="warn" icon={<IconTriangleAlert width={15} height={15} />} title={t('devices.detail.versions.mismatch')}>
          {t('devices.detail.versions.mismatchHint')}
        </Banner>
      ) : null}

      {noRelease ? (
        <p className="rounded-md border border-dashed border-line px-3 py-4 text-center text-xs text-ink-3">{t('devices.detail.versions.noRelease')}</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-md border border-line bg-surface-2 p-3">
            <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-ink-3">
              <IconSend width={12} height={12} aria-hidden="true" /> {t('devices.detail.versions.delivered')}
            </p>
            <div className="mt-2">
              {device.releaseDeliveredVersion === null ? (
                <span className="text-xs text-ink-3">{t('devices.detail.versions.notReceivedYet')}</span>
              ) : (
                <VersionCell value={device.releaseDeliveredVersion} tone="info" />
              )}
            </div>
            <p className="mt-2 text-2xs leading-snug text-ink-3">{t('devices.detail.versions.legendDelivered')}</p>
          </div>
          <div className="rounded-md border border-line bg-surface-2 p-3">
            <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-ink-3">
              <IconCheck width={12} height={12} aria-hidden="true" /> {t('devices.detail.versions.received')}
            </p>
            <div className="mt-2">
              {device.releaseReceivedVersion === null ? (
                <span className="text-xs text-ink-3">{t('devices.detail.versions.notReceivedYet')}</span>
              ) : (
                <VersionCell value={device.releaseReceivedVersion} tone="accent" />
              )}
            </div>
            <p className="mt-2 text-2xs leading-snug text-ink-3">{t('devices.detail.versions.legendReceived')}</p>
          </div>
          <div className="rounded-md border border-line bg-surface-2 p-3">
            <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-ink-3">
              <IconCheck width={12} height={12} aria-hidden="true" /> {t('devices.detail.versions.active')}
            </p>
            <div className="mt-2">
              {device.releaseActiveVersion === null ? (
                <span className="text-xs text-ink-3">{t('devices.detail.versions.notReceivedYet')}</span>
              ) : (
                <VersionCell value={device.releaseActiveVersion} tone="ok" />
              )}
            </div>
            <p className="mt-2 text-2xs leading-snug text-ink-3">{t('devices.detail.versions.legendActive')}</p>
          </div>
        </div>
      )}

      <section aria-label={t('devices.detail.versions.lastError')}>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-3">{t('devices.detail.versions.lastError')}</h3>
        {device.lastError ? (
          <div className="rounded-md border border-danger-line bg-danger-bg p-3 text-danger-fg">
            <div className="flex items-start gap-2">
              <IconCircleX width={15} height={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium">{device.lastError.message}</p>
                <p className="mt-1 text-2xs tnum">
                  {t('devices.detail.versions.errorAt', { time: formatDateTime(device.lastError.at, timezone, true) })}
                  {device.lastError.version !== null && device.lastError.version !== undefined ? ` · ${t('devices.detail.versions.errorVersion', { n: device.lastError.version })}` : ''}
                  {` · ${device.lastError.code}`}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 py-2.5 text-xs text-ink-3">
            <IconClock width={13} height={13} aria-hidden="true" /> {t('devices.detail.versions.noError')}
          </p>
        )}
      </section>
    </div>
  );
}
