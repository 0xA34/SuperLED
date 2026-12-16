import { http } from 'msw';
import { z } from 'zod';
import { getDb,withAuth } from '../db';
import { errorResponse,jsonResponse } from '../lib/delay';
import { canAccessDevice,ctxReadableUnits,requirePermission } from './helpers';
import { playRecordSchema } from '@/features/reports/types';
import { upsertPlays } from '@/features/reports/logic/plays';
const inputSchema=z.object({plays:z.array(playRecordSchema.omit({receivedAt:true,source:true})).max(500)});
/** VH-03: nhận lô mock idempotent; không phải endpoint token Player thật. */
export const reportHandlers=[
 http.get('*/api/v1/reports/plays',async({request})=>withAuth(request,(ctx)=>{
  const denied=requirePermission(ctx,'reports.view');if(denied)return denied;const db=getDb();const units=ctxReadableUnits(ctx);
  const enabled=db.units.filter((u)=>units.has(u.id)&&u.features.reports);if(!enabled.length)return errorResponse(403,'FEATURE_DISABLED','Chưa bật báo cáo trong phạm vi.');
  const params=new URL(request.url).searchParams;const scope=params.getAll('scope');
  const query=(name:string)=> (params.get(name)??'').trim().toLowerCase();
  const from=params.get('from');const to=params.get('to');
  const matching=db.plays.filter((p)=>enabled.some((u)=>u.id===p.unitId)&&canAccessDevice(ctx,p.deviceId,p.unitId)&&(!scope.length||scope.includes(p.unitId))&&(!query('unit')||p.unitId===params.get('unit'))&&(!query('device')||p.deviceId.toLowerCase().includes(query('device')))&&(!query('media')||p.mediaId.toLowerCase().includes(query('media')))&&(!query('campaign')||(p.campaign??'').toLowerCase().includes(query('campaign')))&&(!from||Date.parse(p.startedAt)>=Date.parse(from))&&(!to||Date.parse(p.startedAt)<=Date.parse(to)));
  const counts={COMPLETED:0,INTERRUPTED:0,ERROR:0,UNKNOWN:0};const sync=new Map<string,string>();
  for(const p of matching){counts[p.result]++;const prev=sync.get(p.deviceId);if(!prev||p.receivedAt>prev)sync.set(p.deviceId,p.receivedAt);}
  const order = params.get('sort'); if (order === 'asc' || order === 'desc') matching.sort((a,b) => (order === 'asc' ? 1 : -1) * a.startedAt.localeCompare(b.startedAt));
  const requested=Number(params.get('page')??'1');const page=Number.isSafeInteger(requested)&&requested>0?requested:1;const pageSize=50;
  const plays=params.has('page')?matching.slice((page-1)*pageSize,page*pageSize):matching;
  return jsonResponse({plays,total:matching.length,page,pageSize,counts,sync:[...sync].map(([deviceId,receivedAt])=>({deviceId,receivedAt}))});
 })),
 http.post('*/api/v1/reports/plays/sync',async({request})=>withAuth(request,async(ctx)=>{
  const denied=requirePermission(ctx,'reports.view');if(denied)return denied;const db=getDb();const data=inputSchema.safeParse(await request.json().catch(()=>({})));if(!data.success)return errorResponse(422,'INVALID_PLAYS','Lô lượt phát không hợp lệ.');
  for(const play of data.data.plays){const device=db.devices.find((d)=>d.id===play.deviceId&&d.unitId===play.unitId);const unit=db.units.find((u)=>u.id===play.unitId);if(!device||!unit||!canAccessDevice(ctx,device.id,unit.id))return errorResponse(403,'FORBIDDEN','Thiết bị nằm ngoài phạm vi.');if(!unit.features.reports)return errorResponse(403,'FEATURE_DISABLED','Chưa bật báo cáo cho đơn vị.');}
  const now=new Date().toISOString();db.plays=upsertPlays(db.plays,data.data.plays.map((p)=>({...p,receivedAt:now,source:'ANDROID_PLAYER' as const})));return jsonResponse({acknowledged:data.data.plays.map((p)=>({deviceId:p.deviceId,playId:p.playId}))});
 })),
];
