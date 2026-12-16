import { t } from '@/shared/i18n';
import { formatAgo, formatDateTime } from '@/shared/lib/datetime';
import { formatBytes } from '@/shared/lib/format';
import { EmptyState, SkeletonText, ErrorState, Banner } from '@/shared/ui/States';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { IconInfo } from '@/shared/ui/icons/status';
import { IconLock } from '@/shared/ui/icons/actions';
import type { PendingPairing } from '../types';

function remainingLabel(expiresAt: string, now: number): { text: string; expired: boolean; soon: boolean } {
  const ms = Date.parse(expiresAt) - now;
  if (ms <= 0) return { text: t('status.expired'), expired: true, soon: false };
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return { text: `${m}:${String(s).padStart(2, '0')}`, expired: false, soon: ms < 60_000 };
}

/**
 * Hàng chờ ghép (FE-02 · mục 2.1): danh sách Box đang chờ — KHÔNG hiển thị mã 6 số.
 * Người vận hành phải đọc mã trên màn hình Box tại điểm lắp và nhập vào ô OTP.
 */
export function PendingQueue({
  items,
  loading,
  error,
  onRetry,
  timezone,
}: {
  items: PendingPairing[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  timezone: string;
}) {
  const now = Date.now();

  // Đếm tên trùng để cảnh báo (NT-03: hai Box trùng tên).
  const nameCount = new Map<string, number>();
  for (const p of items) nameCount.set(p.deviceName, (nameCount.get(p.deviceName) ?? 0) + 1);

  return (
    <section aria-label={t('pairing.pending.title')} className="panel flex flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('pairing.pending.title')}</h2>
          <p className="mt-0.5 text-xs text-ink-3">{t('pairing.pending.subtitle', { count: items.length })}</p>
        </div>
        <StatusBadge tone={items.length > 0 ? 'info' : 'idle'} size="sm">
          {items.length}
        </StatusBadge>
      </div>

      <div className="p-3">
        {loading ? (
          <SkeletonText lines={4} />
        ) : error ? (
          <ErrorState compact onRetry={onRetry} description={error instanceof Error ? error.message : undefined} />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            title={t('pairing.pending.empty')}
            description={t('pairing.pending.emptyHint')}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((p) => {
              const rem = remainingLabel(p.expiresAt, now);
              const sameName = (nameCount.get(p.deviceName) ?? 0) > 1;
              return (
                <li key={p.id} className="rounded-md border border-line bg-surface-2 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-ink">
                        <span className="truncate">{p.deviceName}</span>
                        {sameName ? (
                          <StatusBadge tone="warn" size="sm" icon={<IconInfo width={11} height={11} />} title={t('pairing.pending.sameNameHint')}>
                            {t('pairing.pending.sameName')}
                          </StatusBadge>
                        ) : null}
                      </p>
                      <p className="mt-0.5 font-mono text-2xs text-ink-3">{p.hardwareId}</p>
                    </div>
                    <StatusBadge tone={rem.expired ? 'idle' : rem.soon ? 'warn' : 'info'} size="sm">
                      {rem.expired ? t('status.expired') : rem.soon ? t('pairing.pending.almostExpired') : t('pairing.pending.expiresIn', { time: rem.text })}
                    </StatusBadge>
                  </div>

                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-2xs text-ink-3">{t('pairing.pending.col.ip')}</dt>
                      <dd className="font-mono text-ink">{p.ipAddress}</dd>
                    </div>
                    <div>
                      <dt className="text-2xs text-ink-3">{t('pairing.pending.col.sdk')}</dt>
                      <dd className="text-ink">{p.androidSdk}</dd>
                    </div>
                    <div>
                      <dt className="text-2xs text-ink-3">{t('pairing.pending.col.resolution')}</dt>
                      <dd className="text-ink">{p.screenResolution}</dd>
                    </div>
                    <div>
                      <dt className="text-2xs text-ink-3">{t('pairing.pending.col.freeSpace')}</dt>
                      <dd className="text-ink tnum">{formatBytes(p.freeBytes)}</dd>
                    </div>
                  </dl>

                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-2">
                    <span className="text-2xs text-ink-3 tnum">
                      {t('pairing.pending.col.requestedAt')}: {formatDateTime(p.createdAt, timezone)} · {formatAgo(p.createdAt, now)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-xs border border-line bg-surface px-1.5 py-0.5 text-2xs text-ink-3" title={t('pairing.pending.noCodeHint')}>
                      <IconLock width={11} height={11} aria-hidden="true" /> {t('pairing.pending.noCode')}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {items.length > 0 ? (
        <div className="border-t border-line px-4 py-2">
          <Banner tone="info" icon={<IconInfo width={14} height={14} />}>
            {t('pairing.pending.noCodeHint')}
          </Banner>
        </div>
      ) : null}
    </section>
  );
}
