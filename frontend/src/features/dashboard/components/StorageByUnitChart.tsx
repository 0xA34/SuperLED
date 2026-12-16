import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { t } from '@/shared/i18n';
import { formatBytes } from '@/shared/lib/format';
import type { UnitAggregate } from '../aggregate';

/**
 * Thanh dung lượng media theo đơn vị (FE-01). Cột có nhãn số đọc được trực tiếp (không phụ thuộc màu);
 * phần "sẵn sàng" và phần còn lại (đang xử lý / lỗi) là 2 chồng xếp, chú giải bằng chữ.
 */
export function StorageByUnitChart({ byUnit, mediaCount }: { byUnit: UnitAggregate[]; mediaCount: number }) {
  const data = byUnit
    .filter((u) => u.mediaCount > 0)
    .map((u) => ({
      name: u.unitName,
      readyMB: Math.round(u.mediaReadyBytes / 1_048_576),
      otherMB: Math.max(0, Math.round((u.mediaBytes - u.mediaReadyBytes) / 1_048_576)),
      totalBytes: u.mediaBytes,
      files: u.mediaCount,
    }));

  if (data.length === 0 || mediaCount === 0) {
    return <p className="px-2 py-8 text-center text-xs text-ink-3">{t('dashboard.empty.chart')}</p>;
  }

  const totalMB = data.reduce((s, d) => s + d.readyMB + d.otherMB, 0);
  const height = Math.max(160, data.length * 44 + 40);

  return (
    <div role="img" aria-label={`${t('dashboard.chartStorage')}: ${formatBytes(totalMB * 1_048_576)}`}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 48, bottom: 4, left: 4 }} barSize={16}>
          <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis type="number" tick={{ fill: 'var(--text-3)', fontSize: 10 }} tickLine={false} axisLine={{ stroke: 'var(--border)' }} tickFormatter={(v: number) => `${v} MB`} />
          <YAxis type="category" dataKey="name" width={110} tick={{ fill: 'var(--text-2)', fontSize: 11 }} tickLine={false} axisLine={false} />
          <RTooltip
            cursor={{ fill: 'var(--surface-3)', opacity: 0.5 }}
            contentStyle={{ background: 'var(--surface-3)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
            formatter={(value, name) => [`${String(value)} MB`, name === 'readyMB' ? t('dashboard.storage.ready') : t('dashboard.storage.other')]}
          />
          <Bar dataKey="readyMB" stackId="a" fill="var(--ok)" isAnimationActive={false} radius={[0, 0, 0, 0]} label={{ position: 'right', fill: 'var(--text-2)', fontSize: 10, formatter: (v) => `${String(v)} MB` }} />
          <Bar dataKey="otherMB" stackId="a" fill="var(--warn)" isAnimationActive={false} radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <ul className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-2xs text-ink-3">
        <li className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-xs bg-ok" aria-hidden="true" /> {t('dashboard.storage.ready')}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-xs bg-warn" aria-hidden="true" /> {t('dashboard.storage.other')}
        </li>
        <li className="ml-auto tnum">{t('dashboard.storage.total', { size: formatBytes(totalMB * 1_048_576), count: mediaCount })}</li>
      </ul>
    </div>
  );
}
