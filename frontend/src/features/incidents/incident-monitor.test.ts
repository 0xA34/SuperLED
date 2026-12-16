import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, resetDb } from '@/mocks/db';
import { scanIncidents } from '@/mocks/simulator/incidentMonitor';
import { setDeviceNetwork, startSimulator, stopSimulator } from '@/mocks/simulator/deviceSimulator';

describe('NT-07 · mô phỏng Offline và hộp thư', () => {
 beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-15T02:00:00Z')); resetDb(); const db = getDb(); db.incidentConfigs.find((c) => c.unitId === 'u-hcm')!.recipients = ['test@example.org']; const device = db.devices.find((d) => d.id === 'dev-hcm-1')!; device.lastSeen = new Date().toISOString(); startSimulator(1000); });
 afterEach(() => { stopSimulator(); vi.useRealTimers(); });
 it('rút mạng một phút không gửi; mười phút gửi một sự cố và một phục hồi', () => {
  const db = getDb(); const device = db.devices.find((d) => d.id === 'dev-hcm-1')!;
  setDeviceNetwork(device.id, false); vi.advanceTimersByTime(40000); expect(device.isOnline).toBe(false);
  vi.advanceTimersByTime(20000); setDeviceNetwork(device.id, true); vi.advanceTimersByTime(1000);
  expect(db.incidentOutbox.filter((m) => m.deviceId === device.id)).toHaveLength(0);
  setDeviceNetwork(device.id, false); vi.advanceTimersByTime(600000); setDeviceNetwork(device.id, true); vi.advanceTimersByTime(1000);
  expect(db.incidentOutbox.filter((m) => m.deviceId === device.id).map((m) => m.kind).sort()).toEqual(['INCIDENT','RECOVERY']);
 });
 it('Box online thiếu phiên bản khi lịch cần phát tạo sự cố thiếu nội dung riêng', () => {
  vi.setSystemTime(new Date('2026-12-15T02:30:00Z'));
  const db=getDb(); const device=db.devices.find((d)=>d.id==='dev-hcm-2')!;
  device.isOnline=true; device.lastSeen=new Date().toISOString(); device.releaseDeliveredVersion=7; device.releaseReceivedVersion=6;
  scanIncidents(Date.now());
  expect(db.incidents.some((i)=>i.deviceId===device.id&&i.type==='MISSING_CONTENT'&&i.status==='OPEN')).toBe(true);
  expect(db.incidents.some((i)=>i.deviceId===device.id&&i.type==='DISCONNECTED'&&i.status==='OPEN')).toBe(false);
 });

});
