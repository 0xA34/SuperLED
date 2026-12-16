import { http } from 'msw';
import { z } from 'zod';
import { addAudit,getDb,nextId,withAuth } from '../db';
import { errorResponse,jsonResponse } from '../lib/delay';
import { canAccessDevice,ctxReadableUnits,requirePermission } from './helpers';
import type { Announcement } from '@/features/announcements/types';
const input=z.object({unitId:z.string(),title:z.string().trim().min(1).max(120),mediaId:z.string(),endAt:z.string().datetime(),deviceIds:z.array(z.string()).min(1)});
/** VH-05: lệnh mock lưu trạng thái độc lập từng Box và kiểm tra cờ tại server. */
export const announcementHandlers=[
 http.get('*/api/v1/announcements',async({request})=>withAuth(request,(ctx)=>{
  const denied=requirePermission(ctx,'announcements.view');if(denied)return denied;const db=getDb();const readable=ctxReadableUnits(ctx);const enabled=db.units.filter((u)=>readable.has(u.id)&&u.features.announcements);if(!enabled.length)return errorResponse(403,'FEATURE_DISABLED','Chưa bật thông báo trong phạm vi.');
  return jsonResponse({announcements:db.announcements.filter((a)=>enabled.some((u)=>u.id===a.unitId)).map((a)=>({...a,deliveries:a.deliveries.filter((d)=>canAccessDevice(ctx,d.deviceId,a.unitId))})).filter((a)=>a.deliveries.length>0)});
 })),
 http.post('*/api/v1/announcements',async({request})=>withAuth(request,async(ctx)=>{
  const denied=requirePermission(ctx,'announcements.manage');if(denied)return denied;const parsed=input.safeParse(await request.json().catch(()=>({})));if(!parsed.success)return errorResponse(422,'INVALID_ANNOUNCEMENT','Thông báo không hợp lệ.');
  const data=parsed.data;const db=getDb();const unit=db.units.find((u)=>u.id===data.unitId);if(!unit||!ctxReadableUnits(ctx).has(data.unitId))return errorResponse(404,'NOT_FOUND','Không tìm thấy đơn vị.');if(!unit.features.announcements)return errorResponse(403,'FEATURE_DISABLED','Chưa bật thông báo tức thời.');
  const media=db.media.find((m)=>m.id===data.mediaId&&m.unitId===data.unitId);const now=Date.now();if(!media||media.status!=='READY'||(media.expiry?.startAt&&Date.parse(media.expiry.startAt)>now)||(media.expiry?.endAt&&Date.parse(media.expiry.endAt)<=now))return errorResponse(422,'MEDIA_NOT_READY','Nội dung chưa sẵn sàng hoặc ngoài thời hạn.');
  if(Date.parse(data.endAt)<=now)return errorResponse(422,'END_IN_PAST','Thời điểm kết thúc phải ở tương lai.');
  if(new Set(data.deviceIds).size!==data.deviceIds.length||data.deviceIds.some((id)=>!db.devices.some((d)=>d.id===id&&d.unitId===unit.id&&!d.isRevoked&&canAccessDevice(ctx,id,unit.id))))return errorResponse(403,'FORBIDDEN','Box không thuộc phạm vi quản lý.');
  const createdAt=new Date(now).toISOString();const announcement:Announcement={id:nextId('ann'),unitId:unit.id,authorId:ctx.user.id,authorName:ctx.user.fullName,title:data.title,mediaId:data.mediaId,createdAt,endAt:data.endAt,cancelledAt:null,deliveries:data.deviceIds.map((deviceId)=>({deviceId,state:'WAITING',receivedAt:null,cancelPending:false,fileReadyAt:null}))};db.announcements.unshift(announcement);
  addAudit({at:createdAt,actorType:'USER',actorId:ctx.user.id,actorName:ctx.user.username,unitId:unit.id,action:'ANNOUNCEMENT_CREATED',targetType:'ANNOUNCEMENT',targetId:announcement.id,targetName:announcement.title,result:'SUCCESS'});return jsonResponse({announcement},201);
 })),
 http.post('*/api/v1/announcements/:id/cancel',async({request,params})=>withAuth(request,(ctx)=>{
  const denied=requirePermission(ctx,'announcements.manage');if(denied)return denied;const db=getDb();const a=db.announcements.find((x)=>x.id===String(params.id));if(!a||!ctxReadableUnits(ctx).has(a.unitId))return errorResponse(404,'NOT_FOUND','Không tìm thấy thông báo.');const unit=db.units.find((u)=>u.id===a.unitId);if(!unit?.features.announcements)return errorResponse(403,'FEATURE_DISABLED','Chưa bật thông báo tức thời.');
  if(a.deliveries.some((d)=>!canAccessDevice(ctx,d.deviceId,a.unitId)))return errorResponse(403,'FORBIDDEN','Không có quyền với mọi Box đích.');
  if(!a.cancelledAt){a.cancelledAt=new Date().toISOString();addAudit({at:a.cancelledAt,actorType:'USER',actorId:ctx.user.id,actorName:ctx.user.username,unitId:a.unitId,action:'ANNOUNCEMENT_CANCELLED',targetType:'ANNOUNCEMENT',targetId:a.id,targetName:a.title,result:'SUCCESS'});}
  return jsonResponse({announcement:a});
 })),
];
