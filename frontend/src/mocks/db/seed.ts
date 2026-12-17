/**
 * Fixture dữ liệu mô phỏng (CSDL trong bộ nhớ, seed lại mỗi lần tải trang).
 * Không chứa thông tin xác thực thật — mật khẩu demo chỉ dùng cho môi trường mô phỏng.
 */
import type { Unit, Device, AuditEntry } from '@/shared/types/domain';
import type { MockDbShape, MockPairingSession, MockUser, SimDeviceState } from './types';
import { buildDeviceEvents, buildIncidents, buildMedia } from './seed-media';
import { buildContentDefaults, buildPlaylists, buildSchedules } from './seed-g3';
import { buildReleaseSeed } from './seed-releases';

export const DEMO_PASSWORD = 'Demo@2026';

const now = Date.now();
const iso = (offsetMs: number): string => new Date(now + offsetMs).toISOString();
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export function buildUnits(): Unit[] {
  return [
    {
      id: 'u-root',
      parentId: null,
      name: 'Công ty CP Điện tử Viễn thông Toàn Trung',
      code: 'TOANTRUNG',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: false, contentExpiry: false, announcements: false, approvalWorkflow: false, downloadPolicy: false },
      createdAt: iso(-400 * DAY),
    },
    {
      id: 'u-hn',
      parentId: 'u-root',
      name: 'Dự án Hà Nội',
      code: 'HN',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: true, contentExpiry: false, announcements: true, approvalWorkflow: false, downloadPolicy: false },
      createdAt: iso(-320 * DAY),
    },
    {
      id: 'u-hn-hk',
      parentId: 'u-hn',
      name: 'Dự án Fuji Mart Hà Nội',
      code: 'FUJI-HN',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: false, contentExpiry: true, announcements: false, approvalWorkflow: false, downloadPolicy: false },
      createdAt: iso(-300 * DAY),
    },
    {
      id: 'u-dn',
      parentId: 'u-root',
      name: 'Dự án Miền Trung',
      code: 'MT',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: false, contentExpiry: false, announcements: false, approvalWorkflow: true, downloadPolicy: false },
      createdAt: iso(-260 * DAY),
    },
    {
      id: 'u-dn-sb',
      parentId: 'u-dn',
      name: 'Dự án LED outdoor Quy Nhơn',
      code: 'QN-LED',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: true, contentExpiry: true, announcements: true, approvalWorkflow: false, downloadPolicy: false },
      createdAt: iso(-240 * DAY),
    },
    {
      id: 'u-hcm',
      parentId: 'u-root',
      name: 'Văn phòng Toàn Trung',
      code: 'HCM',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: true, contentExpiry: true, announcements: true, approvalWorkflow: true, downloadPolicy: false },
      createdAt: iso(-200 * DAY),
    },
    {
      id: 'u-hcm-q1',
      parentId: 'u-hcm',
      name: 'Showroom Toàn Trung',
      code: 'TT-SHOWROOM',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: false, contentExpiry: false, announcements: true, approvalWorkflow: false, downloadPolicy: true },
      createdAt: iso(-180 * DAY),
    },
    {
      id: 'u-hcm-q7',
      parentId: 'u-hcm',
      name: 'Dự án Bình Vinh Sài Gòn',
      code: 'BINHVINH',
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: true, contentExpiry: true, announcements: true, approvalWorkflow: false, downloadPolicy: true },
      createdAt: iso(-150 * DAY),
    },
  ];
}

export function buildUsers(): MockUser[] {
  return [
    {
      id: 'usr-super',
      username: 'superadmin',
      fullName: 'Quản trị Toàn Trung (demo)',
      role: 'SUPER_ADMIN',
      unitId: 'u-root',
      isActive: true,
      scopeGrants: [],
      assignedDeviceIds: [],
      fullUnitAccess: true,
      createdAt: iso(-380 * DAY),
      password: DEMO_PASSWORD,
    },
    {
      id: 'usr-hcm-admin',
      username: 'hcm.admin',
      fullName: 'Quản lý Toàn Trung (demo)',
      role: 'UNIT_ADMIN',
      unitId: 'u-hcm',
      isActive: true,
      scopeGrants: [
        { unitId: 'u-hcm-q1', includeDescendants: true },
        { unitId: 'u-hcm-q7', includeDescendants: true },
      ],
      assignedDeviceIds: [],
      fullUnitAccess: true,
      createdAt: iso(-190 * DAY),
      password: DEMO_PASSWORD,
    },
    {
      id: 'usr-op-hcm',
      username: 'op.hcm',
      fullName: 'Kỹ thuật Toàn Trung (demo)',
      role: 'OPERATOR',
      unitId: 'u-hcm',
      isActive: true,
      scopeGrants: [],
      assignedDeviceIds: ['dev-hcm-1', 'dev-hcm-2'],
      fullUnitAccess: false,
      createdAt: iso(-120 * DAY),
      password: DEMO_PASSWORD,
    },
    {
      id: 'usr-hn-admin',
      username: 'hanoi.admin',
      fullName: 'Quản lý dự án Hà Nội (demo)',
      role: 'UNIT_ADMIN',
      unitId: 'u-hn',
      isActive: true,
      scopeGrants: [{ unitId: 'u-hn-hk', includeDescendants: true }],
      assignedDeviceIds: [],
      fullUnitAccess: true,
      createdAt: iso(-300 * DAY),
      password: DEMO_PASSWORD,
    },
    {
      id: 'usr-op-q1',
      username: 'op.q1',
      fullName: 'Vận hành showroom (demo)',
      role: 'OPERATOR',
      unitId: 'u-hcm-q1',
      isActive: true,
      scopeGrants: [{ unitId: 'u-hcm-q1', includeDescendants: true }],
      assignedDeviceIds: ['dev-q1-1', 'dev-q1-2'],
      fullUnitAccess: true,
      createdAt: iso(-90 * DAY),
      password: DEMO_PASSWORD,
    },
    {
      id: 'usr-locked',
      username: 'locked.user',
      fullName: 'Kỹ thuật dự án (demo)',
      role: 'UNIT_ADMIN',
      unitId: 'u-dn',
      isActive: false,
      scopeGrants: [],
      assignedDeviceIds: [],
      fullUnitAccess: true,
      createdAt: iso(-210 * DAY),
      password: DEMO_PASSWORD,
    },
  ];
}

interface DeviceSeed {
  id: string;
  unitId: string;
  name: string;
  hardwareId: string;
  ip: string;
  sdk: string;
  res: string;
  model: string;
  online: boolean;
  lastSeenMsAgo: number;
  delivered: number | null;
  received: number | null;
  active: number | null;
  freeGb: number;
  totalGb: number;
  current?: { content: string; playlist: string; source: 'schedule' | 'announcement' | 'default'; version: number | null };
  error?: Device['lastError'];
}

const DEVICE_SEEDS: DeviceSeed[] = [
  { id: 'dev-hcm-1', unitId: 'u-hcm', name: 'Toàn Trung · LED Indoor', hardwareId: 'BX-A1B2C3D4', ip: '10.20.1.11', sdk: 'Android 13 (SDK 33)', res: '1920×1080', model: 'Rockchip RK3568', online: true, lastSeenMsAgo: 6 * SEC, delivered: 7, received: 7, active: 7, freeGb: 41.2, totalGb: 64, current: { content: 'Giới thiệu Toàn Trung.mp4', playlist: 'Giới thiệu Toàn Trung', source: 'schedule', version: 7 } },
  { id: 'dev-hcm-2', unitId: 'u-hcm', name: 'Toàn Trung · LED GOB', hardwareId: 'BX-E5F6A7B8', ip: '10.20.1.12', sdk: 'Android 13 (SDK 33)', res: '1920×1080', model: 'Rockchip RK3568', online: true, lastSeenMsAgo: 11 * SEC, delivered: 7, received: 7, active: 6, freeGb: 38.6, totalGb: 64, current: { content: 'Giải pháp màn hình LED Toàn Trung.jpg', playlist: 'Giới thiệu Toàn Trung', source: 'schedule', version: 6 }, error: { code: 'DOWNLOAD_FAILED', message: 'Tải tệp media_0147.mp4 thất bại: mất kết nối giữa chừng. Đang phát phiên bản 6 đã lưu.', at: iso(-42 * MIN), version: 7 }, },
  { id: 'dev-q1-1', unitId: 'u-hcm-q1', name: 'Showroom · Màn hình LED 01', hardwareId: 'BX-11AA22BB', ip: '10.31.4.21', sdk: 'Android 12 (SDK 31)', res: '3840×1080 (banner)', model: 'Rockchip RK3399', online: true, lastSeenMsAgo: 9 * SEC, delivered: 4, received: 4, active: 4, freeGb: 22.4, totalGb: 32, current: { content: 'Màn hình COB Toàn Trung.jpg', playlist: 'Sản phẩm showroom Toàn Trung', source: 'schedule', version: 4 } },
  { id: 'dev-q1-2', unitId: 'u-hcm-q1', name: 'Showroom · Màn hình LED 02', hardwareId: 'BX-33CC44DD', ip: '10.31.4.22', sdk: 'Android 12 (SDK 31)', res: '1080×1920 (dọc)', model: 'Rockchip RK3399', online: false, lastSeenMsAgo: 3 * HOUR + 12 * MIN, delivered: 4, received: 3, active: 3, freeGb: 18.9, totalGb: 32, current: { content: 'Màn hình COB Toàn Trung.jpg', playlist: 'Sản phẩm showroom Toàn Trung', source: 'schedule', version: 3 } },
  { id: 'dev-q7-1', unitId: 'u-hcm-q7', name: 'Bình Vinh · Màn hình LED 01', hardwareId: 'BX-55EE66FF', ip: '10.44.9.31', sdk: 'Android 14 (SDK 34)', res: '1920×1080', model: 'Rockchip RK3568', online: true, lastSeenMsAgo: 4 * SEC, delivered: 2, received: 2, active: 2, freeGb: 51.0, totalGb: 64, current: { content: 'Dự án LED GOB Bình Vinh Sài Gòn.png', playlist: 'Dự án Bình Vinh Sài Gòn', source: 'schedule', version: 2 } },
  { id: 'dev-q7-2', unitId: 'u-hcm-q7', name: 'Bình Vinh · Màn hình LED 02', hardwareId: 'BX-77AA88BB', ip: '10.44.9.32', sdk: 'Android 14 (SDK 34)', res: '1920×1080', model: 'Rockchip RK3568', online: false, lastSeenMsAgo: 26 * HOUR, delivered: 2, received: 2, active: 1, freeGb: 49.5, totalGb: 64, current: { content: 'Dự án LED GOB Bình Vinh Sài Gòn.png', playlist: 'Dự án Bình Vinh Sài Gòn', source: 'schedule', version: 1 }, error: { code: 'INSUFFICIENT_STORAGE', message: 'Không đủ dung lượng trống để tải phiên bản 2. Giữ phiên bản 1 đang hoạt động.', at: iso(-26 * HOUR), version: 2 } },
  { id: 'dev-hn-1', unitId: 'u-hn', name: 'LOTTE MART · LED cong 01', hardwareId: 'BX-9A0B1C2D', ip: '10.10.2.41', sdk: 'Android 13 (SDK 33)', res: '1920×1080', model: 'Rockchip RK3568', online: true, lastSeenMsAgo: 8 * SEC, delivered: 5, received: 5, active: 5, freeGb: 44.3, totalGb: 64, current: { content: 'Công nghệ LED GOB Toàn Trung.mp4', playlist: 'Dự án LOTTE MART Hà Nội', source: 'schedule', version: 5 } },
  { id: 'dev-hn-2', unitId: 'u-hn', name: 'LOTTE MART · LED cong 02', hardwareId: 'BX-3E4F5A6B', ip: '10.10.2.42', sdk: 'Android 11 (SDK 30)', res: '1920×1080', model: 'Amagic A95X', online: false, lastSeenMsAgo: 2 * DAY, delivered: 3, received: 3, active: 3, freeGb: 12.1, totalGb: 32, current: { content: 'Công nghệ LED GOB Toàn Trung.mp4', playlist: 'Dự án LOTTE MART Hà Nội', source: 'schedule', version: 3 } },
  { id: 'dev-hk-1', unitId: 'u-hn-hk', name: 'Fuji Mart · LED Rubik 5 mặt', hardwareId: 'BX-7C8D9E0F', ip: '10.12.6.51', sdk: 'Android 13 (SDK 33)', res: '1920×1080', model: 'Rockchip RK3568', online: true, lastSeenMsAgo: 13 * SEC, delivered: 1, received: 1, active: 1, freeGb: 57.4, totalGb: 64, current: { content: 'Khối LED Rubik Fuji Mart.jpg', playlist: 'LED Rubik Fuji Mart', source: 'default', version: 1 } },
  { id: 'dev-dn-1', unitId: 'u-dn-sb', name: 'Quy Nhơn · LED outdoor 01', hardwareId: 'BX-1F2E3D4C', ip: '10.55.3.61', sdk: 'Android 14 (SDK 34)', res: '3840×2160', model: 'Rockchip RK3588', online: true, lastSeenMsAgo: 5 * SEC, delivered: 6, received: 6, active: 6, freeGb: 82.5, totalGb: 128, current: { content: 'Dự án LED outdoor Quy Nhơn.mp4', playlist: 'LED outdoor Quy Nhơn', source: 'schedule', version: 6 } },
  { id: 'dev-dn-2', unitId: 'u-dn-sb', name: 'Quy Nhơn · LED outdoor 02', hardwareId: 'BX-5B6A7C8D', ip: '10.55.3.62', sdk: 'Android 12 (SDK 31)', res: '1920×1080', model: 'Rockchip RK3399', online: false, lastSeenMsAgo: 51 * MIN, delivered: 6, received: 5, active: 5, freeGb: 9.2, totalGb: 32, current: { content: 'Dự án LED outdoor Quy Nhơn.mp4', playlist: 'LED outdoor Quy Nhơn', source: 'schedule', version: 5 } },
  { id: 'dev-dn-3', unitId: 'u-dn', name: 'Miền Trung · LED giới thiệu dự án', hardwareId: 'BX-9E0F1A2B', ip: '10.50.1.71', sdk: 'Android 13 (SDK 33)', res: '1920×1080', model: 'Rockchip RK3568', online: true, lastSeenMsAgo: 10 * SEC, delivered: 0, received: 0, active: 0, freeGb: 63.0, totalGb: 64 },
];

export function buildDevices(): Device[] {
  return DEVICE_SEEDS.map((d) => ({
    id: d.id,
    unitId: d.unitId,
    hardwareId: d.hardwareId,
    name: d.name,
    model: d.model,
    ipAddress: d.ip,
    androidSdk: d.sdk,
    screenResolution: d.res,
    isRevoked: false,
    revokedAt: null,
    isOnline: d.online,
    lastSeen: iso(-d.lastSeenMsAgo),
    releaseDeliveredVersion: d.delivered,
    releaseReceivedVersion: d.received,
    releaseActiveVersion: d.active,
    lastError: d.error ?? null,
    freeBytes: Math.round(d.freeGb * 1024 ** 3),
    totalBytes: Math.round(d.totalGb * 1024 ** 3),
    currentPlayback: d.current
      ? { contentName: d.current.content, playlistName: d.current.playlist, source: d.current.source, version: d.current.version, reportedAt: iso(-d.lastSeenMsAgo) }
      : null,
    createdAt: iso(-150 * DAY),
  }));
}

export function buildPairingSessions(): MockPairingSession[] {
  // Mã 6 số chỉ "hiển thị trên màn hình Box" — danh sách chờ trên web KHÔNG trả mã (SRS 2.1).
  const base: MockPairingSession[] = [
    { id: 'pair-1', code: '482913', deviceName: 'LOTTE MART · LED cong bổ sung (Box mới)', hardwareId: 'BX-NEW0HN01', ipAddress: '10.10.7.88', androidSdk: 'Android 13 (SDK 33)', screenResolution: '1920×1080', freeBytes: 58 * 1024 ** 3, createdAt: iso(-40 * SEC), expiresAt: iso(4 * MIN + 20 * SEC), usedAt: null, status: 'PENDING' },
    { id: 'pair-2', code: '715204', deviceName: 'Toàn Trung · LED GOB (Box thay thế)', hardwareId: 'BX-NEW0HCM2', ipAddress: '10.20.9.14', androidSdk: 'Android 13 (SDK 33)', screenResolution: '1920×1080', freeBytes: 60 * 1024 ** 3, createdAt: iso(-2 * MIN), expiresAt: iso(3 * MIN), usedAt: null, status: 'PENDING' },
    // NT-03: Box thứ hai TRÙNG TÊN với pair-2 — chỉ Box khớp mã mới được ghép.
    { id: 'pair-2b', code: '604217', deviceName: 'Toàn Trung · LED GOB (Box thay thế)', hardwareId: 'BX-NEW0HCM3', ipAddress: '10.20.9.16', androidSdk: 'Android 13 (SDK 33)', screenResolution: '1920×1080', freeBytes: 59 * 1024 ** 3, createdAt: iso(-70 * SEC), expiresAt: iso(3 * MIN + 50 * SEC), usedAt: null, status: 'PENDING' },
    { id: 'pair-3', code: '390118', deviceName: 'Toàn Trung · LED Indoor (Box mới)', hardwareId: 'BX-NEW0HCM1', ipAddress: '10.20.9.15', androidSdk: 'Android 13 (SDK 33)', screenResolution: '1920×1080', freeBytes: 60 * 1024 ** 3, createdAt: iso(-90 * SEC), expiresAt: iso(3 * MIN + 30 * SEC), usedAt: null, status: 'PENDING' },
    // Phiên mô phỏng lỗi cấp device_token ở lần xác nhận đầu → cho thử lại (2.1 Bước 3).
    { id: 'pair-6', code: '246801', deviceName: 'Bình Vinh · Màn hình LED 03 (Box mới)', hardwareId: 'BX-NEW0Q705', ipAddress: '10.44.9.45', androidSdk: 'Android 14 (SDK 34)', screenResolution: '1920×1080', freeBytes: 55 * 1024 ** 3, createdAt: iso(-20 * SEC), expiresAt: iso(4 * MIN + 40 * SEC), usedAt: null, status: 'PENDING', simulateTokenFailOnce: true, tokenFailedCount: 0 },
    { id: 'pair-4', code: '560377', deviceName: 'Bình Vinh · Màn hình LED 02 (Box thay thế, mã cũ)', hardwareId: 'BX-OLD0Q702', ipAddress: '10.44.9.99', androidSdk: 'Android 14 (SDK 34)', screenResolution: '1920×1080', freeBytes: 47 * 1024 ** 3, createdAt: iso(-11 * MIN), expiresAt: iso(-6 * MIN), usedAt: null, status: 'EXPIRED' },
    { id: 'pair-5', code: '901884', deviceName: 'Showroom · Màn hình LED 03 (đã ghép)', hardwareId: 'BX-USEDQ103', ipAddress: '10.31.4.25', androidSdk: 'Android 12 (SDK 31)', screenResolution: '1080×1920', freeBytes: 21 * 1024 ** 3, createdAt: iso(-25 * MIN), expiresAt: iso(-20 * MIN), usedAt: iso(-22 * MIN), status: 'USED' },
  ];
  return base;
}

export function buildAuditLog(): AuditEntry[] {
  return [
    { id: 'aud-1', at: iso(-1 * HOUR), actorType: 'USER', actorId: 'usr-super', actorName: 'Quản trị Toàn Trung (demo)', unitId: 'u-root', action: 'AUTH_LOGIN', targetType: 'USER', targetId: 'usr-super', targetName: 'superadmin', result: 'SUCCESS', detail: 'Đăng nhập từ 113.161.x.x' },
    { id: 'aud-2', at: iso(-3 * HOUR), actorType: 'USER', actorId: 'usr-hcm-admin', actorName: 'Quản lý Toàn Trung (demo)', unitId: 'u-hcm', action: 'RELEASE_DRAFT_SAVED', targetType: 'RELEASE', targetId: 'rel-7', targetName: 'Bản phát hành #7', result: 'SUCCESS' },
    { id: 'aud-3', at: iso(-26 * HOUR), actorType: 'DEVICE', actorId: 'dev-q7-2', actorName: 'Bình Vinh · Màn hình LED 02', unitId: 'u-hcm-q7', action: 'DEVICE_SYNC_FAILED', targetType: 'RELEASE', targetId: 'rel-6', targetName: 'Bản phát hành #6', result: 'FAILURE', detail: 'Không đủ dung lượng trống' },
    { id: 'aud-4', at: iso(-2 * DAY), actorType: 'USER', actorId: 'usr-op-hcm', actorName: 'Kỹ thuật Toàn Trung (demo)', unitId: 'u-hcm', action: 'MEDIA_UPLOAD', targetType: 'MEDIA', targetId: 'med-1', targetName: 'Giới thiệu Toàn Trung.mp4', result: 'SUCCESS' },
  ];
}

/** Trạng thái "mạng" mô phỏng ban đầu: Box có lastSeen gần (online) thì đang có mạng. */
function buildSimStates(devices: Device[]): Map<string, SimDeviceState> {
  const now = Date.now();
  const map = new Map<string, SimDeviceState>();
  for (const d of devices) {
    const networkUp = d.isOnline;
    // Box đang online sẽ gửi heartbeat kế tiếp trong 5–25 giây tới (luôn < ngưỡng 35 giây).
    map.set(d.id, { networkUp, nextHeartbeatAt: now + 5_000 + Math.random() * 20_000 });
  }
  return map;
}

export function buildDb(): MockDbShape {
  const units = buildUnits();
  const devices = buildDevices();
  const media = buildMedia();
  const schedules = buildSchedules();
  const playlists = buildPlaylists();
  const contentDefaults = buildContentDefaults();
  const releaseSeed = buildReleaseSeed({ units, schedules, playlists, media, contentDefaults, devices });
  return {
    units,
    users: buildUsers().map((u) => ({ ...u, email: `${u.username}@toantrung.example` })),
    devices,
    pairingSessions: buildPairingSessions(),
    auditLog: buildAuditLog(),
    sessions: new Map(),
    captchas: new Map(),
    loginAttempts: new Map(),
    media,
    mediaJobs: new Map(),
    outputJobs: [],
    incidents: buildIncidents(),
    deviceEvents: buildDeviceEvents(),
    sim: buildSimStates(devices),
    playlists,
    schedules,
    contentDefaults,
    releases: releaseSeed.releases,
    draftStates: releaseSeed.draftStates,
    deliveryJobs: [],
    incidentConfigs: units.map((u) => ({ unitId: u.id, recipients: [], disconnectedMinutes: 5, missingMinutes: 5 })),
    incidentEpisodes: new Map(),
    incidentOutbox: [],
    plays: [],
    queuedPlays: [],
    announcements: [],
    downloadPolicies: units.map((u) => ({ unitId:u.id,startMin:1320,endMin:360,days:[1,2,3,4,5,6,7],bytesPerSecond:2_000_000,scope:'PER_DEVICE' as const })),
    screenGroups: units.filter((u) => devices.some((d) => d.unitId === u.id)).map((u) => ({
      id: `screen-${u.id}`, unitId: u.id, name: 'Ngang Full HD', frameWidth: 1920, frameHeight: 1080,
      x: 0, y: 0, width: 1920, height: 1080, orientation: 'LANDSCAPE' as const, fit: 'CONTAIN' as const,
      bitrateKbps: 8000, testDurationSec: 60, deviceIds: devices.filter((d) => d.unitId === u.id).map((d) => d.id), updatedAt: new Date().toISOString(),
    })),
  };
}
