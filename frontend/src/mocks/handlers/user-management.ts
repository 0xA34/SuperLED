import { http } from 'msw';
import { z } from 'zod';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { toAuthUser, type MockUser } from '../db/types';
import { errorResponse, jsonResponse } from '../lib/delay';
import { ctxReadableUnits, ctxWritableUnits, requirePermission, type ServerCtx } from './helpers';
import { canGrantRole } from '@/shared/auth/permissions';
import { getDescendantIds } from '@/shared/lib/scope';

const fields = z.object({ username: z.string().trim().min(1).max(80), email: z.string().email().optional(), fullName: z.string().trim().min(1).max(120), role: z.enum(['SUPER_ADMIN','UNIT_ADMIN','OPERATOR']), unitId: z.string().min(1), isActive: z.boolean(), scopeGrants: z.array(z.object({ unitId: z.string(), includeDescendants: z.boolean() })), assignedDeviceIds: z.array(z.string()), fullUnitAccess: z.boolean() });
const createSchema = fields.extend({ password: z.string().min(8).max(200) });
function publicUser(user: MockUser, ctx: ServerCtx) {
  const { password: _password, ...safe } = user;
  const readable = ctxReadableUnits(ctx); const db = getDb();
  return { ...safe, scopeGrants: safe.scopeGrants.filter((g) => readable.has(g.unitId)), assignedDeviceIds: safe.assignedDeviceIds.filter((id) => db.devices.some((d) => d.id === id && readable.has(d.unitId))) };
}
function check(ctx: ServerCtx, data: z.infer<typeof fields>): Response | null {
  const db = getDb(); const allowed = ctxWritableUnits(ctx); const auth = toAuthUser(ctx.user);
  if (!db.units.some((u) => u.id === data.unitId) || !canGrantRole(auth, data.role, data.unitId, allowed.has(data.unitId)).allowed) return errorResponse(403, 'FORBIDDEN', 'Không được cấp vai trò hoặc đơn vị này.');
  for (const grant of data.scopeGrants) {
    const ids = grant.includeDescendants ? [grant.unitId, ...getDescendantIds(grant.unitId, db.units)] : [grant.unitId];
    if (!db.units.some((u) => u.id === grant.unitId) || ids.some((id) => !allowed.has(id))) return errorResponse(403, 'FORBIDDEN', 'Phạm vi được cấp vượt quá phạm vi quản lý.');
  }
  const grantedUnits = new Set([data.unitId, ...data.scopeGrants.flatMap((g) => g.includeDescendants ? [g.unitId, ...getDescendantIds(g.unitId, db.units)] : [g.unitId])]);
  for (const id of data.assignedDeviceIds) {
    const device = db.devices.find((d) => d.id === id);
    if (!device || !allowed.has(device.unitId) || !grantedUnits.has(device.unitId)) return errorResponse(403, 'FORBIDDEN', 'Thiết bị được gán nằm ngoài phạm vi.');
  }
  return null;
}
function record(ctx: ServerCtx, user: MockUser, action: string) {
  addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: user.unitId, action, targetType: 'USER', targetId: user.id, targetName: user.username, result: 'SUCCESS' });
}
/** FE-05 / BE-05: không trả password, mọi sửa đổi đều kiểm tra quyền và phạm vi. */
export const userManagementHandlers = [
  http.get('*/api/v1/users', async ({ request }) => withAuth(request, (ctx) => {
    const denied = requirePermission(ctx, 'users.view'); if (denied) return denied;
    const allowed = ctxReadableUnits(ctx); return jsonResponse({ users: getDb().users.filter((u) => allowed.has(u.unitId)).map((user) => publicUser(user, ctx)) });
  })),
  http.post('*/api/v1/users', async ({ request }) => withAuth(request, async (ctx) => {
    const denied = requirePermission(ctx, 'users.manage'); if (denied) return denied;
    const data = createSchema.safeParse(await request.json().catch(() => ({}))); if (!data.success) return errorResponse(400, 'INVALID_USER', 'Thông tin tài khoản không hợp lệ.');
    const violation = check(ctx, data.data); if (violation) return violation;
    const db = getDb(); if (db.users.some((u) => u.username.toLowerCase() === data.data.username.toLowerCase())) return errorResponse(409, 'DUPLICATE_USERNAME', 'Tên tài khoản đã tồn tại.');
    const user: MockUser = { ...data.data, id: nextId('usr'), createdAt: new Date().toISOString() }; db.users.push(user); record(ctx, user, 'USER_CREATED'); return jsonResponse({ user: publicUser(user, ctx) }, 201);
  })),
  http.patch('*/api/v1/users/:userId', async ({ request, params }) => withAuth(request, async (ctx) => {
    const denied = requirePermission(ctx, 'users.manage'); if (denied) return denied;
    const db = getDb(); const user = db.users.find((u) => u.id === String(params.userId));
    if (!user || !ctxReadableUnits(ctx).has(user.unitId)) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy tài khoản.');
    if (ctx.role !== 'SUPER_ADMIN' && user.role === 'SUPER_ADMIN') return errorResponse(403, 'FORBIDDEN', 'Không thể sửa tài khoản quản trị hệ thống.');
    if (ctx.role !== 'SUPER_ADMIN') { const existingScope = check(ctx, fields.parse(user)); if (existingScope) return errorResponse(403, 'FORBIDDEN', 'Tài khoản có phạm vi vượt quyền quản lý của bạn.'); }
    const patch = fields.omit({ username: true }).partial().strict().safeParse(await request.json().catch(() => ({}))); if (!patch.success) return errorResponse(400, 'INVALID_USER', 'Thông tin tài khoản không hợp lệ.');
    const merged = fields.parse({ ...user, ...patch.data }); const violation = check(ctx, merged); if (violation) return violation;
    if (ctx.user.id === user.id && !merged.isActive) return errorResponse(409, 'SELF_LOCK', 'Không thể tự khóa tài khoản đang sử dụng.');
    Object.assign(user, merged);
    if (!user.isActive) for (const session of db.sessions.values()) if (session.userId === user.id) session.revoked = true;
    record(ctx, user, user.isActive ? 'USER_UPDATED' : 'USER_LOCKED'); return jsonResponse({ user: publicUser(user, ctx) });
  })),
];
