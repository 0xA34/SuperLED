/**
 * MSW handlers — Cảnh báo sự cố (VH-01) & lịch phát tóm tắt (cho Dashboard FE-01).
 * GĐ2 chỉ đọc danh sách sự cố đang mở + đếm lịch đang phát; trang đầy đủ thuộc GĐ4.
 */
import { http } from 'msw';
import { getDb, withAuth } from '../db';
import { delay, jsonResponse } from '../lib/delay';
import { ctxReadableUnits, canAccessDevice, chaosGuard } from './helpers';

export const incidentHandlers = [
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
  }),

  /**
   * GET /schedules — danh sách khung lịch (chỉ đọc) để Dashboard đếm "lịch đang phát" bằng hàm thuần.
   * Engine chọn lịch thật thuộc GĐ3; GĐ2 chỉ phục vụ khối KPI FE-01 và tự lọc theo phạm vi đọc.
   */
  http.get('*/api/v1/schedules', async ({ request }) => {
    await delay(150);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const readable = ctxReadableUnits(ctx);
      const schedules = getDb().schedules.filter((s) => readable.has(s.unitId));
      return jsonResponse({ schedules });
    });
  }),
];
