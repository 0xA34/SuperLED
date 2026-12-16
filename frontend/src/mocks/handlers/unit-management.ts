import { http } from 'msw';
import { z } from 'zod';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { errorResponse, jsonResponse } from '../lib/delay';
import { requirePermission, type ServerCtx } from './helpers';
import { wouldCreateCycle } from '@/shared/lib/scope';
import { isValidTimeZone } from '@/shared/schedule-engine';
import { DEFAULT_UNIT_FEATURES, type Unit } from '@/shared/types/domain';

const schema = z.object({ name: z.string().trim().min(1).max(120), code: z.string().trim().min(1).max(40), parentId: z.string().nullable(), timezone: z.string().default('Asia/Ho_Chi_Minh') });
function record(ctx: ServerCtx, unit: Unit, action: string) {
  addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: unit.id, action, targetType: 'UNIT', targetId: unit.id, targetName: unit.name, result: 'SUCCESS' });
}
/** BE-04: thay đổi cây chỉ dành cho SUPER_ADMIN; kiểm tra lại tại mock server. */
export const unitManagementHandlers = [
  http.post('*/api/v1/units', async ({ request }) => withAuth(request, async (ctx) => {
    const denied = requirePermission(ctx, 'units.manage'); if (denied) return denied;
    const parsed = schema.safeParse(await request.json().catch(() => ({}))); if (!parsed.success) return errorResponse(400, 'INVALID_UNIT', 'Thông tin đơn vị không hợp lệ.');
    const db = getDb(); const data = parsed.data;
    if (!isValidTimeZone(data.timezone)) return errorResponse(400, 'INVALID_TIMEZONE', 'Múi giờ không hợp lệ.');
    if (!data.parentId || !db.units.some((u) => u.id === data.parentId)) return errorResponse(400, 'INVALID_PARENT', 'Đơn vị cha không tồn tại.');
    if (db.units.some((u) => u.code.toLowerCase() === data.code.toLowerCase())) return errorResponse(409, 'DUPLICATE_CODE', 'Mã đơn vị đã tồn tại.');
    const unit: Unit = { ...data, id: nextId('unit'), features: { ...DEFAULT_UNIT_FEATURES }, createdAt: new Date().toISOString() };
    db.units.push(unit); record(ctx, unit, 'UNIT_CREATED'); return jsonResponse({ unit }, 201);
  })),
  http.patch('*/api/v1/units/:unitId', async ({ request, params }) => withAuth(request, async (ctx) => {
    const denied = requirePermission(ctx, 'units.manage'); if (denied) return denied;
    const db = getDb(); const unit = db.units.find((u) => u.id === String(params.unitId)); if (!unit) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy đơn vị.');
    const parsed = schema.partial().safeParse(await request.json().catch(() => ({}))); if (!parsed.success) return errorResponse(400, 'INVALID_UNIT', 'Thông tin đơn vị không hợp lệ.');
    const data = parsed.data;
    if (data.timezone && !isValidTimeZone(data.timezone)) return errorResponse(400, 'INVALID_TIMEZONE', 'Múi giờ không hợp lệ.');
    if (data.code && db.units.some((u) => u.id !== unit.id && u.code.toLowerCase() === data.code!.toLowerCase())) return errorResponse(409, 'DUPLICATE_CODE', 'Mã đơn vị đã tồn tại.');
    if (data.parentId !== undefined && (unit.id === 'u-root' || !data.parentId || !db.units.some((u) => u.id === data.parentId) || wouldCreateCycle(unit.id, data.parentId, db.units))) return errorResponse(409, 'INVALID_PARENT', 'Đơn vị cha không hợp lệ hoặc tạo chu trình.');
    Object.assign(unit, data); record(ctx, unit, 'UNIT_UPDATED'); return jsonResponse({ unit });
  })),
  http.delete('*/api/v1/units/:unitId', async ({ request, params }) => withAuth(request, (ctx) => {
    const denied = requirePermission(ctx, 'units.manage'); if (denied) return denied;
    const db = getDb(); const unit = db.units.find((u) => u.id === String(params.unitId)); if (!unit) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy đơn vị.');
    const devices = db.devices.filter((d) => d.unitId === unit.id).map((d) => ({ id: d.id, name: d.name }));
    const schedules = db.schedules.filter((s) => s.unitId === unit.id && s.enabled).map((s) => ({ id: s.id, name: s.title }));
    const children = db.units.filter((u) => u.parentId === unit.id).map((u) => ({ id: u.id, name: u.name }));
    const users = db.users.filter((u) => u.unitId === unit.id || u.scopeGrants.some((g) => g.unitId === unit.id)).map((u) => ({ id: u.id, name: u.fullName }));
    const playlists = db.playlists.filter((p) => p.unitId === unit.id).map((p) => ({ id: p.id, name: p.name }));
    const screenGroups = db.screenGroups.filter((g) => g.unitId === unit.id).map((g) => ({ id: g.id, name: g.name }));
    const media = db.media.filter((m) => m.unitId === unit.id).map((m) => ({ id: m.id, name: m.name }));
    if (unit.id === 'u-root' || devices.length || schedules.length || children.length || users.length || playlists.length || media.length || screenGroups.length) return errorResponse(409, 'UNIT_IN_USE', 'Hãy chuyển hoặc thu hồi thiết bị và xử lý dữ liệu liên quan trước khi xóa.', { devices, schedules, children, users, playlists, media, screenGroups });
    record(ctx, unit, 'UNIT_DELETED'); db.units.splice(db.units.indexOf(unit), 1); return jsonResponse({ deleted: true });
  })),
];
