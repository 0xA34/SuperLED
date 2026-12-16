import { describe, expect, it } from 'vitest';
import { aggregateDashboard, type AggregateInput } from './aggregate';
import type { DeviceDto } from '@/features/devices/types';
import type { MediaFile, ScheduleSlot, Unit } from '@/shared/types/domain';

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
// 2026-12-16T03:00:00Z = 10:00 giờ VN (thứ Tư = 3). Slot hcm 08:00–17:00 thứ Tư → đang hiệu lực.
const NOW = new Date('2026-12-16T03:00:00Z');
const SCHEDULES: ScheduleSlot[] = [
  { id: 's1', unitId: 'hcm', name: 'hcm sáng', startMin: 8 * 60, endMin: 17 * 60, days: [3] },
  { id: 's2', unitId: 'hn', name: 'hn tối', startMin: 18 * 60, endMin: 22 * 60, days: [3] }, // không hiệu lực lúc 10:00
  { id: 's3', unitId: 'q1', name: 'q1 qua đêm', startMin: 22 * 60, endMin: 2 * 60, days: [2] }, // thứ Ba qua đêm → 10:00 thứ Tư không còn
];

const input = (visible: string[]): AggregateInput => ({ devices: DEVICES, media: MEDIA, schedules: SCHEDULES, units: UNITS, visibleUnitIds: new Set(visible), now: NOW });

describe('aggregateDashboard — số liệu khớp danh sách thiết bị & kho media theo phạm vi', () => {
  it('toàn hệ thống: đếm online/offline/revoked đúng và khớp độ dài danh sách', () => {
    const a = aggregateDashboard(input(['hcm', 'hn', 'q1']));
    expect(a.deviceCount).toBe(DEVICES.length);
    expect(a.online).toBe(3); // d1, d3, d4
    expect(a.offline).toBe(1); // d2
    expect(a.revokedAwaiting).toBe(1); // d5 — không bị tính online dù isOnline=true
    expect(a.online + a.offline + a.revokedAwaiting).toBe(a.deviceCount);
    expect(a.devices).toHaveLength(5);
  });

  it('media: tổng dung lượng gồm cả tệp lỗi, phần sẵn sàng tách riêng; khớp tổng sizeBytes trong phạm vi', () => {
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

  it('lịch đang phát: chỉ đếm khung hiệu lực tại thời điểm xét, theo múi giờ đơn vị', () => {
    const a = aggregateDashboard(input(['hcm', 'hn', 'q1']));
    expect(a.activeSlots).toBe(1); // chỉ s1 hiệu lực lúc 10:00 thứ Tư
  });

  it('Operator không có quyền ghép: số chờ ghép đã bị loại — revoked vẫn phản ánh trong phạm vi thiết bị được giao', () => {
    // Giả lập Operator chỉ thấy d1 (hcm): input đã được lọc theo thiết bị được giao
    const opInput: AggregateInput = { ...input(['hcm']), devices: DEVICES.filter((d) => d.id === 'd1') };
    const a = aggregateDashboard(opInput);
    expect(a.deviceCount).toBe(1);
    expect(a.online).toBe(1);
    expect(a.offline).toBe(0);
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
