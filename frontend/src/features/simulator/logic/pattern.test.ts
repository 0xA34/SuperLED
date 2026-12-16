import { describe, expect, it } from 'vitest';
import { patternIsActive } from './pattern';
import { resolveContent, type ResolveContext } from '@/shared/schedule-engine';
const context: ResolveContext={tz:'Asia/Ho_Chi_Minh',unitId:'u',device:{id:'d',unitId:'u',name:'Box'},schedules:[{id:'a',unitId:'u',title:'Trước',scope:'unit',deviceId:null,priority:'MEDIUM',days:[],startDate:null,endDate:null,startMin:480,endMin:540,playlistId:'a',enabled:true},{id:'b',unitId:'u',title:'Sau',scope:'unit',deviceId:null,priority:'MEDIUM',days:[],startDate:null,endDate:null,startMin:540,endMin:600,playlistId:'b',enabled:true}],playlists:['a','b'].map((id)=>({id,unitId:'u',name:id,items:[{mediaId:id,media:{id,name:id,type:'IMAGE',durationSec:10,status:'READY',expiryStartAt:null,expiryEndAt:null}}]}))};
describe('NT-08 · mẫu kiểm tra hết hạn',()=>{
 it('hết hạn ở ranh giới lịch thì tính lại lịch hiện tại, không giữ lịch cũ',()=>{
  const before=Date.parse('2026-12-15T01:59:00Z'); const after=Date.parse('2026-12-15T02:01:00Z'); const deadline=after;
  expect(resolveContent({...context,testPatterns:patternIsActive(deadline,before)?[{id:'p',unitId:'u',active:true}]:[]},before).reason.source).toBe('TEST_PATTERN');
  const result=resolveContent({...context,testPatterns:patternIsActive(deadline,after)?[{id:'p',unitId:'u',active:true}]:[]},after);
  expect(result.reason.source).toBe('SCHEDULE'); expect(result.scheduleId).toBe('b');
  expect(patternIsActive(null,after)).toBe(false);
 });
});
