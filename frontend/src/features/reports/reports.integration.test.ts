/** @vitest-environment node */
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb,resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
const server=setupServer(...handlers);beforeAll(()=>server.listen({onUnhandledRequest:'error'}));afterAll(()=>server.close());beforeEach(()=>resetDb());
async function call(method:string,path:string,token?:string,body?:unknown){const r=await fetch(`http://mock.local/api/v1${path}`,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json() as Record<string,unknown>};}
async function login(username:string){return (await call('POST','/auth/login',undefined,{username,password:DEMO_PASSWORD})).body.accessToken as string;}
describe('VH-03 · API lô lượt phát',()=>{
 it('gửi lại lô giữ duy nhất một bản ghi cho mỗi Box và lượt',async()=>{
  const token=await login('hcm.admin');const play={playId:'a',deviceId:'dev-hcm-1',unitId:'u-hcm',mediaId:'med-1',campaign:null,scheduleVersion:7,startedAt:'2026-12-15T00:00:00Z',durationSec:10,result:'COMPLETED'};
  expect((await call('POST','/reports/plays/sync',token,{plays:[play]})).status).toBe(200);expect((await call('POST','/reports/plays/sync',token,{plays:[play]})).status).toBe(200);expect(getDb().plays).toHaveLength(1);
  getDb().units.find((u)=>u.id==='u-hcm')!.features.reports=false;expect((await call('POST','/reports/plays/sync',token,{plays:[play]})).status).toBe(403);
 });
});
