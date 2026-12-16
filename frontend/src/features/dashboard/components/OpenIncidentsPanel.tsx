import { t } from '@/shared/i18n';
import { formatDateTime, formatAgo } from '@/shared/lib/datetime';
import { EmptyState, SkeletonText, ErrorState } from '@/shared/ui/States';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { IconCircleAlert } from '@/shared/ui/icons/status';
import { IconChevronRight } from '@/shared/ui/icons/actions';
import type { Incident } from '../api';

/** Khối "Sự cố đang mở" (FE-01) — chỉ đọc /incidents?status=open, có liên kết tới trang Cảnh báo (VH-01, placeholder GĐ4). */
export function OpenIncidentsPanel({
  incidents,
  loading,
  error,
  onRetry,
  unitName,
  timezone,
  onViewAll,
}: {
  incidents: Incident[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  unitName: (unitId: string) => string;
  timezone: string;
  onViewAll: () => void;
}) {
  const now = Date.now();
  return (
    <section aria-label={t('dashboard.incidentList')} className="panel flex flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-ink">{t('dashboard.incidentList')}</h2>
          <StatusBadge tone={incidents.length > 0 ? 'danger' : 'idle'} size="sm">
            {t('dashboard.incidentCount', { count: incidents.length })}
          </StatusBadge>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-accent-text hover:underline"
          title={t('dashboard.incidentLink')}
        >
          {t('dashboard.viewAll')} <IconChevronRight width={13} height={13} aria-hidden="true" />
        </button>
      </div>

      <div className="p-3">
        {loading ? (
          <SkeletonText lines={3} />
        ) : error ? (
          <ErrorState compact onRetry={onRetry} />
        ) : incidents.length === 0 ? (
          <EmptyState compact title={t('dashboard.incidentEmpty')} />
        ) : (
          <ul className="flex flex-col gap-2">
            {incidents.slice(0, 4).map((inc) => (
              <li key={inc.id} className="flex items-start gap-2 rounded-md border border-danger-line bg-danger-bg/40 px-3 py-2">
                <IconCircleAlert width={15} height={15} className="mt-0.5 shrink-0 text-danger-fg" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink">
                    {inc.deviceName} <span className="font-normal text-ink-3">· {unitName(inc.unitId)}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-2">{inc.message}</p>
                  <p className="mt-1 text-2xs text-ink-3 tnum">
                    {formatDateTime(inc.startedAt, timezone, true)} · {formatAgo(inc.startedAt, now)}
                  </p>
                </div>
                <StatusBadge tone="danger" size="sm">
                  {t('dashboard.incidentOpen')}
                </StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
