import { http } from 'msw';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { errorResponse, jsonResponse } from '../lib/delay';
import { canAccessDevice, chaosGuard, ctxReadableUnits, requirePermission, requireWritableUnit } from './helpers';
import { screenGroupInputSchema, type ScreenGroup } from '@/features/screen-config/types';

/** Mục 3.3: nhóm màn hình, kiểm tra quyền/phạm vi và hình học tại server. */
export const screenConfigHandlers = [
  http.get('*/api/v1/screen-groups', async ({ request }) => withAuth(request, (ctx) => {
    const denied = requirePermission(ctx, 'screenconfig.view'); if (denied) return denied;
    const chaos = chaosGuard(); if (chaos) return chaos;
    const readable = ctxReadableUnits(ctx);
    return jsonResponse({ groups: getDb().screenGroups.filter((g) => readable.has(g.unitId)).map((g) => ({ ...g, deviceIds: g.deviceIds.filter((id) => canAccessDevice(ctx, id, g.unitId)) })) });
  })),
  http.post('*/api/v1/screen-groups', async ({ request }) => withAuth(request, async (ctx) => {
    const denied = requirePermission(ctx, 'screenconfig.manage'); if (denied) return denied;
    const parsed = screenGroupInputSchema.safeParse(await request.json().catch(() => ({}))); if (!parsed.success) return errorResponse(422, 'INVALID_GROUP', 'Cấu hình hoặc vùng ảnh không hợp lệ.');
    const data = parsed.data; const scope = requireWritableUnit(ctx, data.unitId); if (scope) return scope;
    const db = getDb(); if (!db.units.some((u) => u.id === data.unitId)) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy đơn vị.');
    if (data.deviceIds.some((id) => !db.devices.some((d) => d.id === id && d.unitId === data.unitId && !d.isRevoked))) return errorResponse(422, 'INVALID_DEVICE', 'Thiết bị phải thuộc đơn vị và chưa bị thu hồi.');
    if (db.screenGroups.some((g) => g.deviceIds.some((id) => data.deviceIds.includes(id)))) return errorResponse(409, 'DEVICE_IN_GROUP', 'Thiết bị đã thuộc nhóm khác.');
    const group: ScreenGroup = { ...data, id: nextId('screen'), updatedAt: new Date().toISOString() }; db.screenGroups.push(group);
    addAudit({ at: group.updatedAt, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: group.unitId, action: 'SCREEN_GROUP_CREATED', targetType: 'SCREEN_GROUP', targetId: group.id, targetName: group.name, result: 'SUCCESS' });
    return jsonResponse({ group }, 201);
  })),
  http.put('*/api/v1/screen-groups/:groupId', async ({ request, params }) => withAuth(request, async (ctx) => {
    const denied = requirePermission(ctx, 'screenconfig.manage'); if (denied) return denied;
    const db = getDb(); const group = db.screenGroups.find((g) => g.id === String(params.groupId));
    if (!group || !ctxReadableUnits(ctx).has(group.unitId)) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy nhóm.');
    const scope = requireWritableUnit(ctx, group.unitId); if (scope) return scope;
    const parsed = screenGroupInputSchema.safeParse(await request.json().catch(() => ({}))); if (!parsed.success) return errorResponse(422, 'INVALID_GROUP', 'Cấu hình hoặc vùng ảnh không hợp lệ.');
    const data = parsed.data;
    if (data.unitId !== group.unitId || data.deviceIds.some((id) => !db.devices.some((d) => d.id === id && d.unitId === group.unitId && !d.isRevoked))) return errorResponse(422, 'INVALID_DEVICE', 'Thiết bị phải thuộc cùng đơn vị và chưa bị thu hồi.');
    if (db.screenGroups.some((g) => g.id !== group.id && g.deviceIds.some((id) => data.deviceIds.includes(id)))) return errorResponse(409, 'DEVICE_IN_GROUP', 'Thiết bị đã thuộc nhóm khác.');
    const outputChanged = group.frameWidth !== data.frameWidth || group.frameHeight !== data.frameHeight || group.width !== data.width || group.height !== data.height || group.x !== data.x || group.y !== data.y || group.fit !== data.fit || group.bitrateKbps !== data.bitrateKbps || group.orientation !== data.orientation;
    Object.assign(group, data, { updatedAt: new Date().toISOString() });
    if (outputChanged) {
      const mediaIds = new Set(db.playlists.filter((p) => p.unitId === group.unitId).flatMap((p) => p.items.map((item) => item.mediaId)));
      for (const media of db.media.filter((m) => mediaIds.has(m.id))) {
        const pendingId = nextId('out');
        media.outputs.push({ id: pendingId, profileName: `${group.name} (${group.id})`, width: group.frameWidth, height: group.frameHeight, sizeBytes: media.sizeBytes, checksumSha256: '', status: 'PENDING', path: `/media/derived/${pendingId}` });
        db.outputJobs.push({ mediaId: media.id, outputId: pendingId, state: 'PENDING', startedAt: null, durationMs: 4000 });
      }
    }
    addAudit({ at: group.updatedAt, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: group.unitId, action: 'SCREEN_GROUP_UPDATED', targetType: 'SCREEN_GROUP', targetId: group.id, targetName: group.name, result: 'SUCCESS' });
    return jsonResponse({ group });
  })),
];
