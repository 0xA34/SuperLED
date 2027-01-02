/** Logic thuần cho Lịch phát: chuyển đổi form ↔ lịch, kiểm tra quyền gán, tìm xung đột hiển thị. */
import { findConflicts, validateSchedule, type ScheduleRule } from '@/shared/schedule-engine';
import { canAssignUnitSchedule, canTargetDevice, type AuthUser } from '@/shared/auth/permissions';
import type { ScheduleDto, ScheduleFormValues } from './types';
import type { DeviceDto } from '@/features/devices/types';

export function toRule(s: ScheduleDto): ScheduleRule {
  return {
    id: s.id,
    unitId: s.unitId,
    scope: s.scope,
    ...(s.scope === 'group' ? { groupId: s.groupId, groupDeviceIds: s.groupDeviceIds } : {}),
    deviceId: s.deviceId,
    title: s.title,
    priority: s.priority,
    days: s.days,
    startDate: s.startDate,
    endDate: s.endDate,
    startMin: s.startMin,
    endMin: s.endMin,
    playlistId: s.playlistId,
    enabled: s.enabled,
  };
}

export function toRuleFromForm(f: ScheduleFormValues): ScheduleRule {
  return {
    id: '__candidate__',
    unitId: f.unitId,
    scope: f.scope,
    ...(f.scope === 'group' ? { groupId: f.groupId, groupDeviceIds: f.groupDeviceIds } : {}),
    deviceId: f.scope === 'device' ? f.deviceId : null,
    title: f.title,
    priority: f.priority,
    days: [...f.days].sort((a, b) => a - b),
    startDate: f.startDate,
    endDate: f.endDate,
    startMin: f.startMin,
    endMin: f.endMin,
    playlistId: f.playlistId,
    enabled: f.enabled,
  };
}

export function toFormValues(s: ScheduleDto): ScheduleFormValues {
  return {
    ...(s.revision !== undefined ? { revision: s.revision } : {}),
    ...(s.campaign ? { campaign: s.campaign } : {}),
    unitId: s.unitId,
    title: s.title,
    scope: s.scope,
    ...(s.scope === 'group' ? { groupId: s.groupId, groupDeviceIds: s.groupDeviceIds } : {}),
    deviceId: s.deviceId,
    priority: s.priority,
    days: [...s.days],
    startDate: s.startDate,
    endDate: s.endDate,
    startMin: s.startMin,
    endMin: s.endMin,
    playlistId: s.playlistId,
    enabled: s.enabled,
  };
}

/** Thiết bị mà tài khoản được gán lịch trong một đơn vị (Operator chỉ thiết bị được giao). */
export function assignableDevices(user: AuthUser, devices: readonly DeviceDto[], unitId: string, ctxCanAccess: (d: DeviceDto) => boolean): DeviceDto[] {
  return devices.filter((d) => d.unitId === unitId && !d.isRevoked && ctxCanAccess(d) && canTargetDevice(user, d.id));
}

/** Có được phép gán lịch cho cả đơn vị không? (cần fullUnitAccess với Operator — mục 2.2). */
export function canUseUnitScope(user: AuthUser, unitId: string): boolean {
  return canAssignUnitSchedule(user, unitId, true);
}

/** Cảnh báo xung đột cho lịch ứng viên (đang sửa) với các lịch hiện có. */
export function candidateConflicts(candidate: ScheduleFormValues, schedules: readonly ScheduleDto[], editingId: string | null): { detail: string; aId: string; bId: string }[] {
  const rule = toRuleFromForm(candidate);
  rule.id = editingId ?? '__candidate__';
  const others = schedules.filter((s) => s.id !== editingId).map(toRule);
  if (!rule.enabled || rule.startMin === rule.endMin) return [];
  const all = [rule, ...others];
  return findConflicts(all).filter((c) => c.aId === rule.id || c.bId === rule.id);
}

/** Validate form (dùng chung validateSchedule của engine) → map lỗi theo trường để hiển thị cạnh input. */
export function fieldErrorsFromValidation(values: ScheduleFormValues): Record<string, string> {
  const result = validateSchedule({
    unitId: values.unitId,
    scope: values.scope,
    ...(values.scope === 'group' ? { groupId: values.groupId, groupDeviceIds: values.groupDeviceIds } : {}),
    deviceId: values.deviceId,
    title: values.title,
    priority: values.priority,
    days: values.days,
    startDate: values.startDate,
    endDate: values.endDate,
    startMin: values.startMin,
    endMin: values.endMin,
    playlistId: values.playlistId,
    enabled: values.enabled,
  });
  const map: Record<string, string> = {};
  for (const issue of result.issues) {
    switch (issue.code) {
      case 'TITLE_REQUIRED':
        map.title = issue.key;
        break;
      case 'START_EQUALS_END':
      case 'BAD_TIME':
        map.startMin = issue.key;
        map.endMin = issue.key;
        break;
      case 'BAD_DATE_ORDER':
        map.endDate = issue.key;
        break;
      case 'BAD_DATE_FORMAT':
        map.startDate = issue.key;
        break;
      case 'BAD_DAYS':
        map.days = issue.key;
        break;
      case 'PLAYLIST_REQUIRED':
        map.playlistId = issue.key;
        break;
      case 'SCOPE_DEVICE_REQUIRED':
        map[values.scope === 'group' ? 'groupId' : 'deviceId'] = issue.key;
        break;
      case 'UNIT_REQUIRED':
        map.unitId = issue.key;
        break;
      default:
        map.form = issue.key;
    }
  }
  return map;
}
