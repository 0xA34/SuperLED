/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' })); afterAll(() => server.close()); beforeEach(() => resetDb());
async function call(method: string, path: string, token?: string, body?: unknown) {
 const res = await fetch(`http://mock.local/api/v1${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
 return { status: res.status, body: await res.json() as Record<string, unknown> };
}
async function login(username: string) { const x = await call('POST', '/auth/login', undefined, { username, password: DEMO_PASSWORD }); return x.body as { accessToken: string; refreshToken: string; user: { id: string } }; }
describe('BE-04/05 · quản trị đơn vị và tài khoản', () => {
 it('khóa tài khoản vô hiệu access và refresh ngay lập tức', async () => {
  const admin = await login('superadmin'); const operator = await login('op.hcm');
  expect((await call('PATCH', `/users/${operator.user.id}`, admin.accessToken, { isActive: false })).status).toBe(200);
  expect((await call('GET', '/auth/me', operator.accessToken)).status).toBe(401);
  expect((await call('POST', '/auth/refresh', undefined, { refreshToken: operator.refreshToken })).status).toBe(401);
 });
 it('chặn chu trình và liệt kê Box, lịch đang chặn xóa', async () => {
  const admin = await login('superadmin');
  expect((await call('PATCH', '/units/u-hcm', admin.accessToken, { parentId: 'u-hcm-q1' })).status).toBe(409);
  const result = await call('DELETE', '/units/u-hcm', admin.accessToken); expect(result.status).toBe(409);
  const details = result.body as { devices: unknown[]; schedules: unknown[] };
  expect(details.devices.length).toBeGreaterThan(0); expect(details.schedules.length).toBeGreaterThan(0);
 });
 it('Unit Admin không cấp Super Admin hoặc mở rộng phạm vi; Operator không truy cập', async () => {
  const admin = await login('hcm.admin'); const op = await login('op.hcm');
  expect((await call('GET', '/users', op.accessToken)).status).toBe(403);
  expect((await call('PATCH', `/users/${op.user.id}`, admin.accessToken, { role: 'SUPER_ADMIN' })).status).toBe(403);
  expect((await call('PATCH', `/users/${op.user.id}`, admin.accessToken, { scopeGrants: [{ unitId: 'u-hn', includeDescendants: true }] })).status).toBe(403);
 });
});
