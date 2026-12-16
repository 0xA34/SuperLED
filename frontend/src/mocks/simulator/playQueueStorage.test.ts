import { afterEach,describe,expect,it,vi } from 'vitest';
import { loadPlayQueue,savePlayQueue } from './playQueueStorage';
import type { PlayRecord } from '@/features/reports/types';
const play: PlayRecord = {playId:'p1',deviceId:'d1',unitId:'u1',mediaId:'m1',campaign:null,scheduleVersion:1,startedAt:'2026-12-15T00:00:00.000Z',durationSec:3,result:'INTERRUPTED',receivedAt:'2026-12-15T00:00:03.000Z',source:'ANDROID_PLAYER'};
afterEach(()=>{localStorage.clear();vi.restoreAllMocks();});
describe('VH-03 · lưu hàng đợi Player mô phỏng',()=>{
 it('khôi phục lượt offline qua lần đọc mới',()=>{expect(savePlayQueue([play])).toBe(true);expect(loadPlayQueue()).toEqual([play]);});
 it('xử lý dữ liệu hỏng và bộ nhớ bị từ chối',()=>{localStorage.setItem('led-demo-player-queued-plays-v1','invalid');expect(loadPlayQueue()).toEqual([]);vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota');});expect(savePlayQueue([play])).toBe(false);});
});
