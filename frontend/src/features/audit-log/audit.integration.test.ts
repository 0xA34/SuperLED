/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
beforeEach(() => resetDb());
async function login(username: string) {
  const res = await fetch('http://mock.local/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: DEMO_PASSWORD }) });
  const json = await res.json() as { accessToken: string }; return json.accessToken;
}
async function audit(token: string) {
  const res = await fetch('http://mock.local/api/v1/audit', { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json() as { entries?: { unitId: string }[] } };
}
describe('BE-10 · phạm vi nhật ký', () => {
  it('Operator bị từ chối; admin chỉ đọc phạm vi được cấp', async () => {
    const op = await login('op.hcm'); const hn = await login('hanoi.admin');
    expect((await audit(op)).status).toBe(403);
    const result = await audit(hn); expect(result.status).toBe(200);
    expect(result.body.entries?.length).toBeGreaterThan(0);
    expect(result.body.entries?.every((e) => e.unitId === 'u-hn-hk' || e.unitId === 'u-hn')).toBe(true);
  });
});
