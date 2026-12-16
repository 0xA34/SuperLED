/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
import { simulatorResponseSchema } from './types';
import { resolveContent } from '@/shared/schedule-engine';
const server=setupServer(...handlers); beforeAll(()=>server.listen({onUnhandledRequest:'error'})); afterAll(()=>server.close()); beforeEach(()=>resetDb());
async function login(username:string){const r=await fetch('http://mock.local/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password:DEMO_PASSWORD})});return (await r.json() as {accessToken:string}).accessToken;}
describe('VH-02 · ảnh chụp Box và mẫu thử',()=>{
 it('đọc bản đã kích hoạt và dùng engine ưu tiên mẫu thử',async()=>{
  const token=await login('hcm.admin');const res=await fetch('http://mock.local/api/v1/simulator/dev-hcm-1',{headers:{Authorization:`Bearer ${token}`}});expect(res.status).toBe(200);
  const {context}=simulatorResponseSchema.parse(await res.json()); expect(context).not.toBeNull();
  const base={...context!,unitId:'u-hcm',device:{id:'dev-hcm-1',unitId:'u-hcm',name:'Box'}};
  const now=Date.parse('2026-12-15T02:05:00Z');
  expect(resolveContent({...base,testPatterns:[{id:'test',unitId:'u-hcm',active:true}]},now).reason.source).toBe('TEST_PATTERN');
  expect(resolveContent(base,now).reason.source).toBe('SCHEDULE');
 });
 it('không đọc Box ngoài phạm vi',async()=>{const token=await login('hanoi.admin');const r=await fetch('http://mock.local/api/v1/simulator/dev-hcm-1',{headers:{Authorization:`Bearer ${token}`}});expect(r.status).toBe(404);});
});
