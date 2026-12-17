/** @vitest-environment node */
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
const server=setupServer(...handlers);beforeAll(()=>server.listen({onUnhandledRequest:'error'}));afterAll(()=>server.close());beforeEach(()=>resetDb());
async function call(method:string,path:string,token?:string,body?:unknown){const r=await fetch(`http://mock.local/api/v1${path}`,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json() as Record<string,unknown>};}
async function login(username:string){return (await call('POST','/auth/login',undefined,{username,password:DEMO_PASSWORD})).body.accessToken as string;}
describe('VH-01 · phạm vi cấu hình người nhận',()=>{
 it('chỉ chấp nhận người nhận có quyền với đơn vị, từ chối ngoài phạm vi và Operator',async()=>{
  const admin=await login('hcm.admin');const op=await login('op.hcm');const payload={recipients:['hcm.admin@toantrung.example'],disconnectedMinutes:5,missingMinutes:5};
  expect((await call('PUT','/incidents/config/u-hcm',admin,payload)).status).toBe(200);
  expect((await call('PUT','/incidents/config/u-hcm',admin,{...payload,recipients:['hanoi.admin@toantrung.example']})).status).toBe(422);
  expect((await call('PUT','/incidents/config/u-hn',admin,payload)).status).toBe(404);
  expect((await call('GET','/incidents/outbox',op)).status).toBe(403);
 });
});
