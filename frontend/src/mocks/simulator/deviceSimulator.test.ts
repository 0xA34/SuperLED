import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, resetDb } from '../db';
import { deliveryProgress, enqueueDelivery, setDeviceNetwork, startSimulator, stopSimulator } from './deviceSimulator';

describe('giao bản mô phỏng', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T02:00:00Z')); resetDb(); });
  afterEach(() => { stopSimulator(); vi.useRealTimers(); });
  it('mất mạng đóng băng tiến độ, nối lại tiếp tục rồi kích hoạt', () => {
    const db = getDb(); const device = db.devices.find((d) => d.id === 'dev-hcm-1')!;
    device.releaseDeliveredVersion = 8; device.releaseReceivedVersion = 7; device.releaseActiveVersion = 7;
    enqueueDelivery(device.id, 8, 'test'); startSimulator(100);
    vi.advanceTimersByTime(1000); const job = db.deliveryJobs.find((j) => j.deviceId === device.id)!;
    expect(deliveryProgress(job)).toBe(25);
    setDeviceNetwork(device.id, false); vi.advanceTimersByTime(10000);
    expect(deliveryProgress(job)).toBe(25); expect(device.releaseActiveVersion).toBe(7);
    setDeviceNetwork(device.id, true); vi.advanceTimersByTime(3000);
    expect(device.releaseReceivedVersion).toBe(8); expect(device.releaseActiveVersion).toBe(7);
    vi.advanceTimersByTime(1700); expect(device.releaseActiveVersion).toBe(8);
  });
});
