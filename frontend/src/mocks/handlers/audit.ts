import { http } from 'msw';
import { getDb, withAuth } from '../db';
import { chaosGuard, ctxReadableUnits, requirePermission } from './helpers';
import { delay, jsonResponse } from '../lib/delay';

/** BE-10: nhật ký chỉ trả các sự kiện trong phạm vi đọc của người có quyền. */
export const auditHandlers = [http.get('*/api/v1/audit', async ({ request }) => {
  await delay(180);
  return withAuth(request, (ctx) => {
    const denied = requirePermission(ctx, 'audit.view'); if (denied) return denied;
    const chaos = chaosGuard(); if (chaos) return chaos;
    const readable = ctxReadableUnits(ctx);
    return jsonResponse({ entries: getDb().auditLog.filter((entry) => readable.has(entry.unitId)) });
  });
})];
