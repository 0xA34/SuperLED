import { useMemo } from 'react';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import {
  DAY_LABELS,
  computeDayTimeline,
  timeRangeLabel,
  weekdayOfDateKey,
  type DayTimelineSegment,
} from '@/shared/schedule-engine';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { IconTriangleAlert } from '@/shared/ui/icons/status';
import { IconChevronLeft, IconChevronRight } from '@/shared/ui/icons/actions';
import type { ScheduleDto } from '../types';
import type { DeviceDto } from '@/features/devices/types';
import { toRule } from '../logic';

function shiftKey(key: string, deltaDays: number): string {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

const UNIT_ROW_ID = '__unit__';

/**
 * FE-04 — Lịch tuần: cột là 7 ngày (T2→CN) của tuần đang xem; hàng là hàng "Cả đơn vị" + từng Box.
 * Mỗi ô tính bằng computeDayTimeline() — cùng engine với Box: biết lịch nào áp trong ngày
 * (kể cả qua đêm và khoảng ngày) và ô có xung đột cùng ưu tiên cùng phạm vi hay không.
 */
export function ScheduleWeekView({
  schedules,
  devices,
  unitId,
  unitName,
  mondayKey,
  timezone,
  onMondayChange,
  todayKey,
}: {
  schedules: ScheduleDto[];
  devices: DeviceDto[];
  unitId: string;
  unitName: string;
  /** Thứ Hai của tuần đang xem (YYYY-MM-DD). */
  mondayKey: string;
  timezone: string;
  onMondayChange: (key: string) => void;
  todayKey: string;
}) {
  const rules = useMemo(() => schedules.filter((s) => s.unitId === unitId).map(toRule), [schedules, unitId]);
  const titleById = useMemo(() => new Map(schedules.map((s) => [
    s.id, s.scope === 'group' && s.groupName ? s.title + ' · ' + s.groupName : s.title,
  ] as const)), [schedules]);
  const ruleById = useMemo(() => new Map(rules.map((r) => [r.id, r] as const)), [rules]);

  const weekKeys = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftKey(mondayKey, i)), [mondayKey]);

  const thisMonday = useMemo(() => shiftKey(todayKey, -(weekdayOfDateKey(todayKey) - 1)), [todayKey]);

  const lanes = useMemo(() => {
    const list: { key: string; label: string; unitRow: boolean }[] = [{ key: UNIT_ROW_ID, label: t('schedules.week.unitRow'), unitRow: true }];
    for (const d of devices) {
      if (d.isRevoked || d.unitId !== unitId) continue;
      list.push({ key: d.id, label: d.name, unitRow: false });
    }
    return list;
  }, [devices, unitId]);

  /** Tính 1 ô: danh sách lịch xuất hiện trong ngày + cờ xung đột. */
  const cellOf = (laneKey: string, dateKey: string): { ids: string[]; conflict: boolean } => {
    const segs: DayTimelineSegment[] = computeDayTimeline({ rules, unitId, deviceId: laneKey, dateKey });
    const ids: string[] = [];
    let conflict = false;
    for (const s of segs) {
      if (s.conflict) conflict = true;
      for (const id of s.ruleIds) if (!ids.includes(id)) ids.push(id);
    }
    return { ids, conflict };
  };

  // Hàng "Cả đơn vị" ẩn khi đơn vị không có lịch nào phạm vi đơn vị.
  const hasUnitRules = rules.some((r) => r.scope === 'unit' && r.enabled);

  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">{unitName}</h2>
          <p className="text-2xs text-ink-3">
            {mondayKey} → {weekKeys[6]} · <span className="font-mono">{timezone}</span>
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t('schedules.week.prevWeek')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-line bg-surface-2 text-ink-2 hover:text-ink"
            onClick={() => onMondayChange(shiftKey(mondayKey, -7))}
          >
            <IconChevronLeft width={14} height={14} />
          </button>
          <button
            type="button"
            className="h-7 rounded-sm border border-line bg-surface-2 px-2 text-xs text-ink-2 hover:text-ink"
            onClick={() => onMondayChange(thisMonday)}
          >
            {t('schedules.week.thisWeek')}
          </button>
          <button
            type="button"
            aria-label={t('schedules.week.nextWeek')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-line bg-surface-2 text-ink-2 hover:text-ink"
            onClick={() => onMondayChange(shiftKey(mondayKey, 7))}
          >
            <IconChevronRight width={14} height={14} />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-44 bg-surface px-2 py-1.5 text-2xs font-medium text-ink-3">
                {t('schedules.week.label')}
              </th>
              {weekKeys.map((k, i) => {
                const isToday = k === todayKey;
                return (
                  <th
                    key={k}
                    scope="col"
                    className={cx(
                      'border-l border-line px-1.5 py-1.5 text-center text-2xs font-medium',
                      isToday ? 'bg-accent-soft text-accent-text' : 'text-ink-2',
                    )}
                  >
                    <div>{DAY_LABELS[i]}</div>
                    <div className="font-mono text-[10px] opacity-70 tnum">{k.slice(5)}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {lanes.map((lane) => {
              if (lane.unitRow && !hasUnitRules) return null;
              return (
                <tr key={lane.key} className="align-top">
                  <th
                    scope="row"
                    className={cx(
                      'sticky left-0 z-10 max-w-44 border-t border-line bg-surface px-2 py-1.5 text-xs font-medium',
                      lane.unitRow ? 'italic text-ink-3' : 'text-ink',
                    )}
                  >
                    <span className="block truncate" title={lane.label}>{lane.label}</span>
                  </th>
                  {weekKeys.map((k) => {
                    const { ids, conflict } = cellOf(lane.key, k);
                    return (
                      <td
                        key={k}
                        className={cx(
                          'border-l border-t border-line px-1.5 py-1.5 align-top',
                          k === todayKey && 'bg-accent-soft/40',
                        )}
                      >
                        {ids.length === 0 ? (
                          <span className="text-[10px] text-ink-3" aria-label={t('schedules.list.noDays')}>—</span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            {ids.slice(0, 3).map((id) => {
                              const r = ruleById.get(id);
                              if (!r) return null;
                              return (
                                <div
                                  key={id}
                                  title={`${titleById.get(id) ?? id} · ${timeRangeLabel(r.startMin, r.endMin)} · ${t(`schedules.priority.${r.priority}`)}`}
                                  className={cx(
                                    'rounded-xs border px-1 py-0.5 text-[10px] leading-tight',
                                    r.scope === 'group'
                                      ? 'border-ok-line bg-ok-bg text-ok-fg'
                                      : r.scope === 'device'
                                        ? 'border-accent-line bg-accent-soft text-accent-text'
                                        : r.priority === 'HIGH'
                                          ? 'border-warn-line bg-warn-bg text-warn-fg'
                                          : 'border-info-line bg-info-bg text-info-fg',
                                  )}
                                >
                                  <span className="block truncate font-semibold">{titleById.get(id) ?? id}</span>
                                  <span className="block truncate font-mono opacity-80 tnum">
                                    {timeRangeLabel(r.startMin, r.endMin)}
                                  </span>
                                </div>
                              );
                            })}
                            {ids.length > 3 ? (
                              <span className="text-[10px] text-ink-3">{t('schedules.week.more', { count: ids.length - 3 })}</span>
                            ) : null}
                            {conflict ? (
                              <StatusBadge tone="danger" size="sm" icon={<IconTriangleAlert width={10} height={10} />}>
                                {t('schedules.week.conflict')}
                              </StatusBadge>
                            ) : null}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-3">
        <span className="font-medium text-ink-2">{t('schedules.week.legend')}:</span>
        <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block h-2 w-2 rounded-xs border border-info-line bg-info-bg" /> {t('schedules.week.unitRow')}</span>
        <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block h-2 w-2 rounded-xs border border-accent-line bg-accent-soft" /> {t('schedules.list.deviceScope')}</span>
        <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block h-2 w-2 rounded-xs border border-ok-line bg-ok-bg" /> Nhóm màn hình</span>
        <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="inline-block h-2 w-2 rounded-xs border border-warn-line bg-warn-bg" /> {t('schedules.priority.HIGH')}</span>
        <span className="inline-flex items-center gap-1"><IconTriangleAlert width={11} height={11} /> {t('schedules.week.conflict')}</span>
      </div>
    </div>
  );
}
