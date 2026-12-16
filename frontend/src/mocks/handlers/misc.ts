/**
 * Handler bổ trợ: tìm nhanh cho Command Palette (Ctrl/Cmd+K) và đếm phiên chờ ghép.
 * Dữ liệu thiết bị/media/lịch sẽ được nối vào ở các giai đoạn tương ứng.
 */
import { http } from 'msw';
import { getDb, withAuth } from '../db';
import { delay, jsonResponse } from '../lib/delay';

export const miscHandlers = [
  /** Tìm thiết bị/media/lịch theo từ khóa — hiện phục vụ palette, lọc theo phạm vi đọc. */
  http.get('*/api/v1/search', async ({ request }) => {
    await delay(140);
    return withAuth(request, (ctx) => {
      const url = new URL(request.url);
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const db = getDb();
      if (q.length < 2) return jsonResponse({ devices: [], media: [], schedules: [] });
      const devices = db.devices
        .filter((d) => d.name.toLowerCase().includes(q) || d.hardwareId.toLowerCase().includes(q))
        .slice(0, 5)
        .map((d) => ({ id: d.id, name: d.name, sub: `${d.ipAddress} · ${d.isOnline ? 'Trực tuyến' : 'Mất kết nối'}` }));
      void ctx;
      return jsonResponse({ devices, media: [], schedules: [] });
    });
  }),

  /** Số phiên ghép đang chờ (không trả mã) — FE-02. */
  http.get('*/api/v1/pairing/pending', async ({ request }) => {
    await delay(100);
    return withAuth(request, () => {
      const db = getDb();
      const now = Date.now();
      const items = db.pairingSessions
        .filter((s) => s.status === 'PENDING' && Date.parse(s.expiresAt) > now)
        .map(({ code: _code, ...rest }) => rest);
      return jsonResponse({ items });
    });
  }),
];
