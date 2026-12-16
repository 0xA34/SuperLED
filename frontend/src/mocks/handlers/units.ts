/**
 * MSW handlers cho đơn vị và cờ tính năng (BE-04, FE-01 "chuyển phạm vi quản trị", cấu hình flags theo đơn vị).
 * Lọc theo phạm vi tài khoản (mục 2.2): mỗi endpoint chỉ trả đơn vị trong phạm vi đọc.
 */
import { http, HttpResponse } from 'msw';
import { addAudit, getDb, withAuth } from '../db';
import { errorResponse, jsonResponse, delay } from '../lib/delay';
import { readableUnitIds } from '@/shared/lib/scope';
import type { FeatureKey, Unit } from '@/shared/types/domain';
import { FEATURE_KEYS, DEFAULT_UNIT_FEATURES } from '@/shared/types/domain';
import { toAuthUser } from '../db/types';
import { hasPermission } from '@/shared/auth/permissions';

export const unitHandlers = [
  /** Cây đơn vị trong phạm vi đọc của tài khoản — trả phẳng + parentId để client dựng cây. */
  http.get('*/api/v1/units', async ({ request }) => {
    await delay(180);
    return withAuth(request, (ctx) => {
      const db = getDb();
      const authUser = toAuthUser(ctx.user);
      const readable = readableUnitIds(authUser, db.units);
      const units = db.units.filter((u) => readable.has(u.id)).map(stripUnit);
      return jsonResponse({ units });
    });
  }),

  /** Bật/tắt cờ tính năng theo đơn vị — chỉ Super Admin (settings.flags). */
  http.patch('*/api/v1/units/:unitId/features', async ({ request, params }) => {
    await delay(240);
    return withAuth(request, async (ctx) => {
      if (!hasPermission(ctx.role, 'settings.flags')) {
        return errorResponse(403, 'FORBIDDEN', 'Chỉ Quản trị hệ thống được đổi cấu hình tính năng.');
      }
      const unitId = String(params.unitId);
      const db = getDb();
      const unit = db.units.find((u) => u.id === unitId);
      if (!unit) return errorResponse(404, 'UNIT_NOT_FOUND', 'Không tìm thấy đơn vị.');
      const body = (await request.json()) as { features?: Partial<Record<FeatureKey, boolean>> };
      for (const key of FEATURE_KEYS) {
        const v = body.features?.[key];
        if (typeof v === 'boolean') unit.features[key] = v;
      }
      addAudit({
        at: new Date().toISOString(),
        actorType: 'USER',
        actorId: ctx.user.id,
        actorName: ctx.user.username,
        unitId,
        action: 'UNIT_FEATURES_UPDATED',
        targetType: 'UNIT',
        targetId: unitId,
        targetName: unit.name,
        result: 'SUCCESS',
        detail: FEATURE_KEYS.map((k) => `${k}=${unit.features[k] ? 'on' : 'off'}`).join(', '),
      });
      return jsonResponse({ unit: stripUnit(unit) });
    });
  }),
];

function stripUnit(u: Unit): Unit {
  return { ...u, features: { ...DEFAULT_UNIT_FEATURES, ...u.features } };
}

export { HttpResponse };
