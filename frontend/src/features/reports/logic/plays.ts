import type { PlayRecord } from '../types';
/** VH-03 / NT-09: khóa (deviceId, playId); gửi lại cùng lô không tạo thêm bản ghi. */
export function upsertPlays(existing:readonly PlayRecord[],incoming:readonly PlayRecord[]):PlayRecord[] {
 const byDevice=new Map<string,Map<string,PlayRecord>>();
 for(const item of [...existing,...incoming]){
  let plays=byDevice.get(item.deviceId);if(!plays){plays=new Map();byDevice.set(item.deviceId,plays);}
  const previous=plays.get(item.playId);
  if(!previous || (Date.parse(item.receivedAt)>=Date.parse(previous.receivedAt) && (previous.result==='UNKNOWN'||item.result!=='UNKNOWN'))) plays.set(item.playId,{...item});
 }
 return [...byDevice.values()].flatMap((items)=>[...items.values()]);
}
/** UTF-8 BOM + RFC 4180: dấu phẩy, dấu nháy và xuống dòng được bao nháy. */
export function toCsv(rows:readonly (readonly (string|number|null)[])[]):string {
 return '\uFEFF'+rows.map((row)=>row.map((value)=>{let s=String(value??'');if(typeof value==='string' && /^\s*[=+@-]/.test(s))s=`'${s}`;return /[",\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}).join(',')).join('\r\n');
}
