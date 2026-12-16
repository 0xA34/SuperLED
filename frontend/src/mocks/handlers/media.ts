/**
 * MSW handlers — Kho media (FE-03, BE-07/08, VH-04).
 * - POST /media/upload (multipart): kiểm tra định dạng/dung lượng phía "server" (NT-06: sai đơn vị → 403).
 *   Mỗi tệp tạo MediaFile riêng, vào hàng đợi FFmpeg mô phỏng (tối đa 2 worker — mục 5.2).
 * - GET /media trả danh sách + trạng thái tiến trình (client poll khi còn tác vụ chưa xong).
 * - PATCH /media/:id/expiry (VH-04) — chỉ khi đơn vị sở hữu bật cờ contentExpiry.
 * - DELETE /media/:id — nếu còn được phiên bản hiệu lực dùng → trì hoãn xóa vật lý (mục 4).
 */
import { http } from 'msw';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { delay, errorResponse, jsonResponse } from '../lib/delay';
import { chaosGuard, ctxReadableUnits, ctxWritableUnits, requirePermission, type ServerCtx } from './helpers';
import { validateUploadFile, isSimulatedCorrupt } from '@/shared/lib/upload';
import { validateExpiryInput } from '@/shared/lib/expiry';
import { enqueueMediaJob, listMediaJobs } from '../simulator/mediaQueue';
import { buildMediaUsage } from '../db/seed-usage';
import { collectFacets,filterMedia,summarizeStorageByUnit,type MediaFilter } from '@/features/media/logic';
import type { MediaFile } from '@/shared/types/domain';
import type { MockUser } from '../db/types';

function visibleMedia(ctx: ServerCtx): MediaFile[] {
  const readable = ctxReadableUnits(ctx);
  return getDb().media.filter((m) => readable.has(m.unitId));
}

function pseudoDuration(type: 'VIDEO' | 'IMAGE', sizeBytes: number): number {
  if (type === 'IMAGE') return 10; // mặc định 10 giây đối với ảnh (Phụ lục A)
  const guess = Math.round(sizeBytes / 3_200_000); // ~3.2MB/giây giả lập
  return Math.min(180, Math.max(5, guess));
}

export const mediaHandlers = [
  /** Danh sách media trong phạm vi đọc. */
  http.get('*/api/v1/media', async ({ request }) => {
    await delay(260);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const all = visibleMedia(ctx); const params = new URL(request.url).searchParams;
      const scope = params.getAll('scope'); const visible = scope.length ? all.filter((m) => scope.includes(m.unitId)) : all;
      const ids = new Set(visible.map((m) => m.id));
      const jobs = listMediaJobs()
        .filter((j) => ids.has(j.mediaId))
        .map((j) => ({ mediaId: j.mediaId, state: j.state, progress: j.progress }));
      if (!params.has('page')) return jsonResponse({ media: visible, jobs });
      const filter:MediaFilter = {search:params.get('search')??'',folder:params.get('folder')??'all',tag:params.get('tag')??'all',status:(params.get('status')??'all') as MediaFilter['status'],type:(params.get('type')??'all') as MediaFilter['type'],unitId:params.get('unitId')??'all'};
      const filtered=filterMedia(visible,filter);const readable = ctxReadableUnits(ctx); const units=getDb().units.filter((u)=>readable.has(u.id) && (!scope.length || scope.includes(u.id)));
      const order=params.get('sort');const direction=params.get('direction')==='desc'?-1:1;
      const keys:Record<string,(item:MediaFile)=>string|number>={name:(m)=>m.name.toLowerCase(),type:(m)=>m.type,size:(m)=>m.sizeBytes,duration:(m)=>m.durationSec,unit:(m)=>units.find((u)=>u.id===m.unitId)?.name??m.unitId,status:(m)=>m.status,uploadedAt:(m)=>m.uploadedAt};
      const get=order?keys[order]:undefined;if(get)filtered.sort((a,b)=>{const x=get(a),y=get(b);return direction*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'vi'));});
      const requested=Number(params.get('page'));const page=Number.isSafeInteger(requested)&&requested>0?requested:1;const pageSize=20;
      const pageMedia=filtered.slice((page-1)*pageSize,page*pageSize);const pageIds=new Set(pageMedia.map((m)=>m.id));
      return jsonResponse({media:pageMedia,jobs:jobs.filter((j)=>pageIds.has(j.mediaId)),activeJobs:jobs.length>0,total:filtered.length,page,pageSize,facets:collectFacets(visible),storage:summarizeStorageByUnit(visible,units),unitIds:[...new Set(visible.map((m)=>m.unitId))]});
    });
  }),

  /** Chi tiết media kèm nơi đang sử dụng. */
  http.get('*/api/v1/media/:mediaId', async ({ request, params }) => {
    await delay(160);
    return withAuth(request, (ctx) => {
      const db = getDb();
      const m = db.media.find((x) => x.id === String(params.mediaId));
      if (!m || !ctxReadableUnits(ctx).has(m.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy tệp trong phạm vi của bạn.');
      }
      const usage = buildMediaUsage(db.playlists, db.releases, db.units).get(m.id) ?? [];
      return jsonResponse({ media: m, usage });
    });
  }),

  /**
   * Tải lên nhiều tệp (multipart). Trường `unitId` là đơn vị sở hữu (Super Admin bắt buộc chọn khi xem toàn hệ thống).
   * Tệp sai định dạng bị từ chối ngay (400 kèm danh sách tên tệp) — không tạo bản ghi.
   */
  http.post('*/api/v1/media/upload', async ({ request }) => {
    await delay(520);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'media.upload');
      if (denied) return denied;
      const db = getDb();
      const form = await request.formData().catch(() => null);
      if (!form) return errorResponse(400, 'INVALID_FORM', 'Dữ liệu tải lên không hợp lệ.');
      const unitId = String(form.get('unitId') ?? '');
      const unit = db.units.find((u) => u.id === unitId);
      if (!unit) return errorResponse(400, 'UNIT_REQUIRED', 'Vui lòng chọn đơn vị sở hữu cho tệp tải lên.');
      if (!ctxWritableUnits(ctx).has(unitId)) {
        return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị sở hữu nằm ngoài phạm vi được cấp của tài khoản.');
      }
      const folder = String(form.get('folder') ?? '').trim() || null;
      const tags = JSON.parse(String(form.get('tags') ?? '[]')) as string[];
      const files = form.getAll('files').filter((f): f is File => f instanceof File);
      if (files.length === 0) return errorResponse(400, 'NO_FILES', 'Không có tệp nào được gửi lên.');

      // Kiểm tra định dạng toàn bộ trước khi ghi (BE-07).
      const invalid: { name: string; reason: string }[] = [];
      for (const f of files) {
        const v = validateUploadFile(f.name, f.size);
        if (!v.ok) invalid.push({ name: f.name, reason: v.reason });
      }
      if (invalid.length > 0) {
        return errorResponse(400, 'UNSUPPORTED_MEDIA', 'Có tệp sai định dạng được phép.', { invalid });
      }

      const actor: MockUser = ctx.user;
      const created: MediaFile[] = [];
      for (const f of files) {
        const v = validateUploadFile(f.name, f.size);
        if (!v.ok) continue;
        const corrupt = isSimulatedCorrupt(f.name, f.size);
        const isVideo = v.kind === 'VIDEO';
        const media: MediaFile = {
          id: nextId('med'),
          unitId,
          name: f.name,
          type: v.kind,
          mimeType: v.mimeType,
          sizeBytes: f.size,
          durationSec: corrupt ? 0 : pseudoDuration(v.kind, f.size),
          width: 1920,
          height: 1080,
          folder,
          tags,
          status: 'PENDING',
          failureReason: null,
          checksumSha256: `pending-${v.ext}-${f.size}`,
          uploadedBy: actor.fullName,
          uploadedAt: new Date().toISOString(),
          readyAt: null,
          thumbSeed: Math.floor(Math.random() * 1000),
          outputs: [],
          expiry: null,
        };
        db.media.unshift(media);
        created.push(media);
        enqueueMediaJob(media, {
          willFail: corrupt,
          failReason: f.size <= 0 ? 'EMPTY_FILE' : corrupt ? 'CORRUPT_FILE' : null,
        });
        addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: actor.id, actorName: actor.username, unitId, action: 'MEDIA_UPLOAD', targetType: 'MEDIA', targetId: media.id, targetName: media.name, result: 'SUCCESS', detail: isVideo ? 'VIDEO' : 'IMAGE' });
      }
      return jsonResponse({ created: created.map((m) => m.id) }, 201);
    });
  }),

  /** Đặt / xóa hạn sử dụng nội dung — VH-04 (chỉ khi đơn vị bật cờ contentExpiry). */
  http.patch('*/api/v1/media/:mediaId/expiry', async ({ request, params }) => {
    await delay(280);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'media.edit');
      if (denied) return denied;
      const db = getDb();
      const m = db.media.find((x) => x.id === String(params.mediaId));
      if (!m || !ctxReadableUnits(ctx).has(m.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy tệp trong phạm vi của bạn.');
      }
      const unit = db.units.find((u) => u.id === m.unitId);
      if (!unit?.features.contentExpiry) {
        return errorResponse(403, 'FEATURE_DISABLED', 'Tính năng hạn sử dụng nội dung đang tắt ở đơn vị này.');
      }
      if (!ctxWritableUnits(ctx).has(m.unitId)) {
        return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị sở hữu nằm ngoài phạm vi được cấp.');
      }
      const body = (await request.json().catch(() => ({}))) as { startAt?: string | null; endAt?: string | null };
      const valid = validateExpiryInput(body.startAt ?? null, body.endAt ?? null);
      if (!valid.ok) return errorResponse(400, 'EXPIRY_INVALID', valid.errorKey === 'media.detail.expiry.invalidOrder' ? 'Thời điểm hết hiệu lực phải sau thời điểm bắt đầu.' : 'Thời gian không hợp lệ.');
      m.expiry = valid.startAt === null && valid.endAt === null ? null : { startAt: valid.startAt, endAt: valid.endAt };
      addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: m.unitId, action: 'MEDIA_EXPIRY_UPDATED', targetType: 'MEDIA', targetId: m.id, targetName: m.name, result: 'SUCCESS' });
      return jsonResponse({ media: m });
    });
  }),

  /**
   * Xóa media. Nếu tệp còn được phiên bản hiệu lực sử dụng → xóa vật lý bị trì hoãn (mục 4);
   * API trả `physicalDeleteDelayed: true` để UI cảnh báo rõ.
   */
  http.delete('*/api/v1/media/:mediaId', async ({ request, params }) => {
    await delay(320);
    return withAuth(request, (ctx) => {
      const denied = requirePermission(ctx, 'media.delete');
      if (denied) return denied;
      const db = getDb();
      const idx = db.media.findIndex((x) => x.id === String(params.mediaId));
      if (idx < 0 || !ctxReadableUnits(ctx).has(db.media[idx]!.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy tệp trong phạm vi của bạn.');
      }
      const m = db.media[idx]!;
      if (!ctxWritableUnits(ctx).has(m.unitId)) {
        return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị sở hữu nằm ngoài phạm vi được cấp.');
      }
      const usage = buildMediaUsage(db.playlists, db.releases, db.units).get(m.id) ?? [];
      const effectiveUse = usage.some((u) => (u.kind === 'RELEASE' && u.effective) || u.kind === 'PLAYLIST');
      db.media.splice(idx, 1);
      db.mediaJobs.delete(m.id);
      addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: m.unitId, action: 'MEDIA_DELETED', targetType: 'MEDIA', targetId: m.id, targetName: m.name, result: 'SUCCESS', detail: effectiveUse ? 'Xóa vật lý bị trì hoãn' : undefined });
      return jsonResponse({ deleted: true, physicalDeleteDelayed: effectiveUse });
    });
  }),
];
