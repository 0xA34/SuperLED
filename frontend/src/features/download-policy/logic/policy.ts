import { isSlotActiveAt } from '@/shared/lib/slot-time';
import type { DownloadPolicy } from '../types';
/** VH-07: tốc độ mỗi Box; đơn vị là byte/giây. */
export function computeShare(cap:number, count:number, scope:'PER_DEVICE'|'SITE'):number {
 if (!Number.isFinite(cap)||cap<=0||!Number.isInteger(count)||count<1) throw new RangeError('Hạn mức hoặc số Box không hợp lệ.');
 return scope==='SITE'?cap/count:cap;
}
export function isDownloadWindow(policy:DownloadPolicy, epochMs:number,tz:string):boolean {return isSlotActiveAt(policy,epochMs,tz);}
/** Ước tính theo từng phút; nguy cơ được nêu rõ khi chưa hoàn tất trước giờ cần phát. */
export function estimateDownloadRisk(args:{policy:DownloadPolicy;tz:string;now:number;neededAt:number;remainingBytes:number;activeDevices:number}):{nextWindowAt:number|null;estimatedCompleteAt:number|null;atRisk:boolean} {
 const {policy,tz,now,neededAt,remainingBytes,activeDevices}=args;
 if (![now,neededAt,remainingBytes].every(Number.isFinite)||remainingBytes<0) throw new RangeError('Dữ liệu thời gian hoặc dung lượng không hợp lệ.');
 const rate=computeShare(policy.bytesPerSecond,activeDevices,policy.scope);
 if (remainingBytes===0)return {nextWindowAt:now,estimatedCompleteAt:now,atRisk:now>neededAt};
 let remaining=remainingBytes; let nextWindowAt:number|null=null; let estimatedCompleteAt:number|null=null;
 // Giới hạn 14 ngày; bước tối đa 1 phút, có xét điểm đầu và cuối mỗi bước.
 const limit=now+14*86400000;
 for(let at=now;at<limit;){
  const step=Math.min(60000-(at%60000),limit-at);const next=at+step;
  if(isDownloadWindow(policy,at,tz)){
   nextWindowAt??=at;const capacity=rate*step/1000;
   if(capacity>=remaining){estimatedCompleteAt=at+Math.ceil(remaining/rate*1000);break;}remaining-=capacity;
  }
  at=next;
 }
 return {nextWindowAt,estimatedCompleteAt,atRisk:estimatedCompleteAt===null||estimatedCompleteAt>neededAt};
}
