import { describe,expect,it } from 'vitest';
import { nextDownloadStart,nextRuleStart } from './next-event';
import type { DownloadPolicy } from '../types';
import type { ScheduleRule } from '@/shared/schedule-engine';
const policy:DownloadPolicy={unitId:'u',startMin:1320,endMin:120,days:[1],bytesPerSecond:1000,scope:'PER_DEVICE'};
const rule:ScheduleRule={id:'x',unitId:'u',title:'Sáng',scope:'unit',deviceId:null,priority:'MEDIUM',days:[1],startDate:null,endDate:null,startMin:600,endMin:660,playlistId:'p',enabled:true};
describe('NT-13 · mốc khung và lịch',()=>{it('so sánh khung sau giờ phát theo múi giờ đơn vị',()=>{const now=Date.parse('2026-12-14T00:00:00Z');expect(nextRuleStart([rule],'u','d','Asia/Ho_Chi_Minh',now)).toBe(Date.parse('2026-12-14T03:00:00Z'));expect(nextDownloadStart(policy,'Asia/Ho_Chi_Minh',now)).toBe(Date.parse('2026-12-14T15:00:00Z'));});});
