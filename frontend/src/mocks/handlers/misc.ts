/**
 * Handler bổ trợ: tìm nhanh cho Command Palette (Ctrl/Cmd+K) — thiết bị, media.
 * (Phiên chờ ghép có handler riêng ở pairing.ts; lịch phát sẽ nối vào ở GĐ3.)
 */
import { http } from 'msw';
import { getDb, withAuth } from '../db';
import { delay, jsonResponse } from '../lib/delay';
import { canAccessDevice, ctxReadableUnits } from './helpers';
import { deriveConnectionState } from '@/shared/lib/deviceStatus';
import { formatBytes } from '@/shared/lib/format';
import { describeScheduleShort } from '@/shared/schedule-engine';

export const miscHandlers = [
  http.get('*/api/v1/search', async ({ request }) => {
    await delay(140);
    return withAuth(request, (ctx) => {
      const url = new URL(request.url);
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const db = getDb();
      if (q.length < 2) return jsonResponse({ devices: [], media: [], schedules: [] });
      const now = Date.now();
      const devices = db.devices
        .filter((d) => canAccessDevice(ctx, d.id, d.unitId))
        .filter((d) => d.name.toLowerCase().includes(q) || d.hardwareId.toLowerCase().includes(q) || d.ipAddress.includes(q))
        .slice(0, 5)
        .map((d) => ({
          id: d.id,
          name: d.name,
          sub: `${d.ipAddress} · ${deriveConnectionState(d.lastSeen, now) === 'ONLINE' ? 'Trực tuyến' : 'Mất kết nối'}`,
        }));
      const readable = ctxReadableUnits(ctx);
      const media = db.media
        .filter((m) => readable.has(m.unitId))
        .filter((m) => m.name.toLowerCase().includes(q))
        .slice(0, 5)
        .map((m) => ({ id: m.id, name: m.name, sub: `${m.type === 'VIDEO' ? 'Video' : 'Ảnh'} · ${formatBytes(m.sizeBytes)}` }));
      const schedules = db.schedules
        .filter((sc) => readable.has(sc.unitId))
        .filter((sc) => sc.title.toLowerCase().includes(q))
        .slice(0, 5)
        .map((sc) => ({
          id: sc.id,
          name: sc.title,
          sub: `${describeScheduleShort(sc)}${sc.enabled ? '' : ' · Đang tắt'}${sc.scope === 'unit' ? ' · Cả đơn vị' : ' · Thiết bị riêng'}`,
        }));
      return jsonResponse({ devices, media, schedules });
    });
  }),
];
