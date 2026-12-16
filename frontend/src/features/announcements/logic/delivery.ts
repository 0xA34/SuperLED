import type { Announcement,AnnouncementDelivery } from '../types';
/** VH-05 / NT-11: một bước Player độc lập; lệnh chưa nhận và hết hạn không bao giờ được phát. */
export function advanceAnnouncement(delivery:AnnouncementDelivery,command:Pick<Announcement,'endAt'|'cancelledAt'>,input:{now:number;networkUp:boolean;fileReady:boolean;testPatternActive:boolean}):AnnouncementDelivery{
 const next={...delivery};const ended=input.now>=Date.parse(command.endAt);const cancelled=!!command.cancelledAt;
 if((next.state==='ENDED'||next.state==='EXPIRED')&&!next.cancelPending)return next;
 if(ended){next.state=next.receivedAt?'ENDED':'EXPIRED';next.cancelPending=cancelled&&!input.networkUp;return next;}
 if(cancelled){if(!input.networkUp){next.cancelPending=true;return next;}next.cancelPending=false;next.state=next.receivedAt?'ENDED':'EXPIRED';return next;}
 if(!next.receivedAt&&input.networkUp){next.receivedAt=new Date(input.now).toISOString();next.state='RECEIVED';}
 if(next.receivedAt&&input.testPatternActive&&next.state==='PLAYING')next.state='RECEIVED';
 if(next.receivedAt&&input.fileReady&&!input.testPatternActive)next.state='PLAYING';
 return next;
}
