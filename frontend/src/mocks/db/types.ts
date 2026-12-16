/** Kiểu dữ liệu của CSDL giả lập trong bộ nhớ (chỉ dùng phía mock). */
import type { AuthUser, Role } from '@/shared/auth/permissions';
import type {
  AuditEntry,
  Device,
  DeviceEvent,
  Incident,
  MediaFile,
  MediaUsagePlace,
  PairingSession,
  ScheduleSlot,
  Unit,
  UserAccount,
} from '@/shared/types/domain';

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

/** Tác vụ chuyển mã mô phỏng trong hàng đợi FFmpeg (BE-08, mục 5.2 — giới hạn FFMPEG_WORKERS). */
export interface MediaJob {
  mediaId: string;
  state: 'PENDING' | 'PROCESSING';
  progress: number; // 0–100
  startedAt: number | null;
  durationMs: number;
  willFail: boolean;
  failReason: 'CORRUPT_FILE' | 'EMPTY_FILE' | 'TRANSCODE_FAILED' | null;
}

/** Trạng thái "mạng" mô phỏng của Box (chỉ phía mock — dùng cho NT-04). */
export interface SimDeviceState {
  networkUp: boolean;
  nextHeartbeatAt: number;
  /** Khi thiết bị đã bị thu hồi: mốc thời điểm Box liên lạc lại (token bị từ chối → quay về hàng chờ ghép). */
  revokedContactAt?: number;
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
  /* --- GĐ2 --- */
  media: MediaFile[];
  mediaJobs: Map<string, MediaJob>;
  mediaUsage: Map<string, MediaUsagePlace[]>;
  incidents: Incident[];
  deviceEvents: DeviceEvent[];
  schedules: ScheduleSlot[];
  sim: Map<string, SimDeviceState>;
}

/** Phiên ghép có thêm cờ mô phỏng lỗi cấp token lần đầu (chỉ mock). */
export interface MockPairingSession extends PairingSession {
  simulateTokenFailOnce?: boolean;
  tokenFailedCount?: number;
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
