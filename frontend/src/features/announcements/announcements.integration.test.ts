/** @vitest-environment node */
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb,resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
import { scanAnnouncements } from '@/mocks/simulator/announcementMonitor';
const server=setupServer(...handlers);beforeAll(()=>server.listen({onUnhandledRequest:'error'}));afterAll(()=>server.close());beforeEach(()=>resetDb());
async function call(method:string,path:string,token?:string,body?:unknown){const r=await fetch(`http://mock.local/api/v1${path}`,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json() as Record<string,unknown>};}
async function login(username:string){return (await call('POST','/auth/login',undefined,{username,password:DEMO_PASSWORD})).body.accessToken as string;}
describe('VH-05 / NT-11 · thông báo từng Box',()=>{
 it('Box A phát rồi offline tự kết thúc; Box B offline nhận trễ không phát',async()=>{
  const admin=await login('hcm.admin');const db=getDb();db.sim.get('dev-hcm-2')!.networkUp=false;
  const now=Date.now();const response=await call('POST','/announcements',admin,{unitId:'u-hcm',title:'Thông báo',mediaId:'med-1',endAt:new Date(now+600000).toISOString(),deviceIds:['dev-hcm-1','dev-hcm-2']});expect(response.status).toBe(201);
  scanAnnouncements(now+1000);scanAnnouncements(now+6000);const cmd=db.announcements[0]!;expect(cmd.deliveries.find((x)=>x.deviceId==='dev-hcm-1')?.state).toBe('PLAYING');expect(cmd.deliveries.find((x)=>x.deviceId==='dev-hcm-2')?.state).toBe('WAITING');
  db.sim.get('dev-hcm-1')!.networkUp=false;scanAnnouncements(now+600001);db.sim.get('dev-hcm-2')!.networkUp=true;scanAnnouncements(now+601000);
  expect(cmd.deliveries.find((x)=>x.deviceId==='dev-hcm-1')?.state).toBe('ENDED');expect(cmd.deliveries.find((x)=>x.deviceId==='dev-hcm-2')?.state).toBe('EXPIRED');
 });
 it('từ chối khi cờ đơn vị tắt hoặc thiết bị không được giao',async()=>{
  const op=await login('op.hcm');const now=Date.now();const base={unitId:'u-hcm',title:'Tin',mediaId:'med-1',endAt:new Date(now+600000).toISOString(),deviceIds:['dev-q1-1']};expect((await call('POST','/announcements',op,base)).status).toBe(403);
  getDb().units.find((u)=>u.id==='u-hcm')!.features.announcements=false;expect((await call('POST','/announcements',op,{...base,deviceIds:['dev-hcm-1']})).status).toBe(403);
 });
});
