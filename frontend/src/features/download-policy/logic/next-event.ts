import { computeDayTimeline,epochAtLocal,nextDateKey,type ScheduleRule } from '@/shared/schedule-engine';
import { isoDateInTz } from '@/shared/lib/datetime';
import type { DownloadPolicy } from '../types';
/** VH-07: tìm mốc bắt đầu khung tiếp theo mà không lấy mẫu theo phút. */
export function nextRuleStart(rules:readonly ScheduleRule[],unitId:string,deviceId:string,tz:string,now:number):number|null{
 let date=isoDateInTz(now,tz);
 for(let i=0;i<15;i++){
  const segments=computeDayTimeline({rules,unitId,deviceId,dateKey:date});
  for(const s of segments){const from=epochAtLocal(date,Math.floor(s.fromMin/60),s.fromMin%60,tz);const end=s.toMin===1440?epochAtLocal(nextDateKey(date),0,0,tz):epochAtLocal(date,Math.floor(s.toMin/60),s.toMin%60,tz);if(end>now)return Math.max(now,from);}
  date=nextDateKey(date);
 }
 return null;
}
export function nextDownloadStart(policy:DownloadPolicy,tz:string,now:number):number|null{
 const rule:ScheduleRule={id:'download-window',unitId:policy.unitId,title:'',scope:'unit',deviceId:null,priority:'LOW',days:policy.days,startDate:null,endDate:null,startMin:policy.startMin,endMin:policy.endMin,playlistId:'',enabled:true};
 return nextRuleStart([rule],policy.unitId,'',tz,now);
}
