import { useMemo } from 'react';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { useNavigate } from 'react-router-dom';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { EmptyState, SkeletonText, ErrorState, Banner } from '@/shared/ui/States';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { t } from '@/shared/i18n';
import { useScope } from '@/shared/hooks/useUnits';
import { useSessionStore } from '@/shared/auth/session-store';
import { formatDateTime } from '@/shared/lib/datetime';
import { useDevicesQuery } from '@/features/devices/hooks';
import { usePendingPairingsQuery, useBackendPendingCount } from '../hooks';
import { PairingWizard } from '../components/PairingWizard';
import { PendingQueue } from '../components/PendingQueue';
import { IconRefreshCw } from '@/shared/ui/icons/actions';
import { IconInfo, IconClock } from '@/shared/ui/icons/status';

/**
 * FE-02 · BE-06 — Trang Ghép thiết bị (mục 2.1):
 * - Trái: luồng ghép (OTP → đối chiếu → đơn vị → xác nhận)
 * - Phải: hàng chờ ghép (ẩn mã) + danh sách thiết bị đã thu hồi chờ xác nhận.
 */
export default function PairingPage() {
  const navigate = useNavigate();
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const pendingQ = usePendingPairingsQuery(MOCK_ENABLED);
  const devicesQ = useDevicesQuery();
  const pendingCount = useBackendPendingCount();

  const revokedAwaiting = useMemo(
    () => (devicesQ.data ?? []).filter((d) => d.isRevoked && scope.visibleUnitIds.has(d.unitId)),
    [devicesQ.data, scope.visibleUnitIds],
  );
  const unitName = (id: string): string => scope.units.find((u) => u.id === id)?.name ?? id;

  return (
    <Page>
      <PageHeader
        title={t('pairing.title')}
        srs="FE-02 · BE-06 · mục 2.1"
        description={t('pairing.subtitle')}
        actions={
          <Button size="sm" variant="secondary" iconLeft={<IconRefreshCw width={14} height={14} />} loading={pendingQ.isFetching && !pendingQ.isLoading} onClick={() => void pendingQ.refetch()}>
            {t('common.actions.refresh')}
          </Button>
        }
      />

      {MOCK_ENABLED && import.meta.env.DEV ? (
        <Banner tone="idle" icon={<IconInfo width={15} height={15} />} title={t('pairing.devHint.title')}>
          {t('pairing.devHint.line1')}
          <br />
          {t('pairing.devHint.line2')}
        </Banner>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <PairingWizard onPaired={() => navigate('/devices')} />

        <div className="flex flex-col gap-4">
          {MOCK_ENABLED ? <PendingQueue
            items={pendingQ.data ?? []}
            loading={pendingQ.isLoading}
            error={pendingQ.error}
            onRetry={() => void pendingQ.refetch()}
            timezone={scope.timezone}
          /> : pendingCount.error ? <ErrorState onRetry={() => void pendingCount.refetch()} /> : <Banner tone="info">{pendingCount.data?.count ?? '…'} Box đang chờ ghép. Nhập mã 6 số hiển thị trên màn hình Box để đối chiếu và xác nhận.</Banner>}

          <section aria-label={t('pairing.revoked.title')} className="panel">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                <IconClock width={14} height={14} className="text-warn-fg" aria-hidden="true" />
                {t('pairing.revoked.title')}
              </h2>
              <StatusBadge tone={revokedAwaiting.length > 0 ? 'warn' : 'idle'} size="sm">
                {revokedAwaiting.length}
              </StatusBadge>
            </div>
            <div className="p-3">
              {devicesQ.isLoading ? (
                <SkeletonText lines={2} />
              ) : devicesQ.error ? (
                <ErrorState compact onRetry={() => void devicesQ.refetch()} />
              ) : revokedAwaiting.length === 0 ? (
                <EmptyState compact title={t('pairing.revoked.empty')} description={t('pairing.revoked.note')} />
              ) : (
                <ul className="flex flex-col gap-2">
                  {revokedAwaiting.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-bg/40 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{d.name}</p>
                        <p className="text-2xs text-ink-3">
                          {unitName(d.unitId)} · {t('pairing.revoked.col.revokedAt').toLowerCase()}{' '}
                          <span className="tnum">{d.revokedAt ? formatDateTime(d.revokedAt, scope.timezone) : '—'}</span>
                          {' · '}
                          {t('pairing.revoked.col.lastSeen').toLowerCase()}{' '}
                          <span className="tnum">{d.lastSeen ? formatDateTime(d.lastSeen, scope.timezone) : '—'}</span>
                        </p>
                      </div>
                      <StatusBadge tone="warn" size="sm">
                        {t('status.waitingDevice')}
                      </StatusBadge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="border-t border-line px-4 py-2 text-xs leading-relaxed text-ink-3">{t('pairing.revoked.note')}</p>
          </section>
        </div>
      </div>
    </Page>
  );
}
