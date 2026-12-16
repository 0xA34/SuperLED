import { isDownloadWindow } from '@/features/download-policy/logic/policy';
/**
 * MSW handlers — Thiết bị (FE-02, BE-06, mục 2.1, 3.1, 5.2).
 * Trạng thái Online/Offline được tính lại từ `lastSeen` ngay lúc trả lời (ngưỡng 35 giây — OFFLINE_AFTER_MS),
 * nên giảm bất kỳ chu kỳ poll nào ≤ 5 giây đều cho tổng thời gian báo Offline ≤ 40 giây (SLA BE-06).
 */
import { http } from 'msw';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { delay, errorResponse, jsonResponse } from '../lib/delay';
import { canAccessDevice, chaosGuard, requirePermission, requireWritableUnit, type ServerCtx } from './helpers';
import { deriveConnectionState } from '@/shared/lib/deviceStatus';
import type { Device } from '@/shared/types/domain';
import { isDeviceNetworkUp, setDeviceNetwork } from '../simulator/deviceSimulator';

function publicDevice(d: Device, now: number): Device & { simNetworkUp?: boolean; waitingDownloadWindow?: boolean } {
  // Máy chủ luôn tính lại trạng thái kết nối từ last_seen — nguồn sự thật duy nhất.
  const isOnline = deriveConnectionState(d.lastSeen, now) === 'ONLINE' && !d.isRevoked;
  const db = getDb(); const unit = db.units.find((u) => u.id === d.unitId); const policy = db.downloadPolicies.find((p) => p.unitId === d.unitId);
  const waitingDownloadWindow = !!(unit?.features.downloadPolicy && policy && isDeviceNetworkUp(d.id) && db.deliveryJobs.some((j) => j.deviceId === d.id && j.phase === 'RECEIVE') && !isDownloadWindow(policy, now, unit.timezone));
  return { ...d, isOnline, simNetworkUp: isDeviceNetworkUp(d.id), waitingDownloadWindow };
}

function visibleDevices(ctx: ServerCtx): Device[] {
  const db = getDb();
  return db.devices.filter((d) => canAccessDevice(ctx, d.id, d.unitId));
}

export const deviceHandlers = [
  /** Danh sách thiết bị trong phạm vi đọc; Operator chỉ thấy thiết bị được giao. */
  http.get('*/api/v1/devices', async ({ request }) => {
    await delay(220);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const now = Date.now();
      return jsonResponse({ devices: visibleDevices(ctx).map((d) => publicDevice(d, now)) });
    });
  }),

  /** Chi tiết một thiết bị — ngoài phạm vi trả 404 (NT-06). */
  http.get('*/api/v1/devices/:deviceId', async ({ request, params }) => {
    await delay(180);
    return withAuth(request, (ctx) => {
      const device = getDb().devices.find((d) => d.id === String(params.deviceId));
      if (!device || !canAccessDevice(ctx, device.id, device.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy thiết bị trong phạm vi của bạn.');
      }
      return jsonResponse({ device: publicDevice(device, Date.now()) });
    });
  }),

  /** Nhật ký sự kiện gần nhất của thiết bị (tab "Nhật ký"). */
  http.get('*/api/v1/devices/:deviceId/events', async ({ request, params }) => {
    await delay(160);
    return withAuth(request, (ctx) => {
      const db = getDb();
      const device = db.devices.find((d) => d.id === String(params.deviceId));
      if (!device || !canAccessDevice(ctx, device.id, device.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy thiết bị trong phạm vi của bạn.');
      }
      const events = db.deviceEvents
        .filter((e) => e.deviceId === device.id)
        .slice()
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
        .slice(0, 60);
      return jsonResponse({ events });
    });
  }),

  /**
   * Thu hồi thiết bị (BE-06, SRS 3.1): có hiệu lực tại máy chủ ngay; thiết bị vẫn nằm trong danh sách
   * kèm trạng thái "Chờ thiết bị xác nhận" cho tới khi Box liên lạc lại (bộ mô phỏng sẽ đưa Box về hàng chờ ghép).
   */
  http.post('*/api/v1/devices/:deviceId/revoke', async ({ request, params }) => {
    await delay(320);
    return withAuth(request, (ctx) => {
      const denied = requirePermission(ctx, 'devices.revoke');
      if (denied) return denied;
      const db = getDb();
      const device = db.devices.find((d) => d.id === String(params.deviceId));
      if (!device || !canAccessDevice(ctx, device.id, device.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy thiết bị trong phạm vi của bạn.');
      }
      const scopeDenied = requireWritableUnit(ctx, device.unitId);
      if (scopeDenied) return scopeDenied;
      if (device.isRevoked) {
        return errorResponse(409, 'ALREADY_REVOKED', 'Thiết bị đã bị thu hồi trước đó và đang chờ xác nhận từ Box.');
      }
      const now = new Date().toISOString();
      device.isRevoked = true;
      device.revokedAt = now;
      // Box liên lạc lại sau ~7 giây (mô phỏng) → bộ giả lập đưa thiết bị về hàng chờ ghép (NT-04).
      const simState = db.sim.get(device.id);
      if (simState) simState.revokedContactAt = Date.now() + 7_000;
      db.deviceEvents.unshift({ id: nextId('ev'), deviceId: device.id, at: now, type: 'REVOKED', message: `Thu hồi bởi ${ctx.user.fullName}` });
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: device.unitId, action: 'DEVICE_REVOKED', targetType: 'DEVICE', targetId: device.id, targetName: device.name, result: 'SUCCESS' });
      return jsonResponse({ device: publicDevice(device, Date.now()) });
    });
  }),

  /**
   * [MOCK ONLY] Bật/tắt "mạng" của Box để diễn NT-04 (rút mạng sau heartbeat → Web báo Offline ≤ 40 giây).
   * Không tồn tại ở backend thật — bộ mô phỏng trong mocks/simulator.
   */
  http.post('*/api/v1/devices/:deviceId/sim/network', async ({ request, params }) => {
    await delay(120);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'devices.edit');
      if (denied) return denied;
      const device = getDb().devices.find((d) => d.id === String(params.deviceId));
      if (!device || !canAccessDevice(ctx, device.id, device.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy thiết bị.');
      }
      const body = (await request.json().catch(() => ({}))) as { up?: boolean };
      const up = body.up !== false;
      setDeviceNetwork(device.id, up);
      return jsonResponse({ networkUp: up });
    });
  }),
];
