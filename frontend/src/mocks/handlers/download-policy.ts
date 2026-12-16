import { http } from 'msw';
import { addAudit,getDb,withAuth } from '../db';
import { errorResponse,jsonResponse } from '../lib/delay';
import { ctxReadableUnits,requirePermission,requireWritableUnit } from './helpers';
import { downloadPolicySchema } from '@/features/download-policy/types';
/** VH-07: API mock kiểm tra quyền, phạm vi và cờ tính năng, kể cả gọi trực tiếp. */
export const downloadPolicyHandlers=[
 http.get('*/api/v1/download-policy/:unitId',async({request,params})=>withAuth(request,(ctx)=>{
  const denied=requirePermission(ctx,'downloadpolicy.view');if(denied)return denied;
  const id=String(params.unitId);if(!ctxReadableUnits(ctx).has(id))return errorResponse(404,'NOT_FOUND','Không tìm thấy đơn vị.');
  const db=getDb();const unit=db.units.find((u)=>u.id===id);if(!unit)return errorResponse(404,'NOT_FOUND','Không tìm thấy đơn vị.');
  if(!unit.features.downloadPolicy)return errorResponse(403,'FEATURE_DISABLED','Đơn vị chưa bật chính sách tải.');
  return jsonResponse({policy:db.downloadPolicies.find((p)=>p.unitId===id)});
 })),
 http.put('*/api/v1/download-policy/:unitId',async({request,params})=>withAuth(request,async(ctx)=>{
  const denied=requirePermission(ctx,'downloadpolicy.manage');if(denied)return denied;
  const id=String(params.unitId);if(!ctxReadableUnits(ctx).has(id))return errorResponse(404,'NOT_FOUND','Không tìm thấy đơn vị.');
  const scope=requireWritableUnit(ctx,id);if(scope)return scope;const db=getDb();const unit=db.units.find((u)=>u.id===id);if(!unit)return errorResponse(404,'NOT_FOUND','Không tìm thấy đơn vị.');
  if(!unit.features.downloadPolicy)return errorResponse(403,'FEATURE_DISABLED','Đơn vị chưa bật chính sách tải.');
  const parsed=downloadPolicySchema.safeParse({...await request.json().catch(()=>({})) as object,unitId:id});if(!parsed.success)return errorResponse(422,'INVALID_POLICY','Chính sách tải không hợp lệ.');
  const idx=db.downloadPolicies.findIndex((p)=>p.unitId===id);if(idx<0)db.downloadPolicies.push(parsed.data);else db.downloadPolicies[idx]=parsed.data;
  addAudit({at:new Date().toISOString(),actorType:'USER',actorId:ctx.user.id,actorName:ctx.user.username,unitId:id,action:'DOWNLOAD_POLICY_UPDATED',targetType:'UNIT',targetId:id,targetName:unit.name,result:'SUCCESS'});
  return jsonResponse({policy:parsed.data});
 })),
];
