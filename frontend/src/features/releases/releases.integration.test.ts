/** @vitest-environment node */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb, resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());
beforeEach(() => resetDb());
async function request(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(`http://mock.local/api/v1${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() as Record<string, unknown> };
}
async function login(username: string) { const r = await request('POST', '/auth/login', undefined, { username, password: DEMO_PASSWORD }); expect(r.status).toBe(200); return r.data.accessToken as string; }
const unit = '/releases/unit/u-hcm';
describe('Phát hành · VH-06 · NT-12', () => {
  it('duyệt độc lập và sửa sau duyệt phải quay về chờ duyệt', async () => {
    const admin = await login('hcm.admin'); const superuser = await login('superadmin');
    const submit = await request('POST', `${unit}/submit`, admin); expect(submit.status).toBe(200);
    expect((await request('POST', `${unit}/approve`, admin)).status).toBe(403);
    expect((await request('POST', `${unit}/approve`, superuser)).status).toBe(200);
    const edit = await request('PATCH', '/schedules/sch-1', admin, { title: 'Lịch đã sửa sau duyệt' }); expect(edit.status).toBe(200);
    const d = await request('GET', unit, admin); expect((d.data.draftState as { status: string }).status).toBe('PENDING_APPROVAL');
    const publish = await request('POST', `${unit}/publish`, admin); expect(publish.status).toBe(409);
  });
  it('thêm Box sau duyệt không được phát hành theo ảnh chụp cũ', async () => {
    const admin = await login('hcm.admin'); const superuser = await login('superadmin');
    expect((await request('POST', `${unit}/submit`, admin)).status).toBe(200);
    expect((await request('POST', `${unit}/approve`, superuser)).status).toBe(200);
    const db = getDb(); const device = db.devices.find((d) => d.id === 'dev-hcm-1'); if (!device) throw Error('fixture');
    db.devices.push({ ...device, id: 'dev-new', name: 'Box mới' });
    const publish = await request('POST', `${unit}/publish`, admin); expect(publish.status).toBe(409); expect(publish.data.code).toBe('APPROVAL_STALE');
  });
  it('operator chỉ được giao một số Box không được phát hành toàn đơn vị', async () => {
    const op = await login('op.hcm'); const r = await request('POST', `${unit}/submit`, op); expect(r.status).toBe(403);
  });
  it('bản trực tiếp vẫn chặn xung đột lịch và không cho phát hành', async () => {
    const admin = await login('hcm.admin'); const r = await request('POST', '/releases/unit/u-hcm-q1/publish', admin); expect(r.status).toBe(422); expect(r.data.code).toBe('PUBLISH_BLOCKED');
  });
  it('duyệt và phát hành tạo lịch sử và phiên bản Box riêng, ảnh chụp bất biến', async () => {
    const admin = await login('hcm.admin'); const superuser = await login('superadmin');
    expect((await request('POST', `${unit}/submit`, admin)).status).toBe(200);
    expect((await request('POST', `${unit}/approve`, superuser)).status).toBe(200);
    const r = await request('POST', `${unit}/publish`, admin); expect(r.status).toBe(200);
    const release = r.data.release as { id: string; deliveries: { deviceId: string; version: number }[]; snapshot: { schedules: { title: string }[] } };
    expect(release.deliveries.find((d) => d.deviceId === 'dev-hcm-1')?.version).toBe(8);
    expect(release.deliveries.find((d) => d.deviceId === 'dev-hcm-2')?.version).toBe(8);
    expect((r.data.history as { id: string }[]).some((x) => x.id === release.id)).toBe(true);
    expect((await request('PATCH', '/schedules/sch-1', admin, { title: 'Nháp sau phát hành' })).status).toBe(200);
    expect(getDb().releases.find((x) => x.id === release.id)?.snapshot.schedules.some((s) => s.title === 'Nháp sau phát hành')).toBe(false);
  });
  it('API mô phỏng từ chối vai trò không có quyền và chế độ không hợp lệ', async () => {
    const op = await login('op.hcm'); const admin = await login('hcm.admin');
    expect((await request('POST', '/releases/sim/dev-hcm-1', op, { mode: 'retry' })).status).toBe(403);
    expect((await request('POST', '/releases/sim/dev-hcm-1', admin, { mode: 'bad' })).status).toBe(400);
    expect((await request('POST', '/releases/sim/dev-hcm-1', admin, { mode: 'MISSING_FILE' })).status).toBe(200);
    expect(getDb().sim.get('dev-hcm-1')?.failNextDownload).toBe('MISSING_FILE');
  });

  it('lịch sử có thể truy xuất hết qua các trang, không cắt ở 20', async () => {
    const admin = await login('hcm.admin'); const db = getDb();
    const seed = db.releases.find((r) => r.unitId === 'u-hcm'); if (!seed) throw Error('fixture');
    for (let i = 0; i < 45; i++) db.releases.push({ ...seed, id: `history-${i}`, publishedAt: new Date(Date.UTC(2025, 0, i + 1)).toISOString() });
    const first = await request('GET', `${unit}?historyPage=1`, admin);
    const last = await request('GET', `${unit}?historyPage=3`, admin);
    expect(first.status).toBe(200); expect(last.status).toBe(200);
    expect((first.data.history as unknown[]).length).toBe(20);
    expect((last.data.history as unknown[]).length).toBe((first.data.historyTotal as number) - 40);
    expect((last.data.history as {id:string}[]).some((r) => r.id === 'history-0')).toBe(true);
  });

});
