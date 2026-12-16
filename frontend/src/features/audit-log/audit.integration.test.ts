/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb, resetDb } from '@/mocks/db';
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
  it('lọc trong phạm vi rồi phân trang tại server, không rò đơn vị khác', async () => {
    const token = await login('hanoi.admin'); const db = getDb(); const seed = db.auditLog.find((entry) => entry.unitId === 'u-hn')!;
    for(let i=0;i<61;i++) db.auditLog.push({...seed,id:`page-${i}`,at:new Date(Date.UTC(2026,0,1,0,0,i)).toISOString(),action:'PAGE_TEST'});
    const first = await fetch('http://mock.local/api/v1/audit?page=1&action=PAGE_TEST&scope=u-hn', {headers:{Authorization:`Bearer ${token}`}});
    const second = await fetch('http://mock.local/api/v1/audit?page=2&action=PAGE_TEST&scope=u-hn', {headers:{Authorization:`Bearer ${token}`}});
    const a = await first.json() as {entries:{id:string;unitId:string}[];total:number}; const b = await second.json() as typeof a;
    expect(a.total).toBe(61); expect(a.entries).toHaveLength(25); expect(b.entries).toHaveLength(25);
    expect(a.entries.every((e)=>e.unitId==='u-hn')).toBe(true);expect(a.entries.some((e)=>b.entries.some((x)=>x.id===e.id))).toBe(false);
    const ordered = await fetch('http://mock.local/api/v1/audit?page=1&action=PAGE_TEST&scope=u-hn&sort=desc', {headers:{Authorization:`Bearer ${token}`}});
    expect(((await ordered.json()) as {entries:{id:string}[]}).entries[0]?.id).toBe('page-60');
    const denied = await fetch('http://mock.local/api/v1/audit?page=1&scope=u-hcm', {headers:{Authorization:`Bearer ${token}`}});
    expect(((await denied.json()) as {entries:unknown[]}).entries).toEqual([]);
  });

});
