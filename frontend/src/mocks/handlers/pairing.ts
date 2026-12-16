/**
 * MSW handlers — Ghép thiết bị (FE-02, BE-06, SRS mục 2.1, NT-03).
 * - Danh sách chờ KHÔNG bao giờ trả mã 6 số.
 * - Tra mã: kiểm tra tồn tại / hết hạn (5 phút) / đã dùng.
 * - Xác nhận: một giao dịch duy nhất — hai lần duyệt đồng thời chỉ tạo một liên kết (lần sau nhận 409).
 */
import { http } from 'msw';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { delay, errorResponse, jsonResponse } from '../lib/delay';
import { chaosGuard, requirePermission, requireWritableUnit } from './helpers';
import { sanitizeOtp } from '@/shared/lib/otp';
import type { MockPairingSession } from '../db/types';
import type { Device, PairingSession } from '@/shared/types/domain';

/** Ẩn mã: chỉ trả các trường an toàn cho danh sách chờ. */
function stripCode(s: MockPairingSession): Omit<PairingSession, 'code'> {
  const { code: _code, simulateTokenFailOnce: _sim, tokenFailedCount: _cnt, ...rest } = s;
  return rest;
}

/** Đồng bộ trạng thái hết hạn theo thời gian thực (không chờ job khác đánh dấu). */
function refreshExpiry(s: MockPairingSession): void {
  if (s.status === 'PENDING' && Date.parse(s.expiresAt) <= Date.now()) s.status = 'EXPIRED';
}

export const pairingHandlers = [
  /** Hàng chờ: chỉ các phiên PENDING còn hiệu lực — KHÔNG trả mã. */
  http.get('*/api/v1/pairing/pending', async ({ request }) => {
    await delay(160);
    return withAuth(request, (ctx) => {
      const denied = requirePermission(ctx, 'devices.pair');
      if (denied) return denied;
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const db = getDb();
      db.pairingSessions.forEach((s) => refreshExpiry(s as MockPairingSession));
      const items = db.pairingSessions
        .filter((s) => s.status === 'PENDING')
        .map((s) => stripCode(s as MockPairingSession));
      return jsonResponse({ items });
    });
  }),

  /** Tra phiên chờ theo mã 6 số (bước đối chiếu). */
  http.post('*/api/v1/pairing/lookup', async ({ request }) => {
    await delay(420);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'devices.pair');
      if (denied) return denied;
      const body = (await request.json().catch(() => ({}))) as { code?: string };
      const code = sanitizeOtp(body.code ?? '');
      const db = getDb();
      db.pairingSessions.forEach((s) => refreshExpiry(s as MockPairingSession));
      const session = db.pairingSessions.find((s) => s.code === code && code.length === 6);
      if (!session) {
        return errorResponse(404, 'PAIR_CODE_NOT_FOUND', 'Không tìm thấy phiên chờ khớp mã này.');
      }
      if (session.status === 'USED') {
        return errorResponse(409, 'PAIR_CODE_USED', 'Mã này đã được dùng để ghép trước đó.');
      }
      if (session.status === 'REVOKED') {
        return errorResponse(410, 'PAIR_SESSION_REVOKED', 'Phiên ghép đã bị đóng hoặc thu hồi trước khi xác nhận.');
      }
      if (session.status === 'EXPIRED') {
        return errorResponse(410, 'PAIR_CODE_EXPIRED', 'Mã đã hết hạn (quá 5 phút).');
      }
      return jsonResponse({ session: stripCode(session as MockPairingSession) });
    });
  }),

  /**
   * Xác nhận ghép (Bước 3, mục 2.1). Mã hóa thành một "giao dịch": kiểm tra lại trạng thái ngay lúc ghi.
   * Mô phỏng thêm: backend chưa cấp được device_token ở lần đầu với phiên `simulateTokenFailOnce` → 503, cho thử lại.
   */
  http.post('*/api/v1/pairing/confirm', async ({ request }) => {
    // Độ trễ dài để dễ tái hiện hai lần duyệt đồng thời (NT-03).
    await delay(650);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'devices.pair');
      if (denied) return denied;
      const body = (await request.json().catch(() => ({}))) as { sessionId?: string; unitId?: string };
      const db = getDb();
      const session = db.pairingSessions.find((s) => s.id === body.sessionId) as MockPairingSession | undefined;
      if (!session) return errorResponse(404, 'PAIR_SESSION_NOT_FOUND', 'Không tìm thấy phiên ghép.');
      refreshExpiry(session);
      if (session.status === 'USED') {
        return errorResponse(409, 'PAIR_ALREADY_CONFIRMED', 'Mã này vừa được xác nhận bởi một phiên khác. Chỉ một liên kết được tạo.');
      }
      if (session.status === 'EXPIRED') {
        return errorResponse(410, 'PAIR_CODE_EXPIRED', 'Mã đã hết hạn (quá 5 phút).');
      }
      if (session.status === 'REVOKED') {
        return errorResponse(410, 'PAIR_SESSION_REVOKED', 'Phiên ghép đã bị đóng hoặc thu hồi.');
      }
      const unitId = body.unitId ?? '';
      const unit = db.units.find((u) => u.id === unitId);
      if (!unit) return errorResponse(400, 'UNIT_REQUIRED', 'Vui lòng chọn đơn vị quản lý thiết bị.');
      const scopeDenied = requireWritableUnit(ctx, unitId);
      if (scopeDenied) return scopeDenied;

      // Mô phỏng: backend chưa cấp được token → thất bại lần đầu, phiên vẫn PENDING để thử lại.
      if (session.simulateTokenFailOnce && (session.tokenFailedCount ?? 0) === 0) {
        session.tokenFailedCount = 1;
        return errorResponse(503, 'DEVICE_TOKEN_ISSUE_FAILED', 'Backend chưa cấp được device_token qua WSS. Phiên chờ vẫn còn hiệu lực — hãy thử lại.');
      }

      // === Giao dịch xác nhận một lần ===
      const now = new Date().toISOString();
      session.status = 'USED';
      session.usedAt = now;
      const newDevice: Device = {
        id: nextId('dev'),
        unitId,
        hardwareId: session.hardwareId,
        name: session.deviceName,
        model: 'Android Box (mới ghép)',
        ipAddress: session.ipAddress,
        androidSdk: session.androidSdk,
        screenResolution: session.screenResolution,
        isRevoked: false,
        revokedAt: null,
        isOnline: true,
        lastSeen: now,
        releaseDeliveredVersion: null,
        releaseReceivedVersion: null,
        releaseActiveVersion: null,
        lastError: null,
        freeBytes: session.freeBytes,
        totalBytes: session.freeBytes + 8 * 1024 ** 3,
        currentPlayback: null,
        createdAt: now,
      };
      db.devices.push(newDevice);
      db.sim.set(newDevice.id, { networkUp: true, nextHeartbeatAt: Date.now() + 6_000 + Math.random() * 10_000 });
      db.deviceEvents.unshift({ id: nextId('ev'), deviceId: newDevice.id, at: now, type: 'PAIRED', message: `Ghép vào ${unit.name} bởi ${ctx.user.fullName}` });
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId, action: 'DEVICE_PAIRED', targetType: 'DEVICE', targetId: newDevice.id, targetName: newDevice.name, result: 'SUCCESS', detail: session.hardwareId });
      return jsonResponse({ device: newDevice, unitName: unit.name });
    });
  }),
];
