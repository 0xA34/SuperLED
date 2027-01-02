/** Kiểu dữ liệu đầu vào/đầu ra của engine chọn nội dung (hàm thuần, dùng chung Web + Dashboard). */

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

export const PRIORITY_RANK: Record<Priority, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };

/** Lịch phát: một khung giờ áp cho một thiết bị, một nhóm hoặc cả đơn vị. */
export interface ScheduleRule {
  campaign?: string | null;
  id: string;
  unitId: string;
  /** Phạm vi áp dụng của lịch. */
  scope: 'device' | 'unit' | 'group';
  groupId?: string;
  groupDeviceIds?: string[];
  /** Bắt buộc khi scope = 'device'; phải cùng đơn vị. */
  deviceId?: string | null;
  title: string;
  priority: Priority;
  /** Thứ ISO 1..7 (T2..CN). Rỗng = mọi ngày. */
  days: number[];
  /** Khoảng ngày áp dụng (YYYY-MM-DD, theo tz đơn vị), gồm cả hai đầu. null = vô hạn. */
  startDate: string | null;
  endDate: string | null;
  /** Phút trong ngày 0..1439. Khung [startMin, endMin); nếu endMin <= startMin là qua đêm. */
  startMin: number;
  endMin: number;
  /** Playlist phát khi lịch thắng. */
  playlistId: string;
  /** Tắt lịch mà không xóa. */
  enabled: boolean;
}

/** Playlist: danh sách media theo thứ tự + thời lượng ảnh. */
export interface PlaylistRef {
  id: string;
  unitId: string;
  name: string;
  items: PlaylistItem[];
}

export interface PlaylistItem {
  mediaId: string;
  /** Thời lượng hiển thị (giây) cho ảnh; video lấy theo durationSec của media. */
  imageDurationSec?: number;
  media: {
    id: string;
    name: string;
    type: 'VIDEO' | 'IMAGE';
    durationSec: number;
    status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
    /** ISO — đã hết hạn theo thời điểm xét (endAt <= at). */
    expiryEndAt?: string | null;
    /** ISO — chưa tới hạn bắt đầu (at < startAt) → chưa được phát. */
    expiryStartAt?: string | null;
  };
}

/** Thiết bị trong ngữ cảnh tính toán. */
export interface DeviceRef {
  id: string;
  unitId: string;
  name: string;
  /** Thu hồi liên lạc / ngừng dùng — không phát nội dung nữa. */
  revoked?: boolean;
}

/** Thông báo/khẩn cấp — hiển thị đè khi còn hạn. */
export interface AnnouncementRef {
  id: string;
  unitId: string;
  title: string;
  /** Danh sách thiết bị đích; rỗng = cả đơn vị. */
  deviceIds?: string[];
  startAt: string;
  endAt: string;
  active: boolean;
}

/** Mẫu kiểm tra tín hiệu — ưu tiên cao nhất [tùy chọn, có thể không có]. */
export interface TestPatternRef {
  id: string;
  unitId: string;
  deviceIds?: string[];
  active: boolean;
}

/** Ngữ cảnh đơn vị + thời điểm để engine ra quyết định. */
export interface ResolveContext {
  /** Múi giờ IANA của đơn vị (mặc định Asia/Ho_Chi_Minh). */
  tz: string;
  unitId: string;
  device: DeviceRef;
  schedules: ScheduleRule[];
  playlists: PlaylistRef[];
  announcements?: AnnouncementRef[];
  testPatterns?: TestPatternRef[];
  /** Nội dung mặc định của đơn vị (hiển thị khi không có lịch). */
  defaultContent?: {
    playlistId?: string | null;
    text?: string | null;
  } | null;
  /** false khi đồng hồ thiết bị không tin cậy → trả nội dung chờ tích hợp. */
  clockTrusted?: boolean;
}

export type ResolveSource =
  | 'TEST_PATTERN'
  | 'ANNOUNCEMENT'
  | 'SCHEDULE'
  | 'DEFAULT'
  | 'PENDING_INTEGRATION'
  | 'NO_CONTENT';

/** Lý do có cấu trúc — dùng cho i18n và bảng "Nội dung tại thời điểm". */
export interface ResolveReason {
  source: ResolveSource;
  /** khóa i18n (vd `schedules.reason.schedule`) */
  key: string;
  /** tham số chèn vào khóa i18n */
  params?: Record<string, string | number>;
  /** id đối tượng thắng (lịch/thông báo/playlist…) */
  refId?: string;
  /** mô tả ngắn phục vụ bảng; i18n sẽ dịch lại theo key + params. */
  detail: string;
}

export interface ResolveResult {
  /** Nội dung sẽ phát. `kind: 'PLAYLIST'` kèm danh sách media; `TEXT` với mặc định/chờ tích hợp. */
  kind: 'PLAYLIST' | 'TEXT' | 'NONE';
  playlistId?: string;
  text?: string;
  /** Media thực sự phát (đã lọc hết hạn/không READY). */
  mediaIds: string[];
  /** Media bị bỏ qua vì hết hạn/chưa sẵn sàng (để cảnh báo). */
  skippedMediaIds: string[];
  reason: ResolveReason;
  /** Lịch thắng (nếu source = SCHEDULE). */
  scheduleId?: string;
}

/** Kết quả phát hiện xung đột: hai lịch cùng priority, cùng phạm vi, chồng giờ. */
export interface ConflictPair {
  aId: string;
  bId: string;
  unitId: string;
  scope: 'device' | 'unit' | 'group';
  deviceId?: string | null;
  priority: Priority;
  /** Mô tả ngắn để hiển thị (vd "T2 09:00–09:15"). */
  detail: string;
}

export interface ScheduleInput {
  groupId?: string;
  unitId: string;
  scope: 'device' | 'unit' | 'group';
  deviceId?: string | null;
  title: string;
  priority: Priority;
  days: number[];
  startDate: string | null;
  endDate: string | null;
  startMin: number;
  endMin: number;
  playlistId: string;
  enabled: boolean;
}

export type ValidationIssue =
  | { code: 'UNIT_REQUIRED'; key: string }
  | { code: 'SCOPE_DEVICE_REQUIRED'; key: string }
  | { code: 'TITLE_REQUIRED'; key: string }
  | { code: 'BAD_DAYS'; key: string }
  | { code: 'BAD_DATE_ORDER'; key: string }
  | { code: 'BAD_DATE_FORMAT'; key: string }
  | { code: 'BAD_TIME'; key: string }
  | { code: 'START_EQUALS_END'; key: string }
  | { code: 'PLAYLIST_REQUIRED'; key: string }
  | { code: 'BAD_PRIORITY'; key: string };

export interface ValidateResult {
  ok: boolean;
  issues: ValidationIssue[];
}
