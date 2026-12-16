import { describe, expect, it } from 'vitest';
import { aggregateDashboard, type AggregateInput } from './aggregate';
import type { DeviceDto } from '@/features/devices/types';
import type { MediaFile, Unit } from '@/shared/types/domain';
import type { ScheduleRule } from '@/shared/schedule-engine';
import type { PlaylistLike } from '@/shared/lib/schedule-adapt';

const f = { reports: false, contentExpiry: false, announcements: false, approvalWorkflow: false, downloadPolicy: false };
const unit = (id: string, name: string): Unit => ({ id, parentId: null, name, code: id.toUpperCase(), timezone: 'Asia/Ho_Chi_Minh', features: f, createdAt: '' });
const UNITS: Unit[] = [unit('hcm', 'Cụm HCM'), unit('hn', 'Cụm HN'), unit('q1', 'Quận 1')];

const dev = (id: string, unitId: string, isOnline: boolean, isRevoked = false): DeviceDto => ({
  id, unitId, hardwareId: `BX-${id}`, name: `Box ${id}`, model: 'RK', ipAddress: '10.0.0.1', androidSdk: 'A13', screenResolution: '1920×1080',
  isRevoked, revokedAt: null, isOnline, lastSeen: new Date().toISOString(), releaseDeliveredVersion: null, releaseReceivedVersion: null,
  releaseActiveVersion: null, lastError: null, freeBytes: 1, totalBytes: 2, currentPlayback: null, createdAt: '',
});

const media = (id: string, unitId: string, sizeBytes: number, status: MediaFile['status']): MediaFile => ({
  id, unitId, name: `${id}.mp4`, type: 'VIDEO', mimeType: 'video/mp4', sizeBytes, durationSec: 10, width: 1920, height: 1080,
  folder: null, tags: [], status, checksumSha256: '', uploadedBy: '', uploadedAt: '', thumbSeed: 1, outputs: [], expiry: null,
});

const DEVICES = [
  dev('d1', 'hcm', true), dev('d2', 'hcm', false), dev('d3', 'hn', true), dev('d4', 'q1', true), dev('d5', 'hn', true, true),
];
const MEDIA = [
  media('m1', 'hcm', 1_000_000, 'READY'), media('m2', 'hcm', 500_000, 'FAILED'), media('m3', 'hn', 2_000_000, 'READY'),
];

// 2026-12-16T03:00:00Z = 10:00 giờ VN (thứ Tư = 3).
const NOW = new Date('2026-12-16T03:00:00Z');

const sched = (p: Partial<ScheduleRule> & { id: string }): ScheduleRule => ({
  unitId: 'hcm', scope: 'unit', deviceId: null, title: 'Lịch', priority: 'MEDIUM', days: [],
  startDate: null, endDate: null, startMin: 8 * 60, endMin: 17 * 60, playlistId: 'pl-hcm', enabled: true, ...p,
});

const PLAYLISTS: PlaylistLike[] = [
  { id: 'pl-hcm', unitId: 'hcm', name: 'PL HCM', items: [{ mediaId: 'm1', media: { id: 'm1', name: 'm1.mp4', type: 'VIDEO', durationSec: 10, status: 'READY', expiryEndAt: null } }] },
  { id: 'pl-hn', unitId: 'hn', name: 'PL HN', items: [{ mediaId: 'm3', media: { id: 'm3', name: 'm3.mp4', type: 'VIDEO', durationSec: 10, status: 'READY', expiryEndAt: null } }] },
];

const SCHEDULES: ScheduleRule[] = [
  sched({ id: 's1', unitId: 'hcm', title: 'hcm sáng', startMin: 480, endMin: 1020 }), // hiệu lực 10:00 (mọi ngày)
  sched({ id: 's2', unitId: 'hn', title: 'hn tối', startMin: 1080, endMin: 1320, playlistId: 'pl-hn' }), // không hiệu lực 10:00
  sched({ id: 's3', unitId: 'q1', title: 'q1 qua đêm', startMin: 1320, endMin: 120, days: [2], playlistId: 'pl-hcm' }), // thứ Ba qua đêm → hết lúc 10:00 thứ Tư
];

const DEFAULTS = new Map<string, { playlistId: string | null; text: string | null }>([
  ['hcm', { playlistId: 'pl-hcm', text: null }],
  ['hn', { playlistId: 'pl-hn', text: null }],
  ['q1', { playlistId: null, text: 'Chào Quận 1' }],
]);

const input = (visible: string[]): AggregateInput => ({
  devices: DEVICES, media: MEDIA, schedules: SCHEDULES, playlists: PLAYLISTS, contentDefaults: DEFAULTS,
  units: UNITS, visibleUnitIds: new Set(visible), now: NOW,
});

describe('aggregateDashboard — số liệu khớp danh sách thiết bị & kho media theo phạm vi', () => {
  it('toàn hệ thống: đếm online/offline/revoked đúng và khớp độ dài danh sách', () => {
    const a = aggregateDashboard(input(['hcm', 'hn', 'q1']));
    expect(a.deviceCount).toBe(DEVICES.length);
    expect(a.online).toBe(3);
    expect(a.offline).toBe(1);
    expect(a.revokedAwaiting).toBe(1);
    expect(a.online + a.offline + a.revokedAwaiting).toBe(a.deviceCount);
    expect(a.devices).toHaveLength(5);
  });

  it('media: tổng dung lượng gồm cả tệp lỗi, phần sẵn sàng tách riêng', () => {
    const a = aggregateDashboard(input(['hcm', 'hn', 'q1']));
    expect(a.mediaCount).toBe(MEDIA.length);
    expect(a.mediaUsedBytes).toBe(3_500_000);
    expect(a.mediaReadyBytes).toBe(3_000_000);
  });

  it('đổi phạm vi (ScopePicker) → mọi số liệu đổi theo, vẫn khớp dữ liệu lọc', () => {
    const a = aggregateDashboard(input(['hcm']));
    expect(a.deviceCount).toBe(2);
    expect(a.online).toBe(1);
    expect(a.offline).toBe(1);
    expect(a.mediaCount).toBe(2);
    expect(a.mediaUsedBytes).toBe(1_500_000);
    expect(a.byUnit.map((u) => u.unitId)).toEqual(['hcm']);
  });

  it('C5: "Lịch đang phát" = số THIẾT BỊ mà engine chọn lịch (không phải số khung giờ)', () => {
    const a = aggregateDashboard(input(['hcm', 'hn', 'q1']));
    // d1, d2 (hcm) → lịch s1; d3 (hn) và d4 (q1) → không có lịch hiệu lực
    expect(a.activeSchedules).toBe(2);
    expect(a.picks).toHaveLength(4); // 4 thiết bị chưa thu hồi (d5 revoked bị bỏ)
    const pickBy = new Map(a.picks.map((p) => [p.deviceId, p.result]));
    expect(pickBy.get('d1')?.reason.source).toBe('SCHEDULE');
    expect(pickBy.get('d1')?.scheduleId).toBe('s1');
    // hn: không lịch → nội dung mặc định playlist
    expect(pickBy.get('d3')?.reason.source).toBe('DEFAULT');
    // q1: không lịch, mặc định là dòng chữ
    expect(pickBy.get('d4')?.reason.source).toBe('DEFAULT');
    expect(pickBy.get('d4')?.text).toBe('Chào Quận 1');
    expect(a.defaultContentDevices).toBe(2);
    expect(a.pendingIntegrationDevices).toBe(0);
  });

  it('C5: đơn vị không có lịch lẫn mặc định → đếm vào "chờ tích hợp"', () => {
    const a = aggregateDashboard({ ...input(['q1']), contentDefaults: new Map() });
    expect(a.activeSchedules).toBe(0);
    expect(a.defaultContentDevices).toBe(0);
    expect(a.pendingIntegrationDevices).toBe(1);
    expect(a.picks[0]?.result.reason.source).toBe('PENDING_INTEGRATION');
  });

  it('C5: engine khớp danh sách theo phạm vi — đổi ScopePicker thì picks khớp đúng tập thiết bị', () => {
    const a = aggregateDashboard(input(['hn']));
    expect(a.deviceCount).toBe(2); // d3 + d5 (revoked)
    expect(a.picks.map((p) => p.deviceId)).toEqual(['d3']); // chỉ thiết bị chưa thu hồi
    expect(a.activeSchedules).toBe(0);
    expect(a.defaultContentDevices).toBe(1);
  });

  it('C5: NT-02 — lịch riêng thiết bị thắng lịch đơn vị trong picks khi chồng giờ', () => {
    const schedules: ScheduleRule[] = [
      sched({ id: 'u', unitId: 'hcm', startMin: 480, endMin: 1020 }),
      sched({ id: 'l', unitId: 'hcm', scope: 'device', deviceId: 'd1', startMin: 540, endMin: 555 }),
    ];
    const a = aggregateDashboard({ ...input(['hcm']), schedules, now: new Date('2026-12-16T02:05:00Z') }); // 09:05 VN
    const by = new Map(a.picks.map((p) => [p.deviceId, p.result]));
    expect(by.get('d1')?.scheduleId).toBe('l');
    expect(by.get('d2')?.scheduleId).toBe('u');
  });

  it('Operator: input đã lọc theo thiết bị được giao → số liệu khớp danh sách được giao', () => {
    const opInput: AggregateInput = { ...input(['hcm']), devices: DEVICES.filter((d) => d.id === 'd1') };
    const a = aggregateDashboard(opInput);
    expect(a.deviceCount).toBe(1);
    expect(a.online).toBe(1);
    expect(a.picks.map((p) => p.deviceId)).toEqual(['d1']);
  });

  it('byUnit cộng dồn khớp tổng', () => {
    const a = aggregateDashboard(input(['hcm', 'hn', 'q1']));
    const sumOnline = a.byUnit.reduce((s, u) => s + u.online, 0);
    const sumMedia = a.byUnit.reduce((s, u) => s + u.mediaBytes, 0);
    expect(sumOnline).toBe(a.online);
    expect(sumMedia).toBe(a.mediaUsedBytes);
  });

  it('đơn vị không có dữ liệu bị bỏ khỏi biểu đồ', () => {
    const a = aggregateDashboard({ ...input(['hcm', 'hn', 'q1']), devices: DEVICES.filter((d) => d.unitId === 'hcm'), media: [] });
    expect(a.byUnit.map((u) => u.unitId)).toEqual(['hcm']);
  });
});
