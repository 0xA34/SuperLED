import { useEffect, useMemo, useState } from 'react';
import { Drawer } from '@/shared/ui/Drawer';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Switch } from '@/shared/ui/Field';
import { Banner } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { parseTimeToMinutes, normalizeTime } from '@/shared/lib/datetime';
import { formatMinutes, isOvernight, DAY_LABELS } from '@/shared/schedule-engine';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { Link } from 'react-router-dom';
import { useScreenGroups } from '@/features/devices/groups';
import { useDevicesQuery } from '@/features/devices/hooks';
import { usePlaylistsQuery } from '@/features/playlists/hooks';
import { useCreateScheduleMutation, useUpdateScheduleMutation } from '../hooks';
import {
  assignableDevices,
  candidateConflicts,
  canUseUnitScope,
  fieldErrorsFromValidation,
  toFormValues,
} from '../logic';
import type { ScheduleDto, ScheduleFormValues } from '../types';
import { IconTriangleAlert, IconInfo } from '@/shared/ui/icons/status';
import { IconCheck } from '@/shared/ui/icons/status';

const EMPTY_FORM: ScheduleFormValues = {
  unitId: '',
  title: '',
  scope: 'unit',
  deviceId: null,
  priority: 'MEDIUM',
  days: [],
  startDate: null,
  endDate: null,
  startMin: 8 * 60,
  endMin: 17 * 60,
  playlistId: '',
  enabled: true,
};

function minutesToTimeLabel(min: number): string {
  return formatMinutes(min);
}

/** Drawer tạo/sửa lịch: validate bằng `validateSchedule`, cảnh báo xung đột realtime khi nhập. */
export function ScheduleFormDrawer({
  open,
  onOpenChange,
  editing,
  schedules,
  defaultUnitId,
  presetGroup,
}: {
  presetGroup?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ScheduleDto | null;
  schedules: readonly ScheduleDto[];
  defaultUnitId: string | null;
}) {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const devicesQ = useDevicesQuery();
  const playlistsQ = usePlaylistsQuery();
  const createMut = useCreateScheduleMutation();
  const updateMut = useUpdateScheduleMutation();

  const [values, setValues] = useState<ScheduleFormValues>(EMPTY_FORM);
  const groups = useScreenGroups(values.unitId, open && values.scope === 'group');
  const selectedGroup = groups.data?.find(g => g.id === values.groupId);
  const [startText, setStartText] = useState('08:00');
  const [endText, setEndText] = useState('17:00');
  const [touched, setTouched] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  // Chỉ nạp lại form khi drawer MỞ (hoặc đổi lịch đang sửa) — không reset khi dữ liệu nền tải xong.
  const formKey = open ? (editing ? `edit:${editing.id}` : `new:${defaultUnitId ?? ''}`) : null;
  if (formKey !== loadedKey) {
    setLoadedKey(formKey);
    setTouched(false);
    if (open) {
      if (editing) {
        const v = toFormValues(editing);
        setValues(v);
        setStartText(minutesToTimeLabel(v.startMin));
        setEndText(minutesToTimeLabel(v.endMin));
      } else {
        const unitDefaults = defaultUnitId ?? scope.units.find((u) => scope.writableUnitIds.has(u.id))?.id ?? '';
        const unit = scope.units.find((u) => u.id === unitDefaults);
        setValues({
          ...EMPTY_FORM,
          unitId: unitDefaults,
          scope: presetGroup ? 'group' : unit && canUseUnitScope(user!, unit.id) ? 'unit' : 'device',
          groupId: presetGroup ?? undefined,
          playlistId: '',
        });
        setStartText('08:00');
        setEndText('17:00');
      }
    }
  }

  // Bổ sung mặc định khi dữ liệu nền (playlist/thiết bị) tải xong SAU khi mở drawer — chỉ điền ô còn trống.
  const firstPlaylistId = useMemo(() => {
    if (!open || editing || values.playlistId) return '';
    const list = (playlistsQ.data?.playlists ?? []).filter((p) => p.unitId === values.unitId);
    return list[0]?.id ?? '';
  }, [open, editing, values.playlistId, values.unitId, playlistsQ.data]);
  useEffect(() => {
    if (firstPlaylistId) setValues((v) => (v.playlistId ? v : { ...v, playlistId: firstPlaylistId }));
  }, [firstPlaylistId]);

  const devices = useMemo(
    () => (devicesQ.data ?? []).filter((d) => !d.isRevoked),
    [devicesQ.data],
  );
  const devicesForUnit = useMemo(() => {
    if (!user) return [];
    return assignableDevices(user, devices, values.unitId, (d) => {
      if (user.role !== 'OPERATOR') return true;
      return user.assignedDeviceIds.includes(d.id);
    });
  }, [user, devices, values.unitId]);

  const unitPlaylists = useMemo(
    () => (playlistsQ.data?.playlists ?? []).filter((p) => p.unitId === values.unitId),
    [playlistsQ.data, values.unitId],
  );

  // Điền sẵn thiết bị đầu tiên cho lịch riêng khi danh sách thiết bị tải xong sau khi mở drawer.
  const firstDeviceId = useMemo(() => {
    if (!open || values.scope !== 'device' || values.deviceId) return '';
    return devicesForUnit[0]?.id ?? '';
  }, [open, values.scope, values.deviceId, devicesForUnit]);
  useEffect(() => {
    if (firstDeviceId) setValues((v) => (v.deviceId ? v : { ...v, deviceId: firstDeviceId }));
  }, [firstDeviceId]);
  const writableUnits = useMemo(
    () => scope.units.filter((u) => scope.writableUnitIds.has(u.id)),
    [scope.units, scope.writableUnitIds],
  );

  const unitScopeAllowed = user ? canUseUnitScope(user, values.unitId) : false;
  const errors = fieldErrorsFromValidation(values);
  const conflicts = useMemo(() => candidateConflicts(
    { ...values, groupDeviceIds: selectedGroup?.boxes }, schedules, editing?.id ?? null,
  ), [values, schedules, editing, selectedGroup]);

  const timeError = (() => {
    const s = parseTimeToMinutes(startText);
    const e = parseTimeToMinutes(endText);
    if (s === null || e === null) return t('schedules.validation.badTime');
    if (s === e) return t('schedules.validation.startEqualsEnd');
    return null;
  })();

  const patch = (next: Partial<ScheduleFormValues>): void => setValues((v) => ({ ...v, ...next }));

  const onToggleDay = (day: number): void => {
    setValues((v) => ({
      ...v,
      days: v.days.includes(day) ? v.days.filter((d) => d !== day) : [...v.days, day].sort((a, b) => a - b),
    }));
  };

  const onStartTimeChange = (text: string): void => {
    setStartText(text);
    const m = parseTimeToMinutes(text);
    if (m !== null) patch({ startMin: m });
  };
  const onEndTimeChange = (text: string): void => {
    setEndText(text);
    const m = parseTimeToMinutes(text);
    if (m !== null) patch({ endMin: m });
  };

  const canSubmit =
    (values.scope !== 'group' || Boolean(selectedGroup?.boxes.length && !groups.isError && !groups.isFetching)) &&
    Object.keys(errors).length === 0 &&
    !timeError &&
    !createMut.isPending &&
    !updateMut.isPending;

  const submit = (): void => {
    setTouched(true);
    if (!canSubmit) return;
    const input: ScheduleFormValues = {
      ...values,
      title: values.title.trim(),
      deviceId: values.scope === 'device' ? values.deviceId : null,
      groupId: values.scope === 'group' ? selectedGroup?.id : undefined,
      groupDeviceIds: values.scope === 'group' ? selectedGroup?.boxes : undefined,
      startMin: values.startMin,
      endMin: values.endMin,
    };
    if (editing) {
      updateMut.mutate({ scheduleId: editing.id, input }, { onSuccess: () => onOpenChange(false) });
    } else {
      createMut.mutate(input, { onSuccess: () => onOpenChange(false) });
    }
  };

  const overnight = !timeError && isOvernight(values.startMin, values.endMin);

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? t('schedules.form.titleEdit') : t('schedules.form.titleCreate')}
      subtitle={t('schedules.form.scope') + ' · ' + t('schedules.form.timeHint')}
      width="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button variant="primary" loading={createMut.isPending || updateMut.isPending} onClick={submit} disabled={touched && !canSubmit}>
            {t('schedules.form.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t('schedules.form.unit')} htmlFor="sch-unit" required error={touched && errors.unitId ? t(errors.unitId) : null}>
          <Select
            id="sch-unit"
            value={values.unitId}
            disabled={Boolean(editing)}
            onChange={(e) => patch({ unitId: e.target.value, deviceId: null, groupId: undefined, playlistId: '' })}
          >
            <option value="">—</option>
            {writableUnits.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </Select>
        </Field>

        <Field label={t('schedules.form.scope')} htmlFor="sch-scope" required>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('schedules.form.scope')}>
            <button
              type="button"
              aria-pressed={values.scope === 'unit'}
              disabled={!unitScopeAllowed}
              title={!unitScopeAllowed ? t('schedules.form.scopeUnitLocked') : undefined}
              onClick={() => patch({ scope: 'unit', deviceId: null })}
              className={cx(
                'h-7 rounded-sm border px-2.5 text-xs font-medium transition-colors',
                values.scope === 'unit' ? 'border-accent-line bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-ink-2 hover:text-ink',
                !unitScopeAllowed && 'cursor-not-allowed opacity-45',
              )}
            >
              {t('schedules.form.scopeUnit')}
            </button>
            <button
              type="button"
              aria-pressed={values.scope === 'device'}
              onClick={() => patch({ scope: 'device', deviceId: values.deviceId ?? devicesForUnit[0]?.id ?? null })}
              className={cx(
                'h-7 rounded-sm border px-2.5 text-xs font-medium transition-colors',
                values.scope === 'device' ? 'border-accent-line bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-ink-2 hover:text-ink',
              )}
            >
              {t('schedules.form.scopeDevice')}
            </button>
            <button type="button" aria-pressed={values.scope === 'group'}
              onClick={() => patch({ scope: 'group', deviceId: null })}
              className={cx(
                'h-7 rounded-sm border px-2.5 text-xs font-medium transition-colors',
                values.scope === 'group' ? 'border-accent-line bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-ink-2 hover:text-ink',
              )}>
              Nhóm màn hình
            </button>
          </div>
          {!unitScopeAllowed ? <p className="mt-1 text-2xs text-ink-3">{t('schedules.form.scopeUnitLocked')}</p> : null}
        </Field>

        {values.scope === 'group' && (
          <Field label="Chọn nhóm màn hình" htmlFor="sch-group" required
            error={touched && !selectedGroup?.boxes.length ? 'Hãy chọn một nhóm có màn hình.' : null}>
            <Select id="sch-group" disabled={groups.isLoading || groups.isError} value={values.groupId ?? ''}
              onChange={e => patch({ groupId: e.target.value })}>
              <option value="">{groups.isLoading ? 'Đang tải nhóm…' : 'Chọn nhóm'}</option>
              {groups.data?.map(g => <option key={g.id} value={g.id} disabled={!g.boxes.length}>
                {g.name} · {g.boxes.length} màn hình
              </option>)}
            </Select>
            {groups.isError ? <Button size="sm" onClick={() => void groups.refetch()}>Không tải được nhóm. Thử lại</Button> :
              !groups.isLoading && !groups.data?.some(g => g.boxes.length) ?
                <p className="text-xs text-ink-3">Chưa có nhóm khả dụng. <Link className="text-accent-text underline" to="/devices?tab=groups">Xem nhóm màn hình</Link></p>
                : selectedGroup ? <div className="rounded-md bg-surface-2 p-3 text-xs text-ink-2">
                  <p className="font-semibold">Áp dụng cho {selectedGroup.boxes.length} màn hình khi phát hành</p>
                  <p className="mt-1 max-h-24 overflow-auto break-words">{devicesForUnit.filter(d => selectedGroup.boxes.includes(d.id)).map(d => d.name).join(', ')}</p>
                </div> : null}
          </Field>
        )}

        {values.scope === 'device' ? (
          <Field label={t('schedules.form.device')} htmlFor="sch-device" required error={touched && errors.deviceId ? t(errors.deviceId) : null}>
            <Select id="sch-device" value={values.deviceId ?? ''} onChange={(e) => patch({ deviceId: e.target.value || null })}>
              <option value="">{t('schedules.form.devicePlaceholder')}</option>
              {devicesForUnit.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </Select>
            {devicesForUnit.length === 0 ? <p className="mt-1 text-2xs text-ink-3">{t('schedules.form.deviceEmpty')}</p> : null}
          </Field>
        ) : null}

        <Field label={t('schedules.form.title')} htmlFor="sch-title" required error={touched && errors.title ? t(errors.title) : null}>
          <Input id="sch-title" value={values.title} maxLength={80} placeholder={t('schedules.form.titlePlaceholder')} onChange={(e) => patch({ title: e.target.value })} invalid={Boolean(touched && errors.title)} />
        </Field>

        <Field label={t('schedules.form.campaign')} htmlFor="sch-campaign"><Input id="sch-campaign" maxLength={120} value={values.campaign ?? ''} onChange={(e) => patch({ campaign: e.target.value || null })} /></Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('schedules.form.priority')} htmlFor="sch-priority" hint={t('schedules.form.priorityHint')}>
            <Select id="sch-priority" value={values.priority} onChange={(e) => patch({ priority: e.target.value as ScheduleFormValues['priority'] })}>
              {(['LOW', 'MEDIUM', 'HIGH'] as const).map((p) => (
                <option key={p} value={p}>{t(`schedules.priority.${p}`)}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('schedules.form.playlist')} htmlFor="sch-playlist" required error={touched && errors.playlistId ? t(errors.playlistId) : null}>
            <Select id="sch-playlist" value={values.playlistId} onChange={(e) => patch({ playlistId: e.target.value })} invalid={Boolean(touched && errors.playlistId)}>
              <option value="">{t('schedules.form.playlistPlaceholder')}</option>
              {unitPlaylists.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
            {unitPlaylists.length === 0 ? <p className="mt-1 text-2xs text-ink-3">{t('schedules.form.playlistEmpty')}</p> : null}
          </Field>
        </div>

        <Field label={t('schedules.form.days')} hint={t('schedules.form.daysAll')} error={touched && errors.days ? t(errors.days) : null}>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t('schedules.form.days')}>
            {DAY_LABELS.map((label, i) => {
              const day = i + 1;
              const active = values.days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleDay(day)}
                  className={cx(
                    'h-7 min-w-9 rounded-sm border px-2 text-2xs font-medium transition-colors',
                    active ? 'border-accent-line bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-ink-2 hover:text-ink',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('schedules.form.startDate')} htmlFor="sch-start-date" error={touched && errors.startDate ? t(errors.startDate) : null} hint={t('schedules.form.dateHint')}>
            <Input id="sch-start-date" type="date" value={values.startDate ?? ''} onChange={(e) => patch({ startDate: e.target.value || null })} />
          </Field>
          <Field label={t('schedules.form.endDate')} htmlFor="sch-end-date" error={touched && errors.endDate ? t(errors.endDate) : null}>
            <Input id="sch-end-date" type="date" value={values.endDate ?? ''} onChange={(e) => patch({ endDate: e.target.value || null })} />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('schedules.form.startTime')} htmlFor="sch-start-time" required error={touched && timeError ? timeError : null} hint={t('schedules.form.timeHint')}>
            <Input id="sch-start-time" type="time" value={startText} onChange={(e) => onStartTimeChange(normalizeTime(e.target.value) || e.target.value)} invalid={Boolean(touched && timeError)} />
          </Field>
          <Field label={t('schedules.form.endTime')} htmlFor="sch-end-time" required>
            <Input id="sch-end-time" type="time" value={endText} onChange={(e) => onEndTimeChange(normalizeTime(e.target.value) || e.target.value)} invalid={Boolean(touched && timeError)} />
          </Field>
        </div>

        {overnight ? (
          <Banner tone="info" icon={<IconInfo width={14} height={14} />}>
            {t('schedules.form.overnightNote', { end: formatMinutes(values.endMin) })}
          </Banner>
        ) : null}

        <div className="flex items-center gap-2">
          <Switch checked={values.enabled} onChange={(v) => patch({ enabled: v })} label={t('schedules.form.enabled')} />
          <span className="text-xs text-ink-2">{t('schedules.form.enabled')}</span>
        </div>

        {conflicts.length > 0 ? (
          <Banner tone="warn" icon={<IconTriangleAlert width={15} height={15} />} title={t('schedules.form.conflictTitle')}>
            <p className="text-xs">{t('schedules.form.conflictHint')}</p>
            <ul className="mt-1 list-disc pl-5 text-xs">
              {conflicts.map((c) => (
                <li key={`${c.aId}-${c.bId}`} className="font-mono text-2xs">{c.detail}</li>
              ))}
            </ul>
          </Banner>
        ) : (
          <p className="flex items-center gap-1.5 text-2xs text-ok-fg">
            <IconCheck width={13} height={13} aria-hidden="true" /> {t('schedules.form.noConflict')}
          </p>
        )}
      </div>
    </Drawer>
  );
}
