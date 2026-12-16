/**
 * MSW handlers — Cảnh báo sự cố (VH-01).
 * Chỉ đọc danh sách sự cố đang mở cho Dashboard; quản trị đầy đủ thuộc GĐ4.
 * (Lịch phát đã chuyển sang handlers/schedules.ts từ GĐ3.)
 */
import { http } from 'msw';
import { readableUnitIds } from '@/shared/lib/scope';
import { toAuthUser } from '../db/types';
import { incidentConfigSchema } from '@/features/incidents/types';
import { addAudit, getDb, withAuth } from '../db';
import { delay, errorResponse, jsonResponse } from '../lib/delay';
import { ctxReadableUnits, canAccessDevice, chaosGuard, requirePermission, requireWritableUnit } from './helpers';

export const incidentHandlers = [
  http.get('*/api/v1/incidents/config', async ({ request }) => withAuth(request, (ctx) => {
    const denied = requirePermission(ctx, 'incidents.manage'); if (denied) return denied;
    const units = ctxReadableUnits(ctx); return jsonResponse({ configs: getDb().incidentConfigs.filter((c) => units.has(c.unitId)) });
  })),
  http.put('*/api/v1/incidents/config/:unitId', async ({ request, params }) => withAuth(request, async (ctx) => {
    const denied = requirePermission(ctx, 'incidents.manage'); if (denied) return denied;
    const unitId = String(params.unitId); if (!ctxReadableUnits(ctx).has(unitId)) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy đơn vị.');
    const scope = requireWritableUnit(ctx, unitId); if (scope) return scope;
    const parsed = incidentConfigSchema.safeParse({ ...(await request.json().catch(() => ({})) as object), unitId });
    if (!parsed.success) return errorResponse(422, 'INVALID_CONFIG', 'Người nhận hoặc ngưỡng không hợp lệ.');
    const db = getDb();
    const available = db.users.filter((u) => u.isActive && u.email && ctxReadableUnits(ctx).has(u.unitId) && readableUnitIds(toAuthUser(u), db.units).has(unitId)).map((u) => u.email!.toLowerCase());
    if (parsed.data.recipients.some((address) => !available.includes(address.toLowerCase()))) return errorResponse(422, 'RECIPIENT_OUT_OF_SCOPE', 'Người nhận phải là tài khoản hoạt động có quyền với đơn vị này và nằm trong phạm vi quản lý.');
    const index = db.incidentConfigs.findIndex((c) => c.unitId === unitId);
    if (index < 0) db.incidentConfigs.push(parsed.data); else db.incidentConfigs[index] = parsed.data;
    addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId, action: 'INCIDENT_CONFIG_UPDATED', targetType: 'UNIT', targetId: unitId, targetName: db.units.find((u) => u.id === unitId)?.name ?? unitId, result: 'SUCCESS' });
    return jsonResponse({ config: parsed.data });
  })),
  http.get('*/api/v1/incidents/outbox', async ({ request }) => withAuth(request, (ctx) => {
    const denied = requirePermission(ctx, 'incidents.manage'); if (denied) return denied;
    const units = ctxReadableUnits(ctx); return jsonResponse({ messages: getDb().incidentOutbox.filter((m) => units.has(m.unitId)) });
  })),
  /** GET /incidents?status=open|resolved|all — lọc theo phạm vi đọc; Operator chỉ thấy sự cố của thiết bị được giao. */
  http.get('*/api/v1/incidents', async ({ request }) => {
    await delay(200);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const url = new URL(request.url);
      const status = url.searchParams.get('status') ?? 'open';
      const db = getDb();
      const readable = ctxReadableUnits(ctx);
      const items = db.incidents
        .filter((i) => readable.has(i.unitId) && canAccessDevice(ctx, i.deviceId, i.unitId))
        .filter((i) => (status === 'open' ? i.status === 'OPEN' : status === 'resolved' ? i.status === 'RESOLVED' : true))
        .slice()
        .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
      return jsonResponse({ incidents: items });
    });
  })
];
