/**
 * Kiểu dữ liệu miền dùng chung giữa các feature (đối chiếu Phụ lục A và mục 4 SRS v1.2).
 * Mỗi feature có `types.ts` riêng với Zod schema; các kiểu ở đây là kiểu "lõi" được tham chiếu chéo
 * (đơn vị, người dùng, thiết bị, tính năng) để tránh import vòng giữa các feature.
 */
import type { Role, ScopeGrant } from '@/shared/auth/permissions';
import type { ScheduleRule } from '@/shared/schedule-engine';

export type FeatureKey =
  | 'reports' // VH-03 báo cáo lượt phát
  | 'contentExpiry' // VH-04 hạn sử dụng nội dung
  | 'announcements' // VH-05 thông báo tức thời
  | 'approvalWorkflow' // VH-06 quy trình duyệt
  | 'downloadPolicy'; // VH-07 giới hạn băng thông

export const FEATURE_KEYS: readonly FeatureKey[] = [
  'reports',
  'contentExpiry',
  'announcements',
  'approvalWorkflow',
  'downloadPolicy',
];

export type UnitFeatures = Record<FeatureKey, boolean>;

export const DEFAULT_UNIT_FEATURES: UnitFeatures = {
  reports: false,
  contentExpiry: false,
  announcements: false,
  approvalWorkflow: false,
  downloadPolicy: false,
};

export interface Unit {
  id: string;
  parentId: string | null;
  name: string;
  code: string;
  /** Múi giờ IANA của đơn vị, mặc định Asia/Ho_Chi_Minh (mục 2.3). */
  timezone: string;
  features: UnitFeatures;
  createdAt: string;
}

export interface Device {
  id: string;
  unitId: string;
  hardwareId: string;
  name: string;
  model: string;
  ipAddress: string;
  androidSdk: string;
  screenResolution: string;
  /** Từ chối token khi thu hồi (BE-06). Thiết bị bị thu hồi vẫn nằm trong danh sách kèm trạng thái
   *  "Chờ thiết bị xác nhận" cho tới khi Box liên lạc lại (SRS 3.1). */
  isRevoked: boolean;
  revokedAt: string | null;
  /** Trạng thái kết nối suy ra từ last_seen (heartbeat 15–30 giây, mất liên lạc sau 35 giây — mục 5.2). */
  isOnline: boolean;
  lastSeen: string | null;
  /** Trạng thái tại thời điểm báo cáo cuối (giữ nguyên khi offline — mục 3.1). */
  releaseDeliveredVersion: number | null;
  releaseReceivedVersion: number | null;
  releaseActiveVersion: number | null;
  lastError: DeviceError | null;
  freeBytes: number | null;
  totalBytes: number | null;
  currentPlayback: CurrentPlayback | null;
  /** Mã phiên ghép gần nhất (chỉ dùng nội bộ mock, không trả về list). */
  unitPathLabel?: string;
  createdAt: string;
}

export interface DeviceError {
  code: 'DOWNLOAD_FAILED' | 'CHECKSUM_MISMATCH' | 'INSUFFICIENT_STORAGE' | 'PLAYBACK_ERROR' | 'TOKEN_REJECTED';
  message: string;
  at: string;
  version?: number | null;
}

export interface CurrentPlayback {
  contentName: string;
  playlistName: string;
  /** 'schedule' | 'announcement' | 'default' | 'idle' */
  source: 'schedule' | 'announcement' | 'default' | 'idle';
  /** Phiên bản lịch Box đang dùng (null = chưa có bản phát hành). */
  version: number | null;
  reportedAt: string;
}

export interface PairingSession {
  id: string;
  code: string; // 6 chữ số — chỉ dùng phía server để đối chiếu, KHÔNG trả trong danh sách chờ
  deviceName: string;
  hardwareId: string;
  ipAddress: string;
  androidSdk: string;
  screenResolution: string;
  freeBytes: number;
  createdAt: string;
  expiresAt: string; // hiệu lực 5 phút (2.1)
  usedAt: string | null;
  status: 'PENDING' | 'USED' | 'EXPIRED' | 'REVOKED';
}

/** Thông tin phiên chờ hiển thị trên web — đã ẩn mã. */
export type PendingPairingInfo = Omit<PairingSession, 'code'>;

export interface UserAccount {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  unitId: string;
  isActive: boolean;
  scopeGrants: ScopeGrant[];
  assignedDeviceIds: string[];
  fullUnitAccess: boolean;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorType: 'USER' | 'DEVICE' | 'SYSTEM';
  actorId: string;
  actorName: string;
  unitId: string;
  action: string;
  targetType: string;
  targetId: string;
  targetName: string;
  result: 'SUCCESS' | 'FAILURE' | 'DENIED';
  detail?: string;
  /** Không bao giờ chứa mật khẩu/token (BE-10). */
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/* ------------------------------------------------------------------ */
/* Thiết bị — nhật ký sự kiện (tab "Nhật ký" của Drawer chi tiết)      */
/* ------------------------------------------------------------------ */

export type DeviceEventType = 'HEARTBEAT' | 'ONLINE' | 'OFFLINE' | 'SYNC_OK' | 'SYNC_FAIL' | 'REVOKED' | 'PAIRED' | 'PLAYBACK';

export interface DeviceEvent {
  id: string;
  deviceId: string;
  at: string;
  type: DeviceEventType;
  message?: string;
  version?: number | null;
}

/* ------------------------------------------------------------------ */
/* Cảnh báo sự cố (VH-01) — GĐ2 chỉ đọc danh sách đang mở trên Dashboard */
/* ------------------------------------------------------------------ */

export type IncidentType = 'DISCONNECTED' | 'MISSING_CONTENT';

export interface Incident {
  id: string;
  type: IncidentType;
  unitId: string;
  deviceId: string;
  deviceName: string;
  /** Tên chi nhánh/đơn vị chứa Box. */
  branchName: string;
  startedAt: string;
  lastReportAt: string | null;
  status: 'OPEN' | 'RESOLVED';
  detail: string;
}

/* ------------------------------------------------------------------ */
/* Kho media (Phụ lục A bảng 4; mục 4 "Kho media")                     */
/* ------------------------------------------------------------------ */

export type MediaType = 'VIDEO' | 'IMAGE';
export type MediaStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export interface MediaOutput {
  id: string;
  /** Cấu hình màn hình đích của bản xuất (BE-08). */
  profileName: string;
  width: number;
  height: number;
  sizeBytes: number;
  checksumSha256: string;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
  path: string;
}

export interface ExpiryWindow {
  /** ISO UTC — đổi từ giờ tường theo múi giờ đơn vị sở hữu (VH-04). */
  startAt: string | null;
  endAt: string | null;
}

export interface MediaUsagePlace {
  kind: 'PLAYLIST' | 'RELEASE';
  id: string;
  name: string;
  /** Với RELEASE: bản đã phát hành còn hiệu lực hay chỉ là bản nháp. */
  effective: boolean;
}

export interface MediaFile {
  id: string;
  unitId: string;
  name: string;
  type: MediaType;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  folder: string | null;
  tags: string[];
  status: MediaStatus;
  failureReason?: string | null;
  checksumSha256: string;
  uploadedBy: string;
  uploadedAt: string;
  readyAt?: string | null;
  /** Ảnh đại diện mô phỏng: số nguyên sinh gradient ổn định theo tệp. */
  thumbSeed: number;
  outputs: MediaOutput[];
  expiry: ExpiryWindow | null;
}

/* ------------------------------------------------------------------ */
/* GĐ3 — Playlist, Lịch phát, Phát hành & phiên bản (BE-09, FE-04, VH-06) */
/* ------------------------------------------------------------------ */

export type SchedulePriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type ScheduleScope = 'device' | 'unit';

/**
 * Lịch phát (BE-09): khung giờ áp cho một thiết bị hoặc cả đơn vị.
 * Khung [startMin, endMin); endMin <= startMin = qua đêm — thứ/ngày xét theo LÚC BẮT ĐẦU (SRS 2.3).
 * startMin = endMin bị từ chối (validateSchedule).
 */
export interface Schedule {
  campaign?: string | null;
  id: string;
  unitId: string;
  title: string;
  scope: ScheduleScope;
  /** Bắt buộc khi scope = 'device'; phải cùng đơn vị. Lịch đơn vị có deviceId = null. */
  deviceId: string | null;
  priority: SchedulePriority;
  /** Thứ ISO 1..7 (T2..CN); rỗng = mọi ngày. */
  days: number[];
  /** Khoảng ngày (YYYY-MM-DD theo tz đơn vị), gồm cả hai đầu. null = không giới hạn. */
  startDate: string | null;
  endDate: string | null;
  startMin: number;
  endMin: number;
  playlistId: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Một mục trong playlist; `position` duy nhất trong playlist (ràng buộc mục 4). */
export interface PlaylistItem {
  id: string;
  mediaId: string;
  position: number;
  /** Thời lượng ảnh (giây) — chỉ ảnh, luôn > 0. Video dùng durationSec của media. */
  imageDurationSec: number | null;
}

export interface Playlist {
  id: string;
  unitId: string;
  name: string;
  description: string | null;
  items: PlaylistItem[];
  createdAt: string;
  updatedAt: string;
}

/** Nội dung mặc định của đơn vị (SRS 2.3) — dùng khi không có lịch hiệu lực. */
export interface UnitDefaultContent {
  playlistId: string | null;
  text: string | null;
  updatedAt: string;
}

/* ---- Phát hành, phiên bản, so sánh, duyệt (VH-06) ---- */

/** Một tệp trong danh mục file của bản phát hành — kích thước + SHA-256 của BẢN THỰC PHÁT + mốc hạn tuyệt đối. */
export interface ReleaseFileEntry {
  mediaId: string;
  name: string;
  type: MediaType;
  sizeBytes: number;
  sha256: string;
  /** Mốc hạn tuyệt đối (ISO UTC) — null = không giới hạn. */
  expiryEndAt: string | null;
  expiryStartAt: string | null;
}

export interface ReleasePlaylistItemSnapshot {
  mediaId: string;
  name: string;
  type: MediaType;
  position: number;
  imageDurationSec: number | null;
  durationSec: number;
}

export interface ReleasePlaylistSnapshot {
  id: string;
  name: string;
  items: ReleasePlaylistItemSnapshot[];
}

/** Ảnh chụp bất biến của một bản phát hành (mục 4 "Phiên bản phát hành"). */
export interface ReleaseSnapshot {
  unitId: string;
  timezone: string;
  defaultContent: { playlistId: string | null; text: string | null };
  /** Bản sao lịch áp cho đơn vị tại thời điểm phát hành (chỉ trường nghiệp vụ, không có mốc tạo/sửa). */
  schedules: ScheduleRule[];
  /** Bản sao các playlist được tham chiếu (lịch + mặc định). */
  playlists: ReleasePlaylistSnapshot[];
  files: ReleaseFileEntry[];
  /** Box đích nhận bản này (thiết bị chưa thu hồi của đơn vị) — kèm tên để hiển thị so sánh. */
  targetDevices: { id: string; name: string }[];
}

export interface ReleaseDelivery {
  deviceId: string;
  deviceName: string;
  /** Số phiên bản của RIÊNG Box này (tăng riêng từng Box — SRS 3.2). */
  version: number;
  deliveredAt: string;
}

export interface ReleaseRecord {
  id: string;
  unitId: string;
  publishedAt: string;
  publishedById: string;
  publishedByName: string;
  approvedByName: string | null;
  hash: string;
  snapshot: ReleaseSnapshot;
  deliveries: ReleaseDelivery[];
}

export type ReleaseDraftStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'PUBLISHED';

/** Trạng thái bản nháp/trình duyệt của một đơn vị (nội dung nháp = lịch + playlist + mặc định đang sống). */
export interface ReleaseDraftState {
  unitId: string;
  status: ReleaseDraftStatus;
  authorId: string;
  authorName: string;
  updatedAt: string;
  submittedAt: string | null;
  submittedHash: string | null;
  submittedDeviceIds: string[];
  approvedAt: string | null;
  approvedById: string | null;
  approvedByName: string | null;
  approvedHash: string | null;
  /** Phạm vi thiết bị tại thời điểm duyệt — so lại lúc phát hành (lệch → 409). */
  approvedDeviceIds: string[];
  rejectedAt: string | null;
  rejectedByName: string | null;
  rejectReason: string | null;
  /** Bản đã phát hành gần nhất của đơn vị (null = chưa từng phát hành). */
  lastReleaseId: string | null;
  lastPublishedAt: string | null;
}
