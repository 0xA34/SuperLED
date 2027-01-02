import { describe, expect, it } from 'vitest';
import { computeDayTimeline, rulesForDevice } from '@/shared/schedule-engine';
import { candidateConflicts, fieldErrorsFromValidation, toFormValues, toRule } from './logic';
import type { ScheduleDto, ScheduleFormValues } from './types';

const mk = (over: Partial<ScheduleDto>): ScheduleDto => ({
  id: 'sch-x', unitId: 'u-hcm-q1', title: 'Lịch', scope: 'unit', deviceId: null, priority: 'MEDIUM',
  days: [], startDate: null, endDate: null, startMin: 360, endMin: 720, playlistId: 'pl-3', enabled: true,
  createdAt: '', updatedAt: '', ...over,
});

const form = (over: Partial<ScheduleFormValues> = {}): ScheduleFormValues => ({
  unitId: 'u-hcm-q1', title: 'Ứng viên', scope: 'unit', deviceId: null, priority: 'MEDIUM', days: [3],
  startDate: null, endDate: null, startMin: 660, endMin: 840, playlistId: 'pl-3', enabled: true, ...over,
});

describe('FE-04 · logic lịch phát', () => {
  it('giữ nhóm khi mở lại lịch và yêu cầu chọn nhóm trước khi lưu', () => {
    const group = mk({ scope: 'group', groupId: 'lobby', groupDeviceIds: ['a', 'b'] });
    expect(toFormValues(group)).toMatchObject({ scope: 'group', groupId: 'lobby', groupDeviceIds: ['a', 'b'] });
    expect(fieldErrorsFromValidation(form({ scope: 'group' }))).toHaveProperty('groupId');
  });

  it('chỉ báo trùng nếu hai nhóm hoặc lịch riêng cùng nhắm đến một Box', () => {
    const candidate = form({ scope: 'group', groupId: 'lobby', groupDeviceIds: ['a', 'b'] });
    const schedules = [
      mk({ id: 'shared', scope: 'group', groupId: 'floor', groupDeviceIds: ['b', 'c'] }),
      mk({ id: 'other', scope: 'group', groupId: 'stairs', groupDeviceIds: ['d'] }),
      mk({ id: 'direct', scope: 'device', deviceId: 'a' }),
      mk({ id: 'whole', scope: 'unit' }),
    ];
    expect(candidateConflicts(candidate, schedules, null).map(c => c.bId).sort()).toEqual(['direct', 'shared']);
  });

  it('lịch nhóm qua đêm ưu tiên hơn lịch đơn vị cùng mức, chỉ trên màn hình thành viên', () => {
    const rules = [
      toRule(mk({ id: 'whole', days: [2], startMin: 0, endMin: 180 })),
      toRule(mk({ id: 'group', scope: 'group', groupId: 'lobby', groupDeviceIds: ['a'], days: [1], startMin: 1320, endMin: 120 })),
    ];
    const unitId = 'u-hcm-q1';
    const timeline = (deviceId: string) => computeDayTimeline({ rules, deviceId, unitId, dateKey: '2026-12-29' });
    expect(timeline('a')[0]).toMatchObject({ fromMin: 0, toMin: 120, winnerId: 'group', conflict: false });
    expect(timeline('b')[0]?.winnerId).toBe('whole');
    expect(rulesForDevice(rules, 'u-other', 'a')).toEqual([]);
  });

  it('candidateConflicts: lịch ứng viên MEDIUM 11:00–14:00 thứ Tư trùng sch-5 & sch-6 (cùng đơn vị, cùng phạm vi)', () => {
    const schedules = [
      mk({ id: 'sch-5', days: [1, 2, 3, 4, 5, 6], startMin: 360, endMin: 720 }),
      mk({ id: 'sch-6', days: [3], startMin: 660, endMin: 840 }),
    ];
    const c = candidateConflicts(form(), schedules, null);
    const pairs = c.map((x) => `${x.aId}-${x.bId}`).sort();
    expect(pairs).toEqual(['__candidate__-sch-5', '__candidate__-sch-6']);
  });

  it('candidateConflicts: khác priority hoặc khác phạm vi thì không tính xung đột', () => {
    const schedules = [mk({ id: 'sch-5', days: [1, 2, 3], startMin: 360, endMin: 720, priority: 'HIGH' })];
    expect(candidateConflicts(form({ priority: 'MEDIUM' }), schedules, null)).toHaveLength(0);
    const device = [mk({ id: 'sch-d', scope: 'device', deviceId: 'dev-x', days: [3], startMin: 360, endMin: 720 })];
    expect(candidateConflicts(form(), device, null)).toHaveLength(0);
  });

  it('candidateConflicts: khi sửa chính lịch đó thì bỏ qua chính nó', () => {
    const schedules = [mk({ id: 'sch-6', days: [3], startMin: 660, endMin: 840 })];
    expect(candidateConflicts(form({ title: 'Bản sửa' }), schedules, 'sch-6')).toHaveLength(0);
  });

  it('candidateConflicts: lịch tắt không sinh xung đột', () => {
    const schedules = [mk({ id: 'sch-6', days: [3], startMin: 660, endMin: 840 })];
    expect(candidateConflicts(form({ enabled: false }), schedules, null)).toHaveLength(0);
  });

  it('fieldErrorsFromValidation: thiếu tên, giờ trùng nhau, ngày kết thúc trước ngày bắt đầu, thiếu playlist', () => {
    expect(fieldErrorsFromValidation(form({ title: '  ' }))).toHaveProperty('title');
    expect(fieldErrorsFromValidation(form({ startMin: 600, endMin: 600 }))).toHaveProperty('startMin');
    expect(fieldErrorsFromValidation(form({ startDate: '2026-12-20', endDate: '2026-12-10' }))).toHaveProperty('endDate');
    expect(fieldErrorsFromValidation(form({ playlistId: '' }))).toHaveProperty('playlistId');
    expect(fieldErrorsFromValidation(form({ scope: 'device', deviceId: null }))).toHaveProperty('deviceId');
    expect(fieldErrorsFromValidation(form({ days: [0, 8] }))).toHaveProperty('days');
    expect(Object.keys(fieldErrorsFromValidation(form()))).toEqual([]);
  });

  it('toRule / toFormValues khứ hồi giữ nguyên dữ liệu lịch', () => {
    const s = mk({ id: 'sch-3', title: 'Đêm thứ Hai', priority: 'HIGH', days: [1], startMin: 1320, endMin: 120, unitId: 'u-hcm', playlistId: 'pl-2' });
    const rule = toRule(s);
    expect(rule).toMatchObject({ id: 'sch-3', priority: 'HIGH', startMin: 1320, endMin: 120, days: [1] });
    const back = toFormValues(s);
    expect(back).toEqual({
      unitId: 'u-hcm', title: 'Đêm thứ Hai', scope: 'unit', deviceId: null, priority: 'HIGH', days: [1],
      startDate: null, endDate: null, startMin: 1320, endMin: 120, playlistId: 'pl-2', enabled: true,
    });
  });
});
