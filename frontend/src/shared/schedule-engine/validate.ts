/** Kiểm tra tính hợp lệ của lịch phát — dùng chung cho form Web và server (mock). */
import type { ScheduleInput, ValidateResult, ValidationIssue } from './types';
import { PRIORITY_RANK } from './types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDateKey(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y = 0, m = 0, d = 0] = s.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function validateSchedule(input: Partial<ScheduleInput>): ValidateResult {
  const issues: ValidationIssue[] = [];
  const add = (code: ValidationIssue['code']) => issues.push({ code, key: `schedules.validation.${camel(code)}` });

  if (!input.unitId || !input.unitId.trim()) add('UNIT_REQUIRED');
  if (input.scope !== 'device' && input.scope !== 'unit' && input.scope !== 'group') add('SCOPE_DEVICE_REQUIRED');
  if (input.scope === 'group' && !input.groupId?.trim()) add('SCOPE_DEVICE_REQUIRED');
  if (input.scope === 'device' && (!input.deviceId || !input.deviceId.trim())) add('SCOPE_DEVICE_REQUIRED');

  if (!input.title || !input.title.trim()) add('TITLE_REQUIRED');

  if (input.priority && !(input.priority in PRIORITY_RANK)) add('BAD_PRIORITY');

  const days = input.days ?? [];
  if (!Array.isArray(days)) {
    add('BAD_DAYS');
  } else if (days.length > 0) {
    const bad = days.some((d) => !Number.isInteger(d) || d < 1 || d > 7);
    const dup = new Set(days).size !== days.length;
    if (bad || dup) add('BAD_DAYS');
  }

  const { startDate, endDate } = input;
  if (startDate != null && !validDateKey(startDate)) add('BAD_DATE_FORMAT');
  if (endDate != null && !validDateKey(endDate)) add('BAD_DATE_FORMAT');
  if (startDate && endDate && validDateKey(startDate) && validDateKey(endDate) && endDate < startDate) {
    add('BAD_DATE_ORDER');
  }

  const { startMin, endMin } = input;
  const timeOk = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 1440;
  if (!timeOk(startMin) || !timeOk(endMin)) {
    add('BAD_TIME');
  } else if (startMin === endMin) {
    add('START_EQUALS_END');
  }

  if (!input.playlistId || !input.playlistId.trim()) add('PLAYLIST_REQUIRED');

  return { ok: issues.length === 0, issues };
}

function camel(code: string): string {
  return code
    .toLowerCase()
    .replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}
