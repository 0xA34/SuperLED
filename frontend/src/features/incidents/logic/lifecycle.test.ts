import { describe, expect, it } from 'vitest';
import { transitionIncident } from './lifecycle';
const input = { deviceId: 'box', cause: 'DISCONNECTED' as const, thresholdMs: 300_000 };
describe('VH-01 · vòng đời sự cố', () => {
 it('gián đoạn ngắn không gửi email và không gửi email phục hồi', () => {
  const a = transitionIncident(null, { ...input, active: true, now: 0 });
  const b = transitionIncident(a.episode, { ...input, active: false, now: 60_000 });
  expect(a.notifications).toEqual([]); expect(b.notifications).toEqual([]); expect(b.episode?.resolvedAt).toBe(60_000);
 });
 it('vượt ngưỡng chỉ gửi một email và một email phục hồi', () => {
  const a = transitionIncident(null, { ...input, active: true, now: 0 });
  const b = transitionIncident(a.episode, { ...input, active: true, now: 300_000 });
  const c = transitionIncident(b.episode, { ...input, active: true, now: 600_000 });
  const d = transitionIncident(c.episode, { ...input, active: false, now: 601_000 });
  const e = transitionIncident(d.episode, { ...input, active: false, now: 602_000 });
  expect(b.notifications).toEqual(['INCIDENT']); expect(c.notifications).toEqual([]); expect(d.notifications).toEqual(['RECOVERY']); expect(e.notifications).toEqual([]);
 });
 it('phân biệt nguyên nhân và tạo đợt mới sau phục hồi', () => {
  const a = transitionIncident(null, { ...input, active: true, now: 0 });
  expect(() => transitionIncident(a.episode, { ...input, cause: 'MISSING_CONTENT', active: true, now: 1 })).toThrow();
  const b = transitionIncident(a.episode, { ...input, active: false, now: 10 });
  const c = transitionIncident(b.episode, { ...input, active: true, now: 20 }); expect(c.episode?.startedAt).toBe(20);
 });
});
