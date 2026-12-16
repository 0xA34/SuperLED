import { describe,expect,it } from 'vitest';
import { advanceAnnouncement } from './delivery';
import type { AnnouncementDelivery } from '../types';
const empty:AnnouncementDelivery={deviceId:'box',state:'WAITING',receivedAt:null,cancelPending:false,fileReadyAt:null};
const cmd={endAt:'2026-12-15T00:10:00Z',cancelledAt:null};
const start=Date.parse('2026-12-15T00:00:00Z');
describe('VH-05 / NT-11 · lệnh trên Box',()=>{
 it('đã nhận, đang phát vẫn tự kết thúc khi mất mạng',()=>{const a=advanceAnnouncement(empty,cmd,{now:start,networkUp:true,fileReady:true,testPatternActive:false});expect(a.state).toBe('PLAYING');const b=advanceAnnouncement(a,cmd,{now:start+600000,networkUp:false,fileReady:true,testPatternActive:false});expect(b.state).toBe('ENDED');});
 it('Box offline nhận trễ không phát lệnh hết hạn',()=>{const a=advanceAnnouncement(empty,cmd,{now:start+600001,networkUp:true,fileReady:true,testPatternActive:false});expect(a.state).toBe('EXPIRED');expect(a.receivedAt).toBeNull();});
 it('hủy khi offline chờ xác nhận; mẫu thử ngăn kích hoạt',()=>{const a=advanceAnnouncement(empty,cmd,{now:start,networkUp:true,fileReady:true,testPatternActive:true});expect(a.state).toBe('RECEIVED');const b=advanceAnnouncement(a,{...cmd,cancelledAt:new Date(start+1).toISOString()},{now:start+2,networkUp:false,fileReady:true,testPatternActive:false});expect(b.cancelPending).toBe(true);expect(advanceAnnouncement(b,{...cmd,cancelledAt:new Date(start+1).toISOString()},{now:start+3,networkUp:true,fileReady:true,testPatternActive:false}).state).toBe('ENDED');});
});
