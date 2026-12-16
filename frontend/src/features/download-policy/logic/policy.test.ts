import { describe, expect, it } from 'vitest';
import { computeShare,estimateDownloadRisk,isDownloadWindow } from './policy';
import type { DownloadPolicy } from '../types';
const policy:DownloadPolicy={unitId:'u',startMin:1320,endMin:120,days:[1],bytesPerSecond:1000,scope:'SITE'};
describe('VH-07 / NT-13 · chính sách tải',()=>{
 it('chia trần chung cho các Box đang tải',()=>{expect(computeShare(1200,3,'SITE')).toBe(400);expect(computeShare(1200,3,'PER_DEVICE')).toBe(1200);expect(()=>computeShare(0,1,'SITE')).toThrow();});
 it('khung thứ Hai qua đêm đúng biên [22:00,02:00)',()=>{expect(isDownloadWindow(policy,Date.parse('2026-12-15T16:00:00Z'),'Asia/Ho_Chi_Minh')).toBe(false);expect(isDownloadWindow(policy,Date.parse('2026-12-14T15:00:00Z'),'Asia/Ho_Chi_Minh')).toBe(true);expect(isDownloadWindow(policy,Date.parse('2026-12-14T19:00:00Z'),'Asia/Ho_Chi_Minh')).toBe(false);});
 it('ngoài khung và giờ phát trước khung tiếp theo thì cảnh báo',()=>{const now=Date.parse('2026-12-14T07:00:00Z');const r=estimateDownloadRisk({policy,tz:'Asia/Ho_Chi_Minh',now,neededAt:Date.parse('2026-12-14T10:00:00Z'),remainingBytes:60000,activeDevices:2});expect(r.atRisk).toBe(true);expect(r.nextWindowAt).toBe(Date.parse('2026-12-14T15:00:00Z'));});
});
