import { useMemo } from 'react';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Button } from '@/shared/ui/Button';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { t } from '@/shared/i18n';
import { daysLabel, timeRangeLabel, dateRangeLabel, findConflicts } from '@/shared/schedule-engine';
import { IconPencil, IconTrash } from '@/shared/ui/icons/actions';
import { IconCalendarClock } from '@/shared/ui/icons/nav';
import { IconTriangleAlert, IconCircleCheck } from '@/shared/ui/icons/status';
import type { ScheduleDto } from '../types';
import type { DeviceDto } from '@/features/devices/types';
import type { PlaylistDto } from '@/features/playlists/types';
import { toRule } from '../logic';

const PRIORITY_TONE = { HIGH: 'warn', MEDIUM: 'info', LOW: 'idle' } as const;

/** FE-04 — bảng danh sách lịch: khung giờ, thứ, khoảng ngày, ưu tiên, playlist, cờ xung đột. */
export function ScheduleListView({
  schedules,
  devicesById,
  playlistsById,
  canManage,
  lockedReason,
  onEdit,
  onDelete,
}: {
  schedules: ScheduleDto[];
  devicesById: Map<string, DeviceDto>;
  playlistsById: Map<string, PlaylistDto>;
  canManage: boolean;
  lockedReason: string | null;
  onEdit: (s: ScheduleDto) => void;
  onDelete: (s: ScheduleDto) => void;
}) {
  const conflictIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of findConflicts(schedules.map(toRule))) {
      set.add(c.aId);
      set.add(c.bId);
    }
    return set;
  }, [schedules]);

  const columns = useMemo<Column<ScheduleDto>[]>(
    () => [
      {
        key: 'title',
        header: t('schedules.list.col.title'),
        sortValue: (s) => s.title,
        cell: (s) => (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-medium text-ink">{s.title}</span>
              {!s.enabled ? (
                <StatusBadge tone="idle" size="sm">{t('schedules.list.disabled')}</StatusBadge>
              ) : null}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-ink-3">
              {conflictIds.has(s.id) ? (
                <StatusBadge tone="danger" size="sm" icon={<IconTriangleAlert width={11} height={11} />}>
                  {t('schedules.list.conflictBadge')}
                </StatusBadge>
              ) : null}
            </div>
          </div>
        ),
      },
      {
        key: 'scope',
        header: t('schedules.list.col.scope'),
        sortValue: (s) => s.scope,
        cell: (s) => (
          <div>
            <div className="text-xs text-ink-2">{s.scope === 'group' ? 'Nhóm màn hình' : s.scope === 'unit' ? t('schedules.list.unitScope') : t('schedules.list.deviceScope')}</div>
            {s.scope === 'group' && <div className="text-2xs text-ink-3">
              {s.groupName ? s.groupName + ' · ' + (s.groupDeviceIds?.length ?? 0) + ' Box' : 'Ngoài phạm vi quản lý'}
            </div>}
            {s.scope === 'device' ? (
              <div className="text-2xs text-ink-3">{s.deviceId ? devicesById.get(s.deviceId)?.name ?? s.deviceId : '—'}</div>
            ) : null}
          </div>
        ),
      },
      {
        key: 'time',
        header: t('schedules.list.col.time'),
        sortValue: (s) => s.startMin,
        cell: (s) => (
          <div className="tnum text-xs text-ink">
            <div>{timeRangeLabel(s.startMin, s.endMin)}</div>
            <div className="text-2xs text-ink-3">{daysLabel(s.days)}</div>
          </div>
        ),
      },
      {
        key: 'date',
        header: t('schedules.list.col.date'),
        hideBelow: 'md',
        cell: (s) => <span className="text-2xs text-ink-3">{dateRangeLabel(s.startDate, s.endDate)}</span>,
      },
      {
        key: 'priority',
        header: t('schedules.list.col.priority'),
        sortValue: (s) => ({ LOW: 0, MEDIUM: 1, HIGH: 2 })[s.priority],
        cell: (s) => (
          <StatusBadge tone={PRIORITY_TONE[s.priority]} size="sm">
            {t(`schedules.priority.${s.priority}`)}
          </StatusBadge>
        ),
      },
      {
        key: 'playlist',
        header: t('schedules.list.col.playlist'),
        hideBelow: 'lg',
        cell: (s) => (
          <span className="text-xs text-ink-2">{playlistsById.get(s.playlistId)?.name ?? s.playlistId}</span>
        ),
      },
      {
        key: 'status',
        header: t('schedules.list.col.status'),
        sortValue: (s) => (s.enabled ? 1 : 0),
        cell: (s) =>
          s.enabled ? (
            <StatusBadge tone="ok" size="sm" icon={<IconCircleCheck width={12} height={12} />}>
              {t('schedules.list.enabled')}
            </StatusBadge>
          ) : (
            <StatusBadge tone="idle" size="sm">
              {t('schedules.list.disabled')}
            </StatusBadge>
          ),
      },
      {
        key: 'actions',
        header: t('schedules.list.col.actions'),
        align: 'right',
        cell: (s) => s.scope === 'group' && !s.groupName ? null : (
          <div className="flex justify-end gap-1">
            <Button
              size="xs"
              variant="ghost"
              iconLeft={<IconPencil width={13} height={13} />}
              disabled={!canManage}
              lockedReason={canManage ? null : lockedReason}
              onClick={() => onEdit(s)}
            >
              {t('schedules.list.edit')}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              iconLeft={<IconTrash width={13} height={13} />}
              disabled={!canManage}
              lockedReason={canManage ? null : lockedReason}
              onClick={() => onDelete(s)}
            >
              {t('schedules.list.delete')}
            </Button>
          </div>
        ),
      },
    ],
    [conflictIds, devicesById, playlistsById, canManage, lockedReason, onEdit, onDelete],
  );

  return (
    <DataTable
      columns={columns}
      rows={schedules}
      rowKey={(s) => s.id}
      minWidth={860}
      empty={
        <div className="flex flex-col items-center gap-1 py-6 text-center">
          <IconCalendarClock width={20} height={20} className="text-ink-3" aria-hidden="true" />
          <p className="text-sm font-medium text-ink">{t('schedules.empty.title')}</p>
          <p className="max-w-sm text-xs text-ink-3">{t('schedules.empty.description')}</p>
        </div>
      }
      onRowClick={undefined}
    />
  );
}
