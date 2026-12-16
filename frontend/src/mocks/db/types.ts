/** Kiểu dữ liệu của CSDL giả lập trong bộ nhớ (chỉ dùng phía mock). */
import type { AuthUser, Role } from '@/shared/auth/permissions';
import type { AuditEntry, Device, PairingSession, Unit, UserAccount } from '@/shared/types/domain';

export interface MockUser extends UserAccount {
  /** Mật khẩu demo lưu dạng rõ trong mock — KHÔNG phải mật khẩu thật (chỉ phục vụ demo). */
  password: string;
}

export interface MockAuthSession {
  accessToken: string;
  refreshToken: string;
  userId: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
  revoked: boolean;
}

export interface MockCaptcha {
  id: string;
  answer: string;
  question: string;
  expiresAt: number;
  used: boolean;
}

/** Bộ đếm giới hạn đăng nhập theo tài khoản (BE-03). */
export interface LoginAttemptState {
  failures: number;
  firstFailureAt: number;
  blockedUntil: number;
  /** Dấu thời gian các request gần nhất để mô phỏng sliding window 5 req/giây. */
  recentRequests: number[];
}

export interface MockDbShape {
  units: Unit[];
  users: MockUser[];
  devices: Device[];
  pairingSessions: PairingSession[];
  auditLog: AuditEntry[];
  sessions: Map<string, MockAuthSession>;
  captchas: Map<string, MockCaptcha>;
  loginAttempts: Map<string, LoginAttemptState>;
}

export function toAuthUser(u: MockUser): AuthUser {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    role: u.role,
    unitId: u.unitId,
    isActive: u.isActive,
    scopeGrants: u.scopeGrants,
    assignedDeviceIds: u.assignedDeviceIds,
    fullUnitAccess: u.fullUnitAccess,
  };
}

export function roleLabel(role: Role): string {
  return role === 'SUPER_ADMIN' ? 'Quản trị hệ thống' : role === 'UNIT_ADMIN' ? 'Quản trị đơn vị' : 'Vận hành viên';
}
