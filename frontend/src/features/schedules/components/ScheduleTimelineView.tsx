import { useMemo } from 'react';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { formatMinutes, isOvernight, timeRangeLabel } from '@/shared/schedule-engine';
import { computeDayTimeline, type DayTimelineSegment } from '@/shared/schedule-engine';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { EmptyState } from '@/shared/ui/States';
import { IconChevronLeft, IconChevronRight } from '@/shared/ui/icons/actions';
import { IconCalendarClock } from '@/shared/ui/icons/nav';
import { IconTriangleAlert } from '@/shared/ui/icons/status';
import type { ScheduleDto } from '../types';
import { toRule } from '../logic';

const HOURS = Array.from({ length: 24 }, (_, i) => i);

const LANE_COLORS = [
  { bg: 'bg-accent-soft', border: 'border-accent-line', text: 'text-accent-text' },
  { bg: 'bg-info-bg', border: 'border-info-line', text: 'text-info-fg' },
  { bg: 'bg-ok-bg', border: 'border-ok-line', text: 'text-ok-fg' },
  { bg: 'bg-warn-bg', border: 'border-warn-line', text: 'text-warn-fg' },
  { bg: 'bg-idle-bg', border: 'border-idle-line', text: 'text-idle-fg' },
] as const;

/**
 * FE-04 — Dòng thời gian một ngày của một Box: mỗi đoạn [a,b) cho biết lịch thắng, vùng xung đột,
 * phần vắt từ hôm trước / kéo sang ngày kế. Tính chính xác theo biên bằng computeDayTimeline().
 */
export function ScheduleTimelineView({
  schedules,
  unitId,
  deviceId,
  deviceName,
  dateKey,
  timezone,
  onDateKeyChange,
}: {
  schedules: ScheduleDto[];
  unitId: string;
  deviceId: string;
  deviceName: string;
  /** YYYY-MM-DD theo tz đơn vị. */
  dateKey: string;
  timezone: string;
  onDateKeyChange: (key: string) => void;
}) {
  const rules = useMemo(() => schedules.map(toRule), [schedules]);

  const segments = useMemo<DayTimelineSegment[]>(
    () => computeDayTimeline({ rules, unitId, deviceId, dateKey }),
    [rules, unitId, deviceId, dateKey],
  );

  const titleById = useMemo(() => new Map([...schedules.map((s) => [s.id, s.title] as const)]), [schedules]);
  const laneOf = useMemo(() => {
    const order: string[] = [];
    for (const seg of segments) {
      for (const id of seg.ruleIds) if (!order.includes(id)) order.push(id);
    }
    const map = new Map<string, number>();
    order.forEach((id, i) => {
      if (i < LANE_COLORS.length) map.set(id, i);
    });
    return map;
  }, [segments]);
  const coloredSegments = segments.filter((s) => s.ruleIds.length > 0);

  const shiftDay = (delta: number): void => {
    const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    onDateKeyChange(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`,
    );
  };

  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('schedules.timeline.title')}</h2>
          <p className="text-2xs text-ink-3">
            {deviceName} · <span className="font-mono">{timezone}</span>
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t('schedules.week.prevWeek')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-line bg-surface-2 text-ink-2 hover:text-ink"
            onClick={() => shiftDay(-1)}
          >
            <IconChevronLeft width={14} height={14} />
          </button>
          <input
            type="date"
            aria-label={t('schedules.timeline.day')}
            value={dateKey}
            onChange={(e) => {
              if (e.target.value) onDateKeyChange(e.target.value);
            }}
            className="h-7 rounded-sm border border-line bg-inset px-2 text-xs text-ink [color-scheme:dark]"
          />
          <button
            type="button"
            aria-label={t('schedules.week.nextWeek')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-line bg-surface-2 text-ink-2 hover:text-ink"
            onClick={() => shiftDay(1)}
          >
            <IconChevronRight width={14} height={14} />
          </button>
        </div>
      </div>

      {segments.length === 0 ? (
        <EmptyState compact icon={<IconCalendarClock width={18} height={18} />} title={t('schedules.timeline.empty')} />
      ) : (
        <div className="flex flex-col gap-1.5">
          {/* Trục giờ */}
          <div className="relative ml-0 h-4 select-none" aria-hidden="true">
            {HOURS.map((h) => (
              <span
                key={h}
                className="absolute -translate-x-1/2 font-mono text-2xs text-ink-3 tnum"
                style={{ left: `${(h / 24) * 100}%` }}
              >
                {h % 2 === 0 ? `${String(h).padStart(2, '0')}` : ''}
              </span>
            ))}
          </div>

          {/* Nền lưới giờ + các đoạn */}
          <div
            className="relative h-14 w-full rounded-md border border-line bg-inset"
            role="list"
            aria-label={`${t('schedules.timeline.title')} — ${deviceName}`}
          >
            {HOURS.map((h) => (
              <span
                key={h}
                aria-hidden="true"
                className={cx('absolute inset-y-0 w-px', h % 2 === 0 ? 'bg-line' : 'bg-line/50')}
                style={{ left: `${(h / 24) * 100}%` }}
              />
            ))}

            {coloredSegments.map((seg) => {
              const winner = seg.winnerId;
              const lane = (winner ? laneOf.get(winner) : undefined) ?? 0;
              const colors = LANE_COLORS[lane % LANE_COLORS.length]!;
              const left = (seg.fromMin / 1440) * 100;
              const width = ((seg.toMin - seg.fromMin) / 1440) * 100;
              const label = winner ? titleById.get(winner) ?? winner : seg.ruleIds.join(', ');
              const winnerRule = winner ? schedules.find((s) => s.id === winner) : null;
              const timeLabel =
                winnerRule
                  ? isOvernight(winnerRule.startMin, winnerRule.endMin)
                    ? timeRangeLabel(winnerRule.startMin, winnerRule.endMin)
                    : `${formatMinutes(seg.fromMin)}–${formatMinutes(seg.toMin)}`
                  : `${formatMinutes(seg.fromMin)}–${formatMinutes(seg.toMin)}`;
              return (
                <div
                  key={`${seg.fromMin}-${seg.toMin}-${seg.ruleIds.join('|')}`}
                  role="listitem"
                  title={`${label} · ${timeLabel}${seg.conflict ? ` · ${t('schedules.timeline.conflictLabel')}` : ''}`}
                  className={cx(
                    'absolute inset-y-1 flex flex-col justify-center gap-0.5 overflow-hidden rounded-sm border px-1',
                    seg.conflict ? 'border-danger-line bg-danger-bg text-danger-fg' : `${colors.border} ${colors.bg} ${colors.text}`,
                    seg.conflict && 'ring-1 ring-danger-line',
                  )}
                  style={{ left: `${left}%`, width: `max(${width}%, 2px)` }}
                >
                  <span className="truncate text-2xs font-semibold leading-tight">
                    {seg.conflict ? (
                      <span className="inline-flex items-center gap-0.5">
                        <IconTriangleAlert width={10} height={10} aria-hidden="true" /> {label}
                      </span>
                    ) : (
                      label
                    )}
                  </span>
                  <span className="truncate font-mono text-[10px] leading-tight opacity-80 tnum">
                    {timeLabel}
                    {seg.fromPrevDay ? ` · ${t('schedules.timeline.fromPrev')}` : ''}
                    {seg.toNextDay ? ` · ${t('schedules.timeline.toNext')}` : ''}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Chú giải */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-ink-3">
            {segments
              .filter((s) => s.ruleIds.length > 0)
              .map((seg) => ({ seg, winner: seg.winnerId }))
              .reduce<Array<{ id: string; title: string; lane: number; conflict: boolean }>>((acc, { seg, winner }) => {
                if (!winner) return acc;
                if (acc.some((x) => x.id === winner)) return acc;
                acc.push({ id: winner, title: titleById.get(winner) ?? winner, lane: laneOf.get(winner) ?? 0, conflict: seg.conflict });
                return acc;
              }, [])
              .map((item) => (
                <span key={item.id} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cx('inline-block h-2.5 w-2.5 rounded-xs border', LANE_COLORS[item.lane % LANE_COLORS.length]!.bg, LANE_COLORS[item.lane % LANE_COLORS.length]!.border)}
                  />
                  {item.title}
                  {item.conflict ? (
                    <StatusBadge tone="danger" size="sm" icon={<IconTriangleAlert width={11} height={11} />}>
                      {t('schedules.week.conflict')}
                    </StatusBadge>
                  ) : null}
                </span>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
