import { getDb } from '../db';
import { advanceAnnouncement } from '@/features/announcements/logic/delivery';
/** VH-05: Box tự kết thúc lệnh đã nhận kể cả khi offline; nhận lệnh mới chỉ khi có mạng. */
export function scanAnnouncements(now:number=Date.now()):void{
 const db=getDb();
 for(const command of db.announcements){
  for(const delivery of command.deliveries){
   const state=db.sim.get(delivery.deviceId);const networkUp=state?.networkUp??false;
   if(!networkUp && delivery.fileReadyAt && Date.parse(delivery.fileReadyAt)>now) delivery.fileReadyAt=null;
   if(!delivery.fileReadyAt && networkUp)delivery.fileReadyAt=new Date(now+4000).toISOString();
   const fileReady=!!delivery.fileReadyAt&&Date.parse(delivery.fileReadyAt)<=now;
   const updated=advanceAnnouncement(delivery,command,{now,networkUp,fileReady:fileReady||delivery.state==='PLAYING',testPatternActive:(state?.testPatternUntil??0)>now});
   Object.assign(delivery,updated);
  }
 }
 // Bản mới hơn chỉ thay bản cũ khi đã sẵn sàng phát trên cùng Box.
 const winners = new Set<string>();
 for (const command of db.announcements) for (const delivery of command.deliveries) {
   if (delivery.state !== 'PLAYING') continue;
   if (winners.has(delivery.deviceId)) delivery.state = 'ENDED';
   else winners.add(delivery.deviceId);
 }
}
