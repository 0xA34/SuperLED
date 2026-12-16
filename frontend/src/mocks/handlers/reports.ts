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
  return jsonResponse({plays:db.plays.filter((p)=>enabled.some((u)=>u.id===p.unitId)&&canAccessDevice(ctx,p.deviceId,p.unitId))});
 })),
 http.post('*/api/v1/reports/plays/sync',async({request})=>withAuth(request,async(ctx)=>{
  const denied=requirePermission(ctx,'reports.view');if(denied)return denied;const db=getDb();const data=inputSchema.safeParse(await request.json().catch(()=>({})));if(!data.success)return errorResponse(422,'INVALID_PLAYS','Lô lượt phát không hợp lệ.');
  for(const play of data.data.plays){const device=db.devices.find((d)=>d.id===play.deviceId&&d.unitId===play.unitId);const unit=db.units.find((u)=>u.id===play.unitId);if(!device||!unit||!canAccessDevice(ctx,device.id,unit.id))return errorResponse(403,'FORBIDDEN','Thiết bị nằm ngoài phạm vi.');if(!unit.features.reports)return errorResponse(403,'FEATURE_DISABLED','Chưa bật báo cáo cho đơn vị.');}
  const now=new Date().toISOString();db.plays=upsertPlays(db.plays,data.data.plays.map((p)=>({...p,receivedAt:now,source:'ANDROID_PLAYER' as const})));return jsonResponse({acknowledged:data.data.plays.map((p)=>({deviceId:p.deviceId,playId:p.playId}))});
 })),
];
