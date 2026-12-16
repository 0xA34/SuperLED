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
    const params = new URL(request.url).searchParams;
    const selectedUnits = params.getAll('scope');
    const visible = getDb().auditLog.filter((entry) => readable.has(entry.unitId) && (!selectedUnits.length || selectedUnits.includes(entry.unitId)));
    const actions = [...new Set(visible.map((entry) => entry.action))].sort();
    const search = (params.get('search') ?? '').trim().toLowerCase();
    const from = params.get('from'); const to = params.get('to');
    const filtered = visible.filter((entry) => (!params.get('unit') || entry.unitId === params.get('unit')) && (!params.get('action') || entry.action === params.get('action')) && (!params.get('result') || entry.result === params.get('result')) && (!from || Date.parse(entry.at) >= Date.parse(from)) && (!to || Date.parse(entry.at) <= Date.parse(to)) && (!search || `${entry.actorName} ${entry.targetName} ${entry.action}`.toLowerCase().includes(search)));
  const order = params.get('sort'); if (order === 'asc' || order === 'desc') filtered.sort((a,b) => (order === 'asc' ? 1 : -1) * a.at.localeCompare(b.at));
    const requested = Number(params.get('page') ?? '1'); const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
    const pageSize = 25;
    // Tương thích các client cũ; trang audit hiện tại luôn yêu cầu trang cụ thể.
    const entries = params.has('page') ? filtered.slice((page - 1) * pageSize, page * pageSize) : filtered;
    return jsonResponse({ entries, total: filtered.length, page, pageSize, actions });
  });
})];
