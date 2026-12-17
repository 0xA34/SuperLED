/**
 * @vitest-environment node — gọi API trực tiếp qua MSW.
 * FE-04 · BE-09 · NT-02 · NT-06 — lịch phát:
 * - Kịch bản NT-02 trên dữ liệu seed thật (u-hcm, dev-hcm-1, Thứ Ba 2026-12-15):
 *   09:00–09:15 lịch riêng thắng lịch đơn vị; 09:15 lịch đơn vị trở lại;
 *   01:59 Thứ Ba vẫn thuộc lịch tối Thứ Hai (qua đêm); 02:00 lịch này kết thúc.
 * - Validate dùng chung engine: start = end, endDate < startDate, days ngoài 1–7 → 400.
 * - Phân quyền: Operator không gán lịch cả đơn vị (403) và chỉ gán thiết bị được giao.
 * - NT-06: tài khoản HN không tạo/sửa lịch HCM; playlist khác đơn vị bị từ chối.
 * - Nội dung mặc định: cập nhật + kiểm tra cùng đơn vị.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
import { computeDayTimeline, resolveContent } from '@/shared/schedule-engine';
import { buildResolveContext, joinPlaylistsWithMedia, toPlaylistRef } from '@/shared/lib/schedule-adapt';
import { toRule } from './logic';
import type { ScheduleDto } from './types';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => resetDb());

const ORIGIN = 'http://mock.local';

async function call(method: string, path: string, token?: string, body?: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${ORIGIN}/api/v1${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

async function login(username: string): Promise<string> {
  const r = await call('POST', '/auth/login', undefined, { username, password: DEMO_PASSWORD });
  expect(r.status).toBe(200);
  return String(r.body.accessToken);
}

interface SchedulesPayload {
  schedules: ScheduleDto[];
  defaultContent: Record<string, { playlistId: string | null; text: string | null; updatedAt: string }>;
}

const VALID_BODY = {
  unitId: 'u-hcm',
  title: 'Lịch kiểm thử',
  scope: 'device',
  deviceId: 'dev-hcm-1',
  priority: 'LOW',
  days: [2],
  startDate: null,
  endDate: null,
  startMin: 600,
  endMin: 660,
  playlistId: 'pl-1',
  enabled: true,
};

describe('FE-04 · Lịch phát — tích hợp qua MSW (NT-02 + phân quyền + NT-06)', () => {
  it('NT-02: dòng thời gian Thứ Ba của dev-hcm-1 đúng kịch bản (riêng thắng lúc 09:00, đơn vị trở lại 09:15, đêm Thứ Hai kéo tới 02:00)', async () => {
    const token = await login('hcm.admin');
    const r = await call('GET', '/schedules', token);
    expect(r.status).toBe(200);
    const { schedules } = r.body as unknown as SchedulesPayload;
    const rules = schedules.filter((s) => s.unitId === 'u-hcm').map(toRule);

    const segs = computeDayTimeline({ rules, unitId: 'u-hcm', deviceId: 'dev-hcm-1', dateKey: '2026-12-15' });
    const seg = (from: number) => segs.find((s) => s.fromMin <= from && from < s.toMin);

    // 01:59 Thứ Ba vẫn thuộc lịch tối Thứ Hai (sch-3 kéo qua đêm tới 02:00)
    const tail = seg(119);
    expect(tail?.winnerId).toBe('sch-3');
    expect(tail?.fromPrevDay).toBe(true);
    // 02:00 lịch đêm kết thúc — chưa tới 08:00 nên không còn lịch
    expect(seg(120)?.ruleIds ?? []).toEqual([]);
    // 09:00–09:15 lịch riêng sch-2 thắng lịch đơn vị sch-1 (hòa ưu tiên → riêng thiết bị thắng)
    const at0900 = seg(540);
    expect(at0900?.winnerId).toBe('sch-2');
    expect(new Set(at0900?.ruleIds)).toEqual(new Set(['sch-1', 'sch-2']));
    expect(at0900?.conflict).toBe(false);
    // 09:15 lịch đơn vị trở lại, lịch riêng kết thúc
    const at0915 = seg(555);
    expect(at0915?.winnerId).toBe('sch-1');
    expect(at0915?.ruleIds).toEqual(['sch-1']);
    // 17:00 hết giờ hành chính
    expect(seg(1020)?.ruleIds ?? []).toEqual([]);
    // Trọn ngày không có xung đột trên u-hcm (chỉ u-hcm-q1 có cặp xung đột chủ đích)
    expect(segs.every((s) => !s.conflict)).toBe(true);
  });

  it('NT-02: engine chọn nội dung — lúc 09:05 dev-hcm-1 phát playlist của lịch riêng, 09:20 về lịch đơn vị, 03:00 rơi về nội dung mặc định', async () => {
    const token = await login('hcm.admin');
    const [sRes, pRes, mRes] = await Promise.all([
      call('GET', '/schedules', token),
      call('GET', '/playlists', token),
      call('GET', '/media', token),
    ]);
    const { schedules, defaultContent } = sRes.body as unknown as SchedulesPayload;
    const playlists = (pRes.body.playlists as { id: string; unitId: string; name: string; items: { mediaId: string }[] }[]);
    const media = mRes.body.media as { id: string; name: string; type: 'VIDEO' | 'IMAGE'; durationSec: number; status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'; expiry: { startAt: string | null; endAt: string | null } | null }[];

    const playlistRefs = joinPlaylistsWithMedia(playlists, media).map(toPlaylistRef);
    const ctx = buildResolveContext({
      tz: 'Asia/Ho_Chi_Minh',
      unitId: 'u-hcm',
      device: { id: 'dev-hcm-1', unitId: 'u-hcm', name: 'Toàn Trung · LED Indoor' },
      schedules: schedules.filter((s) => s.unitId === 'u-hcm').map(toRule),
      playlists: playlistRefs.filter((p) => p.unitId === 'u-hcm'),
      defaultContent: defaultContent['u-hcm'] ?? null,
    });

    // 09:05 giờ VN = 02:05Z
    const at0905 = resolveContent(ctx, Date.parse('2026-12-15T02:05:00Z'));
    expect(at0905.reason.source).toBe('SCHEDULE');
    expect(at0905.scheduleId).toBe('sch-2');
    expect(at0905.playlistId).toBe('pl-2');

    // 09:20 giờ VN = 02:20Z → lịch đơn vị sch-1 → pl-1
    const at0920 = resolveContent(ctx, Date.parse('2026-12-15T02:20:00Z'));
    expect(at0920.scheduleId).toBe('sch-1');
    expect(at0920.playlistId).toBe('pl-1');

    // 03:00 giờ VN (ngoài mọi lịch) → nội dung mặc định của u-hcm = pl-1
    const at0300 = resolveContent(ctx, Date.parse('2026-12-14T20:00:00Z'));
    expect(at0300.reason.source).toBe('DEFAULT');
    expect(at0300.playlistId).toBe('pl-1');
  });

  it('validate dùng chung engine: start = end → 400 START_EQUALS_END; endDate < startDate → BAD_DATE_ORDER; days ngoài 1–7 → BAD_DAYS', async () => {
    const token = await login('hcm.admin');
    const eq = await call('POST', '/schedules', token, { ...VALID_BODY, startMin: 600, endMin: 600 });
    expect(eq.status).toBe(400);
    expect(eq.body.code).toBe('START_EQUALS_END');

    const order = await call('POST', '/schedules', token, { ...VALID_BODY, startDate: '2026-12-20', endDate: '2026-12-10' });
    expect(order.status).toBe(400);
    expect(order.body.code).toBe('BAD_DATE_ORDER');

    const days = await call('POST', '/schedules', token, { ...VALID_BODY, days: [0, 9] });
    expect(days.status).toBe(400);
    expect(days.body.code).toBe('BAD_DAYS');

    const noTitle = await call('POST', '/schedules', token, { ...VALID_BODY, title: '   ' });
    expect(noTitle.status).toBe(400);
    expect(noTitle.body.code).toBe('TITLE_REQUIRED');
  });

  it('tạo lịch hợp lệ → 201; lịch xuất hiện trong danh sách; sửa → 200; xóa → 200 và biến mất', async () => {
    const token = await login('hcm.admin');
    const created = await call('POST', '/schedules', token, VALID_BODY);
    expect(created.status).toBe(201);
    const sch = created.body.schedule as ScheduleDto;
    expect(sch.title).toBe('Lịch kiểm thử');
    expect(sch.startMin).toBe(600);

    const list1 = await call('GET', '/schedules', token);
    expect((list1.body as unknown as SchedulesPayload).schedules.some((s) => s.id === sch.id)).toBe(true);

    const patched = await call('PATCH', `/schedules/${sch.id}`, token, { title: 'Đổi tên', startMin: 700, endMin: 780 });
    expect(patched.status).toBe(200);
    expect((patched.body.schedule as ScheduleDto).title).toBe('Đổi tên');
    expect((patched.body.schedule as ScheduleDto).startMin).toBe(700);

    const del = await call('DELETE', `/schedules/${sch.id}`, token);
    expect(del.status).toBe(200);
    const list2 = await call('GET', '/schedules', token);
    expect((list2.body as unknown as SchedulesPayload).schedules.some((s) => s.id === sch.id)).toBe(false);
  });

  it('Operator không gán được lịch cả đơn vị → 403, nhưng gán lịch riêng cho thiết bị được giao thì được', async () => {
    const op = await login('op.hcm');
    const unit = await call('POST', '/schedules', op, { ...VALID_BODY, scope: 'unit', deviceId: null });
    expect(unit.status).toBe(403);
    expect(unit.body.code).toBe('FORBIDDEN');

    const own = await call('POST', '/schedules', op, { ...VALID_BODY, deviceId: 'dev-hcm-1' });
    expect(own.status).toBe(201);

    // Thiết bị khác đơn vị (dev-q1-1 thuộc u-hcm-q1) → 400 UNIT_MISMATCH (ràng buộc cùng đơn vị mục 4)
    const crossUnit = await call('POST', '/schedules', op, { ...VALID_BODY, deviceId: 'dev-q1-1' });
    expect(crossUnit.status).toBe(400);
    expect(crossUnit.body.code).toBe('UNIT_MISMATCH');

    // op.q1 có fullUnitAccess ở u-hcm-q1 → gán được lịch cả đơn vị
    const opq1 = await login('op.q1');
    const q1unit = await call('POST', '/schedules', opq1, {
      ...VALID_BODY, unitId: 'u-hcm-q1', scope: 'unit', deviceId: null, playlistId: 'pl-3',
    });
    expect(q1unit.status).toBe(201);
  });

  it('NT-06: tài khoản HN không tạo được lịch ở HCM (403 UNIT_OUT_OF_SCOPE) và không thấy lịch HCM', async () => {
    const hn = await login('hanoi.admin');
    const list = await call('GET', '/schedules', hn);
    const { schedules } = list.body as unknown as SchedulesPayload;
    expect(schedules.every((s) => s.unitId !== 'u-hcm')).toBe(true);

    const cross = await call('POST', '/schedules', hn, { ...VALID_BODY, unitId: 'u-hcm' });
    expect(cross.status).toBe(403);
    expect(cross.body.code).toBe('UNIT_OUT_OF_SCOPE');

    // Playlist HCM trong lịch HN → UNIT_MISMATCH (playlist phải cùng đơn vị)
    const mismatch = await call('POST', '/schedules', hn, {
      ...VALID_BODY,
      unitId: 'u-hn',
      scope: 'unit',
      deviceId: null,
      playlistId: 'pl-1', // pl-1 thuộc u-hcm
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe('UNIT_MISMATCH');
  });

  it('nội dung mặc định: cập nhật playlist/dòng chữ → phản ánh trong GET; playlist khác đơn vị bị từ chối; thao tác ngoài phạm vi → 403', async () => {
    const token = await login('hcm.admin');
    const ok = await call('PUT', '/units/u-hcm/default-content', token, { playlistId: 'pl-2', text: '  Chào mừng  ' });
    expect(ok.status).toBe(200);
    const dc = ok.body.defaultContent as { playlistId: string | null; text: string | null };
    expect(dc.playlistId).toBe('pl-2');
    expect(dc.text).toBe('Chào mừng');

    const list = await call('GET', '/schedules', token);
    const { defaultContent } = list.body as unknown as SchedulesPayload;
    expect(defaultContent['u-hcm']?.playlistId).toBe('pl-2');
    expect(defaultContent['u-hcm']?.text).toBe('Chào mừng');

    // playlist pl-5 thuộc u-hn → không hợp lệ cho u-hcm
    const mismatch = await call('PUT', '/units/u-hcm/default-content', token, { playlistId: 'pl-5', text: null });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe('UNIT_MISMATCH');

    // hanoi.admin không ghi được nội dung mặc định của HCM
    const hn = await login('hanoi.admin');
    const denied = await call('PUT', '/units/u-hcm/default-content', hn, { playlistId: null, text: 'x' });
    expect(denied.status).toBe(403);
  });

  it('GET /schedules của Operator chỉ trả lịch thiết bị được giao (không thấy sch-2 của dev-hcm-1? — op.hcm CÓ được giao dev-hcm-1 nên thấy; lịch đơn vị vẫn thấy để đọc)', async () => {
    const op = await login('op.hcm');
    const r = await call('GET', '/schedules', op);
    const { schedules } = r.body as unknown as SchedulesPayload;
    expect(schedules.some((s) => s.id === 'sch-2')).toBe(true); // dev-hcm-1 được giao cho op.hcm
    expect(schedules.some((s) => s.unitId === 'u-hcm' && s.scope === 'unit')).toBe(true); // đọc lịch đơn vị
  });
});
