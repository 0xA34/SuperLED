import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { getDb,resetDb } from '@/mocks/db';
import { enqueueDelivery,startSimulator,stopSimulator } from '@/mocks/simulator/deviceSimulator';
describe('NT-13 · giao bản ngoài khung tải',()=>{
 beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-14T14:59:55Z'));resetDb();});
 afterEach(()=>{stopSimulator();vi.useRealTimers();});
 it('chờ trước 22:00, tải trong khung theo trần và không thay bản cũ khi chưa đủ',()=>{
  const db=getDb();const device=db.devices.find((d)=>d.id==='dev-q7-1')!;const policy=db.downloadPolicies.find((p)=>p.unitId===device.unitId)!;policy.startMin=1320;policy.endMin=120;policy.days=[1,2,3,4,5,6,7];policy.bytesPerSecond=1000;
  const release=db.releases.find((r)=>r.id==='rel-6')!;release.snapshot.files[0]!.sizeBytes=100000;device.releaseDeliveredVersion=3;device.releaseReceivedVersion=2;device.releaseActiveVersion=2;device.lastSeen=new Date(Date.now()).toISOString();db.sim.get(device.id)!.nextHeartbeatAt=Date.now()+1000;
  enqueueDelivery(device.id,3,release.id);startSimulator(1000);vi.advanceTimersByTime(4000);const job=db.deliveryJobs.find((j)=>j.deviceId===device.id)!;expect(job.bytesDownloaded).toBe(0);expect(device.releaseActiveVersion).toBe(2);
  const before=device.lastSeen;db.sim.get(device.id)!.nextHeartbeatAt=Date.now()+1000;vi.advanceTimersByTime(5000);expect(job.bytesDownloaded).toBeGreaterThan(0);expect(job.bytesDownloaded).toBeLessThanOrEqual(4000);expect(device.releaseActiveVersion).toBe(2);expect(device.lastSeen).not.toBe(before);
 });
 it('chia công bằng SITE trong cùng tick khi một Box vừa tải xong',()=>{
  const db=getDb();const first=db.devices.find((d)=>d.id==='dev-q7-1')!;const second={...first,id:'dev-site-test',name:'Box test'};db.devices.push(second);
  const state=db.sim.get(first.id)!;db.sim.set(second.id,{...state,networkUp:true});state.networkUp=true;
  const policy=db.downloadPolicies.find((p)=>p.unitId===first.unitId)!;policy.startMin=0;policy.endMin=1439;policy.days=[];policy.bytesPerSecond=1000;policy.scope='SITE';
  const release=db.releases.find((r)=>r.id==='rel-6')!;release.snapshot.files[0]!.sizeBytes=10000;
  first.releaseDeliveredVersion=3;first.releaseReceivedVersion=2;second.releaseDeliveredVersion=3;second.releaseReceivedVersion=2;
  enqueueDelivery(first.id,3,release.id);enqueueDelivery(second.id,3,release.id);
  const a=db.deliveryJobs.find((j)=>j.deviceId===first.id)!;const b=db.deliveryJobs.find((j)=>j.deviceId===second.id)!;a.bytesTotal=100;a.bytesDownloaded=0;b.bytesTotal=10000;b.bytesDownloaded=0;
  startSimulator(1000);vi.advanceTimersByTime(1000);expect(a.phase).toBe('ACTIVATE');expect(b.bytesDownloaded).toBe(500);
 });

});
