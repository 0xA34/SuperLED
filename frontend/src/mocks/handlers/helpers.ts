/**
 * Kiểm tra quyền + phạm vi ở phía "server" mock (mục 2.2, NT-06: A không đọc được dữ liệu của B).
 * Mọi handler phải gọi các helper này thay vì chỉ dựa vào việc UI ẩn nút.
 */
import { toAuthUser, type MockUser } from '../db/types';
import { getDb } from '../db';
import { errorResponse, randomFailure } from '../lib/delay';
import { hasPermission, type Permission, type Role } from '@/shared/auth/permissions';
import { readableUnitIds, writableUnitIds } from '@/shared/lib/scope';

export interface ServerCtx {
  user: MockUser;
  role: Role;
}

export function ctxReadableUnits(ctx: ServerCtx): Set<string> {
  return readableUnitIds(toAuthUser(ctx.user), getDb().units);
}

export function ctxWritableUnits(ctx: ServerCtx): Set<string> {
  return writableUnitIds(toAuthUser(ctx.user), getDb().units);
}

/** 403 nếu vai trò không có quyền (dùng ở đầu mọi handler ghi). */
export function requirePermission(ctx: ServerCtx, permission: Permission): Response | null {
  if (!hasPermission(ctx.role, permission)) {
    return errorResponse(403, 'FORBIDDEN', 'Vai trò hiện tại không có quyền thực hiện thao tác này.');
  }
  return null;
}

/** 403 nếu đơn vị nằm ngoài phạm vi ghi của tài khoản. */
export function requireWritableUnit(ctx: ServerCtx, unitId: string): Response | null {
  if (!ctxWritableUnits(ctx).has(unitId)) {
    return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị nằm ngoài phạm vi được cấp của tài khoản.');
  }
  return null;
}

/** 404 nếu đơn vị nằm ngoài phạm vi đọc (không tiết lộ tài nguyên có tồn tại hay không — NT-06). */
export function requireReadableUnit(ctx: ServerCtx, unitId: string): Response | null {
  if (!ctxReadableUnits(ctx).has(unitId)) {
    return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy dữ liệu trong phạm vi của bạn.');
  }
  return null;
}

/** Operator chỉ đọc/điều khiển thiết bị được giao (mục 2.2). */
export function canAccessDevice(ctx: ServerCtx, deviceId: string, unitId: string): boolean {
  if (!ctxReadableUnits(ctx).has(unitId)) return false;
  if (ctx.role === 'OPERATOR') return ctx.user.assignedDeviceIds.includes(deviceId);
  return true;
}

/** Chaos mode (localStorage `led-mock-chaos` = '1'): trả 503 ngẫu nhiên để thử trạng thái lỗi của UI. */
export function chaosGuard(): Response | null {
  if (randomFailure(0.35)) {
    return errorResponse(503, 'SERVICE_UNAVAILABLE', 'Máy chủ mô phỏng đang quá tải (chế độ chaos đang bật).');
  }
  return null;
}
