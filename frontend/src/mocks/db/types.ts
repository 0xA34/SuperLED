/** Kiểu dữ liệu của CSDL giả lập trong bộ nhớ (chỉ dùng phía mock). */
import type { AuthUser, Role } from '@/shared/auth/permissions';
import type {
  AuditEntry,
  Device,
  DeviceEvent,
  Incident,
  MediaFile,
  PairingSession,
  Playlist,
  ReleaseDraftState,
  ReleaseRecord,
  Schedule,
  Unit,
  UnitDefaultContent,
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

/** Tác vụ giao bản phát hành cho một Box (mô phỏng: nhận đủ file → kích hoạt — SRS 3.2). */
export interface DeliveryJob {
  releaseId: string;
  deviceId: string;
  version: number;
  phase: 'RECEIVE' | 'ACTIVATE';
  /** Mốc bắt đầu tải (ms) để tính tiến trình trên Web. */
  startedAt: number;
  /** Thời lượng một pha (ms). */
  durationMs: number;
  /** Kết thúc pha hiện tại. */
  nextAt: number;
  failWith: 'CHECKSUM_MISMATCH' | 'MISSING_FILE' | null;
  /** Thời điểm tạm dừng do mất mạng. */
  pausedAt?: number;
}

/** Trạng thái "mạng" mô phỏng của Box (chỉ phía mock — dùng cho NT-04, C4). */
export interface SimDeviceState {
  networkUp: boolean;
  nextHeartbeatAt: number;
  /** Khi thiết bị đã bị thu hồi: mốc thời điểm Box liên lạc lại (token bị từ chối → quay về hàng chờ ghép). */
  revokedContactAt?: number;
  /** Ca lỗi tải kế tiếp được mô phỏng (thiếu file / sai mã băm). */
  failNextDownload?: 'CHECKSUM_MISMATCH' | 'MISSING_FILE' | null;
  /** Phiên bản tải lỗi gần nhất — không tự thử lại cho tới khi Box có mạng trở lại. */
  failedVersion?: number | null;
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
  incidents: Incident[];
  deviceEvents: DeviceEvent[];
  sim: Map<string, SimDeviceState>;
  /* --- GĐ3 --- */
  playlists: Playlist[];
  schedules: Schedule[];
  contentDefaults: Map<string, UnitDefaultContent>;
  releases: ReleaseRecord[];
  draftStates: Map<string, ReleaseDraftState>;
  deliveryJobs: DeliveryJob[];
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
