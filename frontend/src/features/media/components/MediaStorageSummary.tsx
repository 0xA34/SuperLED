import { t } from '@/shared/i18n';
import { formatBytes } from '@/shared/lib/format';
import { ProgressBar } from '@/shared/ui/ProgressBar';
import type { UnitStorageSummary } from '../logic';

/** Thống kê dung lượng theo đơn vị đầu trang media (FE-03) — mỗi đơn vị một thanh tỉ lệ so với tổng. */
export function MediaStorageSummary({ byUnit, totalBytes, totalCount }: { byUnit: UnitStorageSummary[]; totalBytes: number; totalCount: number }) {
  if (byUnit.length === 0) return null;
  return (
    <section aria-label={t('media.storage.title')} className="panel p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-3">{t('media.storage.title')}</h2>
        <p className="text-xs text-ink-2 tnum">
          {t('media.storage.used', { used: formatBytes(totalBytes) })} · {t('media.storage.files', { count: totalCount })}
        </p>
      </div>
      <ul className="mt-2.5 grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
        {byUnit.map((u) => {
          const pct = totalBytes > 0 ? (u.usedBytes / totalBytes) * 100 : 0;
          return (
            <li key={u.unitId} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="truncate text-ink">{u.unitName}</span>
                <span className="shrink-0 text-ink-3 tnum">
                  {formatBytes(u.usedBytes)} · {t('media.storage.readyCount', { count: u.readyCount })}
                </span>
              </div>
              <ProgressBar value={pct} size="sm" tone="info" label={`${u.unitName}: ${formatBytes(u.usedBytes)}`} className="mt-1" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
