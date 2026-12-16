/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb, resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
const server = setupServer(...handlers); beforeAll(() => server.listen({ onUnhandledRequest: 'error' })); afterAll(() => server.close()); beforeEach(() => resetDb());
async function call(method: string, path: string, token?: string, data?: unknown) {
 const res = await fetch(`http://mock.local/api/v1${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
 return { status: res.status, body: await res.json() as Record<string, unknown> };
}
async function login(username: string) { const r = await call('POST','/auth/login', undefined,{username,password:DEMO_PASSWORD}); return r.body.accessToken as string; }
const group = { unitId: 'u-hcm', name: 'Thử', frameWidth: 1920, frameHeight: 1080, x: 0, y: 200, width: 1920, height: 300, orientation: 'LANDSCAPE', fit: 'CONTAIN', bitrateKbps: 8000, testDurationSec: 60, deviceIds: [] };
describe('NT-05 · cấu hình màn hình', () => {
 it('chặn vùng ảnh ngoài khung và chặn Operator sửa cấu hình', async () => {
  const admin = await login('hcm.admin'); const op = await login('op.hcm');
  expect((await call('POST','/screen-groups',admin,{ ...group, x: 1 })).status).toBe(422);
  expect((await call('POST','/screen-groups',op,group)).status).toBe(403);
  expect((await call('POST','/screen-groups',admin,group)).status).toBe(201);
 });
 it('không được đọc hoặc sửa cấu hình ngoài phạm vi', async () => {
  const hn = await login('hanoi.admin');
  const list = await call('GET','/screen-groups',hn);
  expect((list.body.groups as {unitId: string}[]).every((g) => g.unitId !== 'u-hcm')).toBe(true);
  expect((await call('PUT','/screen-groups/screen-u-hcm',hn,group)).status).toBe(404);
 });
 it('đổi cấu hình xếp hàng bản xuất liên quan nhưng không sửa ảnh chụp bản đã phát hành', async () => {
  const admin=await login('hcm.admin'); const db=getDb();
  const snapshot=JSON.stringify(db.releases.find((r)=>r.id==='rel-7')?.snapshot);
  const existing=db.screenGroups.find((g)=>g.id==='screen-u-hcm')!;
  const response=await call('PUT',`/screen-groups/${existing.id}`,admin,{...existing,width:1280,height:720});
  expect(response.status).toBe(200);
  expect(db.outputJobs.length).toBeGreaterThan(0);
  expect(db.media.flatMap((m)=>m.outputs).some((o)=>o.status==='PENDING')).toBe(true);
  expect(JSON.stringify(db.releases.find((r)=>r.id==='rel-7')?.snapshot)).toBe(snapshot);
 });

});
