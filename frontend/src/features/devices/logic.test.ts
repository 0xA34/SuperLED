import { describe, expect, it } from 'vitest';
import { EMPTY_FILTER, filterDevices, hasVersionDrift } from './logic';
import type { DeviceDto } from './types';

const dev = (over: Partial<DeviceDto>): DeviceDto => ({
  id: 'd1',
  unitId: 'u1',
  hardwareId: 'BX-1',
  name: 'Box 1',
  model: 'RK3568',
  ipAddress: '10.0.0.1',
  androidSdk: 'Android 13',
  screenResolution: '1920×1080',
  isRevoked: false,
  revokedAt: null,
  isOnline: true,
  lastSeen: new Date().toISOString(),
  releaseDeliveredVersion: 5,
  releaseReceivedVersion: 5,
  releaseActiveVersion: 5,
  lastError: null,
  freeBytes: 1,
  totalBytes: 2,
  currentPlayback: null,
  createdAt: '',
  ...over,
});

const LIST: DeviceDto[] = [
  dev({ id: 'a', name: 'HCM · Sảnh A', ipAddress: '10.20.1.11', hardwareId: 'BX-AAA', unitId: 'u-hcm', isOnline: true }),
  dev({ id: 'b', name: 'Toàn Trung · LED GOB', ipAddress: '10.20.1.12', hardwareId: 'BX-BBB', unitId: 'u-hcm', isOnline: false }),
  dev({ id: 'c', name: 'HN · Sảnh', ipAddress: '10.10.1.1', hardwareId: 'BX-CCC', unitId: 'u-hn', isOnline: true, isRevoked: true }),
  dev({ id: 'd', name: 'Q1 · Trục', ipAddress: '10.31.4.1', hardwareId: 'BX-DDD', unitId: 'u-q1', isOnline: false }),
];

describe('filterDevices', () => {
  it('trả toàn bộ khi không lọc', () => {
    expect(filterDevices(LIST, EMPTY_FILTER)).toHaveLength(4);
  });

  it('lọc theo trạng thái online/offline/revoked (revoked không bị tính là online dù isOnline=true)', () => {
    expect(filterDevices(LIST, { ...EMPTY_FILTER, status: 'online' }).map((d) => d.id)).toEqual(['a']);
    expect(filterDevices(LIST, { ...EMPTY_FILTER, status: 'offline' }).map((d) => d.id)).toEqual(['b', 'd']);
    expect(filterDevices(LIST, { ...EMPTY_FILTER, status: 'revoked' }).map((d) => d.id)).toEqual(['c']);
  });

  it('lọc theo đơn vị', () => {
    expect(filterDevices(LIST, { ...EMPTY_FILTER, unitId: 'u-hcm' }).map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('tìm theo tên, IP hoặc mã Box, không phân biệt hoa thường', () => {
    expect(filterDevices(LIST, { ...EMPTY_FILTER, search: 'led gob' }).map((d) => d.id)).toEqual(['b']);
    expect(filterDevices(LIST, { ...EMPTY_FILTER, search: '10.31.4' }).map((d) => d.id)).toEqual(['d']);
    expect(filterDevices(LIST, { ...EMPTY_FILTER, search: 'bx-ccc' }).map((d) => d.id)).toEqual(['c']);
  });

  it('kết hợp nhiều điều kiện', () => {
    expect(filterDevices(LIST, { search: 'LED', status: 'offline', unitId: 'u-hcm' }).map((d) => d.id)).toEqual(['b']);
    expect(filterDevices(LIST, { search: 'xyz', status: 'all', unitId: 'all' })).toEqual([]);
  });
});

describe('hasVersionDrift (cảnh báo lệch phiên bản)', () => {
  it('không lệch khi 3 giá trị bằng nhau', () => {
    expect(hasVersionDrift(dev({}))).toBe(false);
  });
  it('lệch khi Box chưa nhận bản mới đã giao', () => {
    expect(hasVersionDrift(dev({ releaseDeliveredVersion: 7, releaseReceivedVersion: 6, releaseActiveVersion: 6 }))).toBe(true);
  });
  it('lệch khi đã nhận nhưng chưa kích hoạt', () => {
    expect(hasVersionDrift(dev({ releaseDeliveredVersion: 7, releaseReceivedVersion: 7, releaseActiveVersion: 6 }))).toBe(true);
  });
  it('chưa từng phát hành → không cảnh báo', () => {
    expect(hasVersionDrift(dev({ releaseDeliveredVersion: null, releaseReceivedVersion: null, releaseActiveVersion: null }))).toBe(false);
  });
});
