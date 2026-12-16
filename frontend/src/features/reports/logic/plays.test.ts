import { describe,expect,it } from 'vitest';
import { toCsv,upsertPlays } from './plays';
import type { PlayRecord } from '../types';
const base:PlayRecord={playId:'p1',deviceId:'box',unitId:'u',mediaId:'m',campaign:null,scheduleVersion:1,startedAt:'2026-12-15T00:00:00Z',durationSec:10,result:'COMPLETED',receivedAt:'2026-12-15T00:01:00Z',source:'ANDROID_PLAYER'};
describe('VH-03 / NT-09 · lượt phát',()=>{
 it('gửi cùng lô hai lần không thêm dòng, kết quả khác Box vẫn độc lập',()=>{const batch=Array.from({length:10},(_,i)=>({...base,playId:`p${i}`}));batch.push({...base,playId:'interrupt',result:'INTERRUPTED'});let rows=upsertPlays([],batch);rows=upsertPlays(rows,batch);expect(rows).toHaveLength(11);expect(rows.filter((x)=>x.result==='COMPLETED')).toHaveLength(10);expect(rows.filter((x)=>x.result==='INTERRUPTED')).toHaveLength(1);expect(upsertPlays(rows,[{...base,deviceId:'another',playId:'p1'}])).toHaveLength(12);});
 it('không ghi đè kết quả đã xác định bằng bản chưa xác định',()=>{const rows=upsertPlays([base],[{...base,result:'UNKNOWN',receivedAt:'2026-12-15T00:02:00Z'}]);expect(rows[0]?.result).toBe('COMPLETED');});
 it('CSV vô hiệu hóa công thức bảng tính từ dữ liệu văn bản',()=>{expect(toCsv([['=1+1','  @cmd','-42',42]])).toBe("\uFEFF'=1+1,'  @cmd,'-42,42");});
 it('CSV có BOM và escape dấu nháy, phẩy, xuống dòng',()=>{expect(toCsv([['Tên','a,b','"x"','x\ny']])).toBe('\uFEFFTên,"a,b","""x""","x\ny"');});
});
