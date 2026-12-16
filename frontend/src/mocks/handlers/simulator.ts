import { simulatePowerLoss } from '../simulator/playbackMonitor';
import { http } from 'msw';
import { getDb, withAuth } from '../db';
import { canAccessDevice, requirePermission } from './helpers';
import { errorResponse, jsonResponse } from '../lib/delay';
import { snapshotToEngine } from '@/shared/lib/schedule-adapt';
/** VH-02: mô phỏng chỉ đọc ảnh chụp phiên bản Box đã kích hoạt. */
export const simulatorHandlers = [http.post('*/api/v1/simulator/:deviceId/pattern', async ({request,params}) => withAuth(request, async (ctx) => {
 const denied=requirePermission(ctx,'simulator.view');if(denied)return denied;
 const db=getDb();const device=db.devices.find((d)=>d.id===String(params.deviceId));if(!device||!canAccessDevice(ctx,device.id,device.unitId))return errorResponse(404,'NOT_FOUND','Không tìm thấy thiết bị.');
 const body=await request.json().catch(()=>({})) as {active?:unknown; powerLoss?:boolean};
 if(body.powerLoss)simulatePowerLoss(device.id);if(typeof body.active!=='boolean')return errorResponse(400,'INVALID_INPUT','Trạng thái không hợp lệ.');
 const state=db.sim.get(device.id);if(!state)return errorResponse(404,'NOT_FOUND','Không tìm thấy thiết bị mô phỏng.');
 const group=db.screenGroups.find((g)=>g.deviceIds.includes(device.id));state.testPatternUntil=body.active?Date.now()+(group?.testDurationSec??60)*1000:0;
 return jsonResponse({until:state.testPatternUntil});
})),http.get('*/api/v1/simulator/pairing-demo', async ({ request }) => withAuth(request, (ctx) => {
 const denied=requirePermission(ctx,'devices.pair'); if(denied) return denied;
 if(!import.meta.env.DEV) return errorResponse(404,'NOT_FOUND','Không tìm thấy.');
 return jsonResponse({ sessions:getDb().pairingSessions.filter((s)=>s.status==='PENDING' && Date.parse(s.expiresAt)>Date.now()).map((s)=>({id:s.id,code:s.code,name:s.deviceName,ip:s.ipAddress,sdk:s.androidSdk})) });
})), http.get('*/api/v1/simulator/:deviceId', async ({ request, params }) => withAuth(request, (ctx) => {
 const denied = requirePermission(ctx,'simulator.view'); if (denied) return denied;
 const db=getDb(); const device=db.devices.find((d)=>d.id===String(params.deviceId));
 if (!device || !canAccessDevice(ctx,device.id,device.unitId)) return errorResponse(404,'NOT_FOUND','Không tìm thấy thiết bị.');
 const active=db.releases.find((r)=>r.deliveries.some((d)=>d.deviceId===device.id&&d.version===device.releaseActiveVersion));
 const context=active?snapshotToEngine(active.snapshot):null;
 const announcements=db.announcements.filter((a)=>a.unitId===device.unitId && a.deliveries.some((d)=>d.deviceId===device.id&&d.state==='PLAYING')).map((a)=>({id:a.id,unitId:a.unitId,title:a.title,deviceIds:[device.id],startAt:a.createdAt,endAt:a.endAt,active:true}));
 return jsonResponse({context:context ? {...context,announcements} : announcements.length ? {tz:db.units.find((u)=>u.id===device.unitId)?.timezone??'Asia/Ho_Chi_Minh',schedules:[],playlists:[],defaultContent:{playlistId:null,text:null},announcements} : null});
}))];
