import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { getDb,resetDb } from '@/mocks/db';
import { scanPlayback,simulatePowerLoss } from '@/mocks/simulator/playbackMonitor';
import { upsertPlays } from './logic/plays';
describe('VH-03 · hàng đợi Player mô phỏng',()=>{
 beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-15T02:00:00Z'));resetDb();});afterEach(()=>vi.useRealTimers());
 it('offline giữ lượt, nối mạng xác nhận và gửi lại không nhân đôi; mất điện ghi UNKNOWN',()=>{
  const db=getDb();const device=db.devices.find((d)=>d.id==='dev-q7-1')!;const state=db.sim.get(device.id)!;state.networkUp=false;
  for(const media of db.media.filter((m)=>m.unitId===device.unitId))media.durationSec=1;
  const now=Date.now();for(let i=0;i<=10;i++)scanPlayback(now+i*1000);
  expect(db.queuedPlays.filter((p)=>p.deviceId===device.id&&p.result==='COMPLETED')).toHaveLength(10);expect(db.plays.filter((p)=>p.deviceId===device.id)).toHaveLength(0);
  simulatePowerLoss(device.id,now+10500);expect(db.queuedPlays.filter((p)=>p.deviceId===device.id&&p.result==='UNKNOWN')).toHaveLength(1);
  const copy=db.queuedPlays.filter((p)=>p.deviceId===device.id);state.networkUp=true;scanPlayback(now+11000);
  expect(db.queuedPlays.filter((p)=>p.deviceId===device.id)).toHaveLength(0);expect(db.plays.filter((p)=>p.deviceId===device.id)).toHaveLength(11);
  expect(upsertPlays(db.plays,copy).filter((p)=>p.deviceId===device.id)).toHaveLength(11);
 });
 it('mười lượt hoàn tất, lượt mười một bị mẫu cục bộ ngắt, gửi lại không trùng',()=>{
  const db=getDb();const device=db.devices.find((d)=>d.id==='dev-q7-1')!;const state=db.sim.get(device.id)!;state.networkUp=false;
  for(const media of db.media.filter((m)=>m.unitId===device.unitId))media.durationSec=1;
  const now=Date.now();for(let i=0;i<=10;i++)scanPlayback(now+i*1000);
  state.testPatternUntil=now+20000;scanPlayback(now+10500);
  const batch=db.queuedPlays.filter((p)=>p.deviceId===device.id);expect(batch.filter((p)=>p.result==='COMPLETED')).toHaveLength(10);expect(batch.filter((p)=>p.result==='INTERRUPTED')).toHaveLength(1);
  state.networkUp=true;scanPlayback(now+11000);const rows=upsertPlays(db.plays,batch).filter((p)=>p.deviceId===device.id);expect(rows).toHaveLength(11);
 });

 it('đồng bộ hàng đợi cả khi bản phát đang hoạt động không còn trong mock',()=>{
  const db=getDb();const device=db.devices.find((d)=>d.id==='dev-q7-1')!;const state=db.sim.get(device.id)!;
  state.networkUp=false;for(const media of db.media.filter((m)=>m.unitId===device.unitId))media.durationSec=1;
  const now=Date.now();scanPlayback(now);scanPlayback(now+1000);expect(db.queuedPlays.some((p)=>p.deviceId===device.id)).toBe(true);
  device.releaseActiveVersion=null;state.networkUp=true;scanPlayback(now+2000);
  expect(db.queuedPlays.some((p)=>p.deviceId===device.id)).toBe(false);expect(db.plays.some((p)=>p.deviceId===device.id)).toBe(true);
 });

});
