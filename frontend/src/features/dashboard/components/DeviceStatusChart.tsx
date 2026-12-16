import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip } from 'recharts';
import { t } from '@/shared/i18n';
import type { UnitAggregate } from '../aggregate';

/**
 * Donut trạng thái thiết bị theo đơn vị (FE-01) — KHÔNG phụ thuộc màu:
 * bảng chú giải luôn hiện tên đơn vị + số liệu; mỗi phần có nhãn tổng % (tooltip + aria text).
 */
export function DeviceStatusChart({ byUnit }: { byUnit: UnitAggregate[] }) {
  const data = byUnit
    .filter((u) => u.online + u.offline > 0)
    .map((u) => ({ name: u.unitName, online: u.online, offline: u.offline, total: u.online + u.offline }));
  const overall = data.reduce((s, d) => s + d.total, 0);

  if (data.length === 0 || overall === 0) {
    return <p className="px-2 py-8 text-center text-xs text-ink-3">{t('dashboard.empty.chart')}</p>;
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative mx-auto h-44 w-44 shrink-0" role="img" aria-label={`${t('dashboard.chartDevices')}: ${t('dashboard.chartOnline')} ${byUnit.reduce((s, u) => s + u.online, 0)}, ${t('dashboard.chartOffline')} ${byUnit.reduce((s, u) => s + u.offline, 0)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="total"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="var(--surface)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((d, i) => (
                <Cell key={d.name} fill={['var(--accent)', 'var(--info)', 'var(--ok)', 'var(--warn)', 'var(--idle)'][i % 5]} />
              ))}
            </Pie>
            <RTooltip
              cursor={false}
              contentStyle={{ background: 'var(--surface-3)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
              formatter={(_value, name) => [String(name), '']}
              labelFormatter={() => ''}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold leading-none text-ink tnum">{overall}</span>
          <span className="mt-1 text-2xs text-ink-3">{t('dashboard.kpi.devicesTotal', { count: overall })}</span>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-1.5" aria-label={t('dashboard.chartDevices')}>
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ['var(--accent)', 'var(--info)', 'var(--ok)', 'var(--warn)', 'var(--idle)'][i % 5] }} aria-hidden="true" />
              <span className="truncate text-ink-2">{d.name}</span>
            </span>
            <span className="shrink-0 text-ink tnum">
              {d.total} <span className="text-ink-3">({t('dashboard.chartOnline')} {d.online} · {t('dashboard.chartOffline')} {d.offline})</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
