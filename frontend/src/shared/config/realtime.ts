/**
 * HẰNG SỐ THỜI GIAN THỰC — một nơi cấu hình duy nhất (SRS mục 5.2, BE-06).
 * Heartbeat 15 giây (dải 15–30 giây), đánh dấu Offline sau 35 giây kể từ last_seen,
 * Web kiểm tra ít nhất mỗi 5 giây → tổng thời gian tới lúc giao diện đổi ≤ 40 giây (BE-06).
 * Dùng chung cho cả bộ mô phỏng (mocks/simulator) lẫn chu kỳ refetch của client.
 */
export const HEARTBEAT_MIN_MS = 15_000;
export const HEARTBEAT_MAX_MS = 30_000;
/** Ngưỡng mất liên lạc kể từ last_seen (mục 5.2 đề xuất 35 giây). */
export const OFFLINE_AFTER_MS = 35_000;
/** Chu kỳ quét của Web (≤ 5 giây để đạt SLA 40 giây). */
export const DEVICE_SCAN_INTERVAL_MS = 5_000;
/** SLA BE-06: Web báo Offline trong tối đa 40 giây — dùng cho chú thích/tài liệu và kiểm thử. */
export const OFFLINE_SLA_MS = 40_000;

/** Hiệu lực mã ghép 6 số (mục 2.1). */
export const PAIRING_TTL_MS = 5 * 60_000;

/** Số worker FFmpeg tối đa chạy chuyển mã đồng thời (mục 5.2 — ví dụ 2–4 theo CPU). */
export const FFMPEG_WORKERS = 2;

/** Thời gian xử lý mô phỏng cho một tác vụ chuyển mã (video lâu hơn ảnh). */
export const MEDIA_JOB_VIDEO_MIN_MS = 2_600;
export const MEDIA_JOB_VIDEO_MAX_MS = 5_200;
export const MEDIA_JOB_IMAGE_MIN_MS = 900;
export const MEDIA_JOB_IMAGE_MAX_MS = 1_800;

/** Ngưỡng cảnh báo "Sắp hết hạn" cho media (VH-04). */
export const EXPIRY_SOON_MS = 24 * 60 * 60 * 1000;
