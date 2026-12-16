import { savePlayQueue } from './playQueueStorage';
import { getDb,nextId } from '../db';
import { snapshotToEngine } from '@/shared/lib/schedule-adapt';
import { resolveContent } from '@/shared/schedule-engine';
import { upsertPlays } from '@/features/reports/logic/plays';
import type { Device } from '@/shared/types/domain';
import type { SimDeviceState } from '../db/types';
import type { PlayRecord } from '@/features/reports/types';
/** VH-03: chỉ đưa sự kiện thực phát vào hàng đợi cục bộ; mẫu kiểm tra không tạo lượt. */
function finish(device:Device,state:SimDeviceState,now:number,result:PlayRecord['result']):void{
 const db=getDb();const current=state.playback;if(!current)return;
 const row:PlayRecord={playId:current.playId,deviceId:device.id,unitId:device.unitId,mediaId:current.mediaId,campaign:current.campaign,scheduleVersion:current.version,startedAt:new Date(current.startedAt).toISOString(),durationSec:Math.max(0,Math.min(current.durationSec,(now-current.startedAt)/1000)),result,receivedAt:new Date(now).toISOString(),source:'ANDROID_PLAYER'};
 db.queuedPlays=upsertPlays(db.queuedPlays,[row]);savePlayQueue(db.queuedPlays);delete state.playback;
}
function syncQueue(deviceId:string,now:number):void {
 const db=getDb();const batch=db.queuedPlays.filter((p)=>p.deviceId===deviceId);if(!batch.length)return;
 const receivedAt=new Date(now).toISOString();db.plays=upsertPlays(db.plays,batch.map((p)=>({...p,receivedAt})));
 const ack=new Set(batch.map((p)=>p.playId));db.queuedPlays=db.queuedPlays.filter((p)=>p.deviceId!==deviceId||!ack.has(p.playId));savePlayQueue(db.queuedPlays);
}
/** Các lượt giả lập được lưu cục bộ khi offline và chỉ xóa sau khi mock backend xác nhận. */
export function scanPlayback(now:number=Date.now()):void{
 const db=getDb();
 for(const device of db.devices){
  const unit=db.units.find((u)=>u.id===device.unitId);const state=db.sim.get(device.id);if(!unit||!state||device.isRevoked||!unit.features.reports)continue;
  if(state.networkUp)syncQueue(device.id,now);
  const release=db.releases.find((r)=>r.deliveries.some((d)=>d.deviceId===device.id&&d.version===device.releaseActiveVersion));
  if(!release)continue;
  const context=snapshotToEngine(release.snapshot);const announcements=db.announcements.filter((a)=>a.unitId===device.unitId&&a.deliveries.some((d)=>d.deviceId===device.id&&d.state==='PLAYING')).map((a)=>({id:a.id,unitId:a.unitId,title:a.title,deviceIds:[device.id],startAt:a.createdAt,endAt:a.endAt,active:true}));
  const pattern=(state.testPatternUntil??0)>now;const decision=resolveContent({...context,unitId:device.unitId,device:{id:device.id,unitId:device.unitId,name:device.name},announcements,testPatterns:pattern?[{id:'pattern',unitId:device.unitId,active:true}]:[]},now);
  const announcement=decision.reason.source==='ANNOUNCEMENT'?db.announcements.find((a)=>a.id===decision.reason.refId):undefined;
  const mediaIds=announcement?[announcement.mediaId]:decision.mediaIds;const current=state.playback;
  if(current&&(!mediaIds.includes(current.mediaId)||current.scheduleId!==(decision.scheduleId??null)||pattern))finish(device,state,now,'INTERRUPTED');
  if(state.playback&&now-state.playback.startedAt>=state.playback.durationSec*1000){finish(device,state,state.playback.startedAt+state.playback.durationSec*1000,'COMPLETED');state.playbackIndex=(state.playbackIndex??0)+1;}
  if(!state.playback&&mediaIds.length&&!pattern){const mediaId=mediaIds[(state.playbackIndex??0)%mediaIds.length];const media=db.media.find((m)=>m.id===mediaId);if(mediaId&&media)state.playback={mediaId,startedAt:now,durationSec:Math.max(1,media.durationSec||10),playId:nextId('play'),version:device.releaseActiveVersion,scheduleId:decision.scheduleId??null,campaign:context.schedules.find((s)=>s.id===decision.scheduleId)?.campaign??null};}
  if(state.networkUp)syncQueue(device.id,now);
 }
}
/** Khi mất điện trước khi xác nhận kết quả: lưu thời lượng đã biết là UNKNOWN. */
export function simulatePowerLoss(deviceId:string,now:number=Date.now()):void{const db=getDb();const device=db.devices.find((d)=>d.id===deviceId);const state=db.sim.get(deviceId);if(!device||!state)return;finish(device,state,now,'UNKNOWN');state.testPatternUntil=0;}
