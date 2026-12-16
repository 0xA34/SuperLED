/**
 * Bộ mô phỏng thiết bị chạy trong bộ nhớ (không phải WebSocket thật — SRS BE-06, mục 5.2).
 * - Mỗi Box có "mạng" bật/tắt độc lập. Khi có mạng, Box gửi heartbeat mỗi 15–30 giây → cập nhật lastSeen.
 * - Khi tắt mạng, Box ngừng heartbeat → quá OFFLINE_AFTER_MS (35 giây) thì isOnline = false.
 * - Phát sự kiện qua EventEmitter để handler/hook có thể nghe (test, log).
 * - Bật bằng `startSimulator()` một lần từ mocks/browser (chỉ môi trường mock).
 */
import { HEARTBEAT_MAX_MS, HEARTBEAT_MIN_MS, OFFLINE_AFTER_MS } from '@/shared/config/realtime';
import { getDb } from '../db';
import type { SimDeviceState } from '../db/types';
import { nextId } from '../db';

type Listener = (evt: SimEvent) => void;

export type SimEvent =
  | { type: 'heartbeat'; deviceId: string; at: string }
  | { type: 'went-offline'; deviceId: string; at: string }
  | { type: 'came-online'; deviceId: string; at: string }
  | { type: 'revoked-returned-to-pairing'; deviceId: string; at: string };

class Emitter {
  private listeners = new Set<Listener>();
  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit(evt: SimEvent): void {
    for (const fn of this.listeners) fn(evt);
  }
}

export const deviceSimEvents = new Emitter();

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;

function tick(): void {
  const db = getDb();
  const now = Date.now();
  // Box đã bị thu hồi: khi có mạng trở lại và tới giờ liên lạc, token bị từ chối →
  // Box rời danh sách thiết bị và xuất hiện lại ở hàng chờ ghép (SRS 3.1, NT-04).
  for (const device of [...db.devices]) {
    if (!device.isRevoked) continue;
    const state = db.sim.get(device.id);
    if (!state || !state.networkUp) continue;
    if (state.revokedContactAt === undefined) state.revokedContactAt = now + 7_000;
    if (now < state.revokedContactAt) continue;
    const idx = db.devices.findIndex((d) => d.id === device.id);
    if (idx >= 0) db.devices.splice(idx, 1);
    db.sim.delete(device.id);
    db.pairingSessions.push({
      id: nextId('pair'),
      code: '837461',
      deviceName: device.name,
      hardwareId: device.hardwareId,
      ipAddress: device.ipAddress,
      androidSdk: device.androidSdk,
      screenResolution: device.screenResolution,
      freeBytes: device.freeBytes ?? 0,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 5 * 60_000).toISOString(),
      usedAt: null,
      status: 'PENDING',
    });
    deviceSimEvents.emit({ type: 'revoked-returned-to-pairing', deviceId: device.id, at: new Date(now).toISOString() });
  }

  for (const device of db.devices) {
    const state: SimDeviceState | undefined = db.sim.get(device.id);
    if (!state) continue;
    if (device.isRevoked) continue;

    if (state.networkUp) {
      if (now >= state.nextHeartbeatAt) {
        // Box gửi heartbeat → lastSeen = bây giờ; hẹn lần kế tiếp trong 15–30 giây.
        device.lastSeen = new Date(now).toISOString();
        device.isOnline = true;
        state.nextHeartbeatAt = now + HEARTBEAT_MIN_MS + Math.random() * (HEARTBEAT_MAX_MS - HEARTBEAT_MIN_MS);
        deviceSimEvents.emit({ type: 'heartbeat', deviceId: device.id, at: device.lastSeen });
      }
    } else {
      // Mất mạng: không có heartbeat → quá ngưỡng thì đánh dấu offline.
      const last = device.lastSeen ? Date.parse(device.lastSeen) : 0;
      if (device.isOnline && now - last > OFFLINE_AFTER_MS) {
        device.isOnline = false;
        db.deviceEvents.unshift({ id: nextId('ev'), deviceId: device.id, at: new Date(now).toISOString(), type: 'OFFLINE' });
        deviceSimEvents.emit({ type: 'went-offline', deviceId: device.id, at: new Date(now).toISOString() });
      }
    }
  }
}

export function startSimulator(intervalMs = 2_000): void {
  if (running) return;
  running = true;
  timer = setInterval(tick, intervalMs);
}

export function stopSimulator(): void {
  if (timer) clearInterval(timer);
  timer = null;
  running = false;
}

/** Bật/tắt "mạng" của một Box (dùng cho NT-04 và nút thao tác mô phỏng ở Drawer chi tiết). */
export function setDeviceNetwork(deviceId: string, up: boolean): boolean {
  const db = getDb();
  const state = db.sim.get(deviceId);
  if (!state) return false;
  state.networkUp = up;
  const device = db.devices.find((d) => d.id === deviceId);
  if (!device) return false;
  if (up) {
    // Có mạng trở lại → heartbeat ngay lập tức (Box kết nối lại với khoảng chờ tăng dần, AD-01).
    state.nextHeartbeatAt = Date.now();
    if (!device.isOnline) {
      device.lastSeen = new Date().toISOString();
      device.isOnline = true;
      db.deviceEvents.unshift({ id: nextId('ev'), deviceId, at: device.lastSeen, type: 'ONLINE' });
      deviceSimEvents.emit({ type: 'came-online', deviceId, at: device.lastSeen });
    }
  }
  return true;
}

export function isDeviceNetworkUp(deviceId: string): boolean {
  return getDb().sim.get(deviceId)?.networkUp ?? false;
}
