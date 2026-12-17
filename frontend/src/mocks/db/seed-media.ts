/**
 * Fixture kho media, sự cố, nhật ký thiết bị, lịch phát mô phỏng (GĐ2).
 * Dữ liệu minh họa — không phải dữ liệu nghiệp vụ thật của khách hàng nào.
 */
import type { DeviceEvent, Incident, MediaFile, MediaOutput } from '@/shared/types/domain';

const now = Date.now();
const iso = (offsetMs: number): string => new Date(now + offsetMs).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Băm ổn định (FNV-1a 32-bit) → chuỗi hex giả lập SHA-256 cho fixture. */
function fakeSha(seed: string): string {
  let h = 0x811c9dc5;
  const chunks: string[] = [];
  for (let round = 0; round < 4; round += 1) {
    h = 0x811c9dc5;
    for (const ch of `${seed}#${round}`) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    chunks.push(h.toString(16).padStart(8, '0'));
  }
  return chunks.join('') + '3fa9c2e1b7d45086';
}

function outputs(seed: string, video: boolean, sizeBytes: number): MediaOutput[] {
  const base: MediaOutput[] = [
    {
      id: `${seed}-o1`,
      profileName: 'Ngang Full HD (mặc định)',
      width: 1920,
      height: 1080,
      sizeBytes: Math.round(sizeBytes * (video ? 0.86 : 0.7)),
      checksumSha256: fakeSha(`${seed}-o1`),
      status: 'READY',
      path: `/media/derived/${seed}_1920x1080.${video ? 'mp4' : 'jpg'}`,
    },
  ];
  return base;
}

export function buildMedia(): MediaFile[] {
  return [
    {
      id: 'med-1', unitId: 'u-hcm', name: 'Giới thiệu Toàn Trung.mp4', type: 'VIDEO', mimeType: 'video/mp4',
      sizeBytes: 148_432_896, durationSec: 45, width: 1920, height: 1080, folder: 'Quảng cáo', tags: ['tổng quan', '2026'],
      status: 'READY', checksumSha256: fakeSha('med-1'), uploadedBy: 'Kỹ thuật Toàn Trung (demo)', uploadedAt: iso(-6 * DAY), readyAt: iso(-6 * DAY + 4 * MIN),
      thumbSeed: 11, outputs: outputs('med-1', true, 148_432_896), expiry: null,
    },
    {
      id: 'med-2', unitId: 'u-hcm', name: 'Giải pháp màn hình LED Toàn Trung.jpg', type: 'IMAGE', mimeType: 'image/jpeg',
      sizeBytes: 1_240_512, durationSec: 10, width: 1920, height: 1080, folder: 'Bản tin', tags: ['sự kiện'],
      status: 'READY', checksumSha256: fakeSha('med-2'), uploadedBy: 'Kỹ thuật Toàn Trung (demo)', uploadedAt: iso(-4 * DAY), readyAt: iso(-4 * DAY + 20_000),
      thumbSeed: 23, outputs: outputs('med-2', false, 1_240_512),
      expiry: { startAt: iso(-2 * DAY), endAt: iso(20 * HOUR) }, // sắp hết hạn (SOON)
    },
    {
      id: 'med-3', unitId: 'u-hcm', name: 'Màn hình LED Indoor Toàn Trung.png', type: 'IMAGE', mimeType: 'image/png',
      sizeBytes: 3_800_064, durationSec: 10, width: 3840, height: 1080, folder: 'Quảng cáo', tags: ['khai trương'],
      status: 'READY', checksumSha256: fakeSha('med-3'), uploadedBy: 'Quản lý Toàn Trung (demo)', uploadedAt: iso(-9 * DAY), readyAt: iso(-9 * DAY + 25_000),
      thumbSeed: 37, outputs: outputs('med-3', false, 3_800_064),
      expiry: { startAt: iso(-30 * DAY), endAt: iso(-3 * HOUR) }, // đã hết hạn (EXPIRED)
    },
    {
      id: 'med-4', unitId: 'u-hcm', name: 'Công nghệ LED GOB Toàn Trung.mp4', type: 'VIDEO', mimeType: 'video/mp4',
      sizeBytes: 96_468_992, durationSec: 32, width: 1920, height: 1080, folder: 'Thương hiệu', tags: ['thương hiệu'],
      status: 'PROCESSING', checksumSha256: fakeSha('med-4'), uploadedBy: 'Kỹ thuật Toàn Trung (demo)', uploadedAt: iso(-3 * MIN), readyAt: null,
      thumbSeed: 41, outputs: [], expiry: null,
    },
    {
      id: 'med-5', unitId: 'u-hcm', name: 'Toàn Trung - kiểm tra tệp lỗi.mp4', type: 'VIDEO', mimeType: 'video/mp4',
      sizeBytes: 52_428_800, durationSec: 0, width: 0, height: 0, folder: 'Quảng cáo', tags: [],
      status: 'FAILED', failureReason: 'CORRUPT_FILE', checksumSha256: fakeSha('med-5'), uploadedBy: 'Kỹ thuật Toàn Trung (demo)', uploadedAt: iso(-1 * DAY), readyAt: null,
      thumbSeed: 53, outputs: [], expiry: null,
    },
    {
      id: 'med-6', unitId: 'u-hcm-q1', name: 'Màn hình COB Toàn Trung.jpg', type: 'IMAGE', mimeType: 'image/jpeg',
      sizeBytes: 980_224, durationSec: 10, width: 3840, height: 1080, folder: 'Bản tin', tags: ['điều hành'],
      status: 'READY', checksumSha256: fakeSha('med-6'), uploadedBy: 'Vận hành showroom (demo)', uploadedAt: iso(-5 * DAY), readyAt: iso(-5 * DAY + 18_000),
      thumbSeed: 67, outputs: outputs('med-6', false, 980_224), expiry: null,
    },
    {
      id: 'med-7', unitId: 'u-hcm-q1', name: 'Trải nghiệm màn hình LED showroom.mov', type: 'VIDEO', mimeType: 'video/quicktime',
      sizeBytes: 211_812_352, durationSec: 58, width: 1920, height: 1080, folder: 'Bản tin', tags: ['showroom'],
      status: 'READY', checksumSha256: fakeSha('med-7'), uploadedBy: 'Vận hành showroom (demo)', uploadedAt: iso(-2 * DAY), readyAt: iso(-2 * DAY + 5 * MIN),
      thumbSeed: 71, outputs: outputs('med-7', true, 211_812_352),
      expiry: { startAt: iso(2 * DAY), endAt: iso(9 * DAY) }, // chưa hiệu lực (NOT_STARTED)
    },
    {
      id: 'med-8', unitId: 'u-hcm-q7', name: 'Dự án LED GOB Bình Vinh Sài Gòn.png', type: 'IMAGE', mimeType: 'image/png',
      sizeBytes: 2_097_152, durationSec: 10, width: 1920, height: 1080, folder: 'Dự án Bình Vinh', tags: ['LED GOB'],
      status: 'READY', checksumSha256: fakeSha('med-8'), uploadedBy: 'Quản lý Toàn Trung (demo)', uploadedAt: iso(-12 * DAY), readyAt: iso(-12 * DAY + 22_000),
      thumbSeed: 83, outputs: outputs('med-8', false, 2_097_152), expiry: null,
    },
    {
      id: 'med-9', unitId: 'u-hn', name: 'Dự án LED cong LOTTE MART.mp4', type: 'VIDEO', mimeType: 'video/mp4',
      sizeBytes: 88_080_384, durationSec: 30, width: 1920, height: 1080, folder: 'Thương hiệu', tags: ['thương hiệu'],
      status: 'READY', checksumSha256: fakeSha('med-9'), uploadedBy: 'Quản lý dự án Hà Nội (demo)', uploadedAt: iso(-8 * DAY), readyAt: iso(-8 * DAY + 4 * MIN),
      thumbSeed: 97, outputs: outputs('med-9', true, 88_080_384), expiry: null,
    },
    {
      id: 'med-10', unitId: 'u-hn', name: 'Giải pháp LED cong Toàn Trung.gif', type: 'IMAGE', mimeType: 'image/gif',
      sizeBytes: 4_325_376, durationSec: 10, width: 1920, height: 1080, folder: 'Dự án Hà Nội', tags: ['LED Rubik'],
      status: 'READY', checksumSha256: fakeSha('med-10'), uploadedBy: 'Quản lý dự án Hà Nội (demo)', uploadedAt: iso(-1 * DAY), readyAt: iso(-1 * DAY + 21_000),
      thumbSeed: 101, outputs: outputs('med-10', false, 4_325_376), expiry: null,
    },
    {
      id: 'med-11', unitId: 'u-hn-hk', name: 'Khối LED Rubik Fuji Mart.jpg', type: 'IMAGE', mimeType: 'image/jpeg',
      sizeBytes: 860_160, durationSec: 10, width: 1920, height: 1080, folder: 'Dự án Hà Nội', tags: ['LED Rubik'],
      status: 'READY', checksumSha256: fakeSha('med-11'), uploadedBy: 'Quản lý dự án Hà Nội (demo)', uploadedAt: iso(-3 * DAY), readyAt: iso(-3 * DAY + 19_000),
      thumbSeed: 113, outputs: outputs('med-11', false, 860_160), expiry: null,
    },
    {
      id: 'med-12', unitId: 'u-dn-sb', name: 'Dự án LED outdoor Quy Nhơn.mp4', type: 'VIDEO', mimeType: 'video/mp4',
      sizeBytes: 322_122_547, durationSec: 75, width: 3840, height: 2160, folder: 'LED Outdoor', tags: ['LED outdoor'],
      status: 'READY', checksumSha256: fakeSha('med-12'), uploadedBy: 'Kỹ thuật dự án (demo)', uploadedAt: iso(-7 * DAY), readyAt: iso(-7 * DAY + 6 * MIN),
      thumbSeed: 127, outputs: outputs('med-12', true, 322_122_547),
      expiry: { startAt: iso(-10 * DAY), endAt: iso(40 * DAY) }, // còn hiệu lực (VALID)
    },
    {
      id: 'med-13', unitId: 'u-dn-sb', name: 'Toàn Trung - kiểm tra LED outdoor.avi', type: 'VIDEO', mimeType: 'video/x-msvideo',
      sizeBytes: 66_060_288, durationSec: 18, width: 1280, height: 720, folder: 'LED Outdoor', tags: [],
      status: 'FAILED', failureReason: 'TRANSCODE_FAILED', checksumSha256: fakeSha('med-13'), uploadedBy: 'Kỹ thuật dự án (demo)', uploadedAt: iso(-2 * DAY), readyAt: null,
      thumbSeed: 131, outputs: [], expiry: null,
    },
    {
      id: 'med-14', unitId: 'u-dn', name: 'Giới thiệu dự án Toàn Trung miền Trung.mp4', type: 'VIDEO', mimeType: 'video/mp4',
      sizeBytes: 175_112_192, durationSec: 60, width: 1920, height: 1080, folder: 'Giới thiệu', tags: [],
      status: 'READY', checksumSha256: fakeSha('med-14'), uploadedBy: 'Quản lý dự án Hà Nội (demo)', uploadedAt: iso(-15 * DAY), readyAt: iso(-15 * DAY + 4 * MIN),
      thumbSeed: 139, outputs: outputs('med-14', true, 175_112_192), expiry: null,
    },
  ];
}

export function buildIncidents(): Incident[] {
  return [
    {
      id: 'inc-1', type: 'DISCONNECTED', unitId: 'u-hcm-q1', deviceId: 'dev-q1-2', deviceName: 'Showroom · Màn hình LED 02', branchName: 'Showroom Toàn Trung',
      startedAt: iso(-3 * HOUR - 12 * MIN), lastReportAt: iso(-3 * HOUR - 12 * MIN), status: 'OPEN',
      detail: 'Mất kết nối quá 35 giây kể từ báo cáo cuối. Tấm LED cần kiểm tra tại chỗ.',
    },
    {
      id: 'inc-2', type: 'DISCONNECTED', unitId: 'u-hcm-q7', deviceId: 'dev-q7-2', deviceName: 'Bình Vinh · Màn hình LED 02', branchName: 'Dự án Bình Vinh Sài Gòn',
      startedAt: iso(-26 * HOUR), lastReportAt: iso(-26 * HOUR), status: 'OPEN',
      detail: 'Mất liên lạc sau lỗi "Không đủ dung lượng trống" khi tải phiên bản 2.',
    },
    {
      id: 'inc-3', type: 'MISSING_CONTENT', unitId: 'u-hcm', deviceId: 'dev-hcm-2', deviceName: 'Toàn Trung · LED GOB', branchName: 'Văn phòng Toàn Trung',
      startedAt: iso(-42 * MIN), lastReportAt: iso(-11_000), status: 'OPEN',
      detail: 'Box đang trực tuyến nhưng chưa có đủ tệp của phiên bản 7 dù đã đến giờ phát — đang phát phiên bản 6 đã lưu.',
    },
    {
      id: 'inc-4', type: 'DISCONNECTED', unitId: 'u-hn', deviceId: 'dev-hn-2', deviceName: 'LOTTE MART · LED cong 02', branchName: 'Dự án Hà Nội',
      startedAt: iso(-2 * DAY), lastReportAt: iso(-2 * DAY), status: 'OPEN',
      detail: 'Mất kết nối quá 35 giây kể từ báo cáo cuối. Tấm LED cần kiểm tra tại chỗ.',
    },
    {
      id: 'inc-5', type: 'MISSING_CONTENT', unitId: 'u-dn-sb', deviceId: 'dev-dn-2', deviceName: 'Quy Nhơn · LED outdoor 02', branchName: 'Dự án LED outdoor Quy Nhơn',
      startedAt: iso(-51 * MIN), lastReportAt: iso(-51 * MIN), status: 'OPEN',
      detail: 'Box chưa nhận được phiên bản 6 (còn thiếu tệp media_0221.mp4) trong khi khung giờ cần phát đã bắt đầu.',
    },
    {
      id: 'inc-6', type: 'DISCONNECTED', unitId: 'u-hcm', deviceId: 'dev-hcm-2', deviceName: 'Toàn Trung · LED GOB', branchName: 'Văn phòng Toàn Trung',
      startedAt: iso(-3 * DAY), lastReportAt: iso(-3 * DAY + 4 * MIN), status: 'RESOLVED',
      detail: 'Đã khôi phục lúc ' + iso(-3 * DAY + 40 * MIN),
    },
  ];
}

export function buildDeviceEvents(): DeviceEvent[] {
  return [
    { id: 'ev-1', deviceId: 'dev-hcm-1', at: iso(-6_000), type: 'HEARTBEAT' },
    { id: 'ev-2', deviceId: 'dev-hcm-1', at: iso(-6 * HOUR), type: 'SYNC_OK', version: 7 },
    { id: 'ev-3', deviceId: 'dev-hcm-1', at: iso(-6 * HOUR - 3 * MIN), type: 'PLAYBACK', message: 'Giới thiệu Toàn Trung.mp4' },
    { id: 'ev-4', deviceId: 'dev-hcm-1', at: iso(-2 * DAY), type: 'PAIRED', message: 'Ghép vào Văn phòng Toàn Trung' },
    { id: 'ev-5', deviceId: 'dev-hcm-2', at: iso(-42 * MIN), type: 'SYNC_FAIL', version: 7, message: 'Tải tệp media_0147.mp4 thất bại: mất kết nối giữa chừng' },
    { id: 'ev-6', deviceId: 'dev-hcm-2', at: iso(-42 * MIN - 20_000), type: 'SYNC_OK', version: 6 },
    { id: 'ev-7', deviceId: 'dev-hcm-2', at: iso(-1 * DAY), type: 'ONLINE' },
    { id: 'ev-8', deviceId: 'dev-q1-2', at: iso(-3 * HOUR - 12 * MIN), type: 'OFFLINE' },
    { id: 'ev-9', deviceId: 'dev-q1-2', at: iso(-3 * HOUR - 10 * MIN), type: 'SYNC_OK', version: 3 },
    { id: 'ev-10', deviceId: 'dev-q7-2', at: iso(-26 * HOUR), type: 'SYNC_FAIL', version: 2, message: 'Không đủ dung lượng trống để tải phiên bản 2' },
    { id: 'ev-11', deviceId: 'dev-q7-2', at: iso(-26 * HOUR - 2 * MIN), type: 'OFFLINE' },
    { id: 'ev-12', deviceId: 'dev-dn-1', at: iso(-5_000), type: 'HEARTBEAT' },
    { id: 'ev-13', deviceId: 'dev-dn-1', at: iso(-3 * HOUR), type: 'SYNC_OK', version: 6 },
    { id: 'ev-14', deviceId: 'dev-hn-2', at: iso(-2 * DAY), type: 'OFFLINE' },
    { id: 'ev-15', deviceId: 'dev-hn-2', at: iso(-2 * DAY - 5 * MIN), type: 'SYNC_OK', version: 3 },
  ];
}
