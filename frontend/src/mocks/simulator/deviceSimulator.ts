import { scanPlayback } from './playbackMonitor';
import { scanAnnouncements } from './announcementMonitor';
import { computeShare, isDownloadWindow } from '@/features/download-policy/logic/policy';
import { scanIncidents } from './incidentMonitor';
/**
 * Bộ mô phỏng thiết bị chạy trong bộ nhớ (không phải WebSocket thật — SRS BE-06, mục 5.2).
 * - Mỗi Box có "mạng" bật/tắt độc lập. Khi có mạng, Box gửi heartbeat mỗi 15–30 giây → cập nhật lastSeen.
 * - Khi tắt mạng, Box ngừng heartbeat → quá OFFLINE_AFTER_MS (35 giây) thì isOnline = false.
 * - C4 (SRS 3.2): Box online nhận bản đã giao → tải (tiến trình) → kích hoạt. Offline giữ "Đã giao".
 *   Ca lỗi tải (sai mã băm / thiếu file) → giữ bản cũ đang hoạt động, báo lý do về Web.
 */
import { HEARTBEAT_MAX_MS, HEARTBEAT_MIN_MS, OFFLINE_AFTER_MS } from '@/shared/config/realtime';
import { getDb, nextId } from '../db';
import type { DeliveryJob, SimDeviceState } from '../db/types';

type Listener = (evt: SimEvent) => void;

export type SimEvent =
  | { type: 'heartbeat'; deviceId: string; at: string }
  | { type: 'went-offline'; deviceId: string; at: string }
  | { type: 'came-online'; deviceId: string; at: string }
  | { type: 'revoked-returned-to-pairing'; deviceId: string; at: string }
  | { type: 'delivery-received'; deviceId: string; version: number; at: string }
  | { type: 'delivery-activated'; deviceId: string; version: number; at: string }
  | { type: 'delivery-failed'; deviceId: string; version: number; at: string };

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

/** Thời lượng một pha mô phỏng (ms) — đủ chậm để nhìn thấy tiến trình, đủ nhanh để thử. */
const RECEIVE_MS = 4_000;
const ACTIVATE_MS = 1_600;

function newJob(releaseId: string, deviceId: string, version: number, failWith: DeliveryJob['failWith']): DeliveryJob {
  const now = Date.now();
  return {
    releaseId,
    deviceId,
    version,
    phase: 'RECEIVE',
    startedAt: now,
    durationMs: RECEIVE_MS,
    nextAt: now + RECEIVE_MS,
    failWith,
  };
}

/** Bắt đầu giao một bản cho Box đang online (được handler phát hành gọi + khi Box nối mạng lại). */
export function enqueueDelivery(deviceId: string, version: number, releaseId: string): void {
  const db = getDb();
  const state = db.sim.get(deviceId);
  if (!state || !state.networkUp) return;
  if (db.deliveryJobs.some((j) => j.deviceId === deviceId)) return;
  if (state.failedVersion === version) return;
  const job = newJob(releaseId, deviceId, version, state.failNextDownload ?? null);
  const release = db.releases.find((r) => r.id === releaseId);
  job.bytesTotal = Math.max(1, release?.snapshot.files.reduce((sum, file) => sum + file.sizeBytes, 0) ?? 1);
  job.bytesDownloaded = 0; job.lastPolicyTickAt = Date.now();
  db.deliveryJobs.push(job);
}

/** [MOCK] Đặt ca lỗi tải cho lần giao kế tiếp của Box (thiếu file / sai mã băm). */
export function simSetFailNextDownload(deviceId: string, mode: 'CHECKSUM_MISMATCH' | 'MISSING_FILE' | null): boolean {
  const state = getDb().sim.get(deviceId);
  if (!state) return false;
  state.failNextDownload = mode;
  return true;
}

/** [MOCK] Cho Box thử tải lại phiên bản đã lỗi (xóa dấu lỗi và xếp hàng lại). */
export function simRetryDelivery(deviceId: string): void {
  const db = getDb();
  const state = db.sim.get(deviceId);
  const device = db.devices.find((d) => d.id === deviceId);
  if (!state || !device) return;
  const delivered = device.releaseDeliveredVersion ?? 0;
  const active = device.releaseActiveVersion ?? 0;
  state.failedVersion = null;
  if (delivered > active) {
    const rel = db.releases.find((r) => r.deliveries.some((x) => x.deviceId === deviceId && x.version === delivered));
    enqueueDelivery(deviceId, delivered, rel?.id ?? 'rel');
  }
}

function progressOf(job: DeliveryJob, now: number): number {
  const end = job.startedAt + job.durationMs;
  const total = job.phase === 'RECEIVE' ? RECEIVE_MS : ACTIVATE_MS;
  const elapsed = Math.min(job.durationMs, Math.max(0, (now - job.startedAt)));
  void end;
  return Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));
}

export function deliveryProgress(job: DeliveryJob, now: number = Date.now()): number {
  const device = getDb().devices.find((d) => d.id === job.deviceId);
  const unit = getDb().units.find((u) => u.id === device?.unitId);
  if (job.phase === 'RECEIVE' && unit?.features.downloadPolicy && job.bytesTotal) return Math.max(0, Math.min(100, Math.round((job.bytesDownloaded ?? 0) / job.bytesTotal * 100)));
  return progressOf(job, job.pausedAt ?? now);
}

function failJob(job: DeliveryJob, device: { id: string; unitId: string; name: string }, now: number): void {
  const db = getDb();
  const state = db.sim.get(device.id);
  const at = new Date(now).toISOString();
  const isChecksum = job.failWith === 'CHECKSUM_MISMATCH';
  const d = db.devices.find((x) => x.id === device.id);
  if (d) {
    d.lastError = {
      code: isChecksum ? 'CHECKSUM_MISMATCH' : 'DOWNLOAD_FAILED',
      message: isChecksum
        ? `Sai mã băm SHA-256 của tệp trong phiên bản ${job.version}. Giữ phiên bản ${d.releaseActiveVersion ?? 0} đang hoạt động.`
        : `Thiếu tệp trong phiên bản ${job.version}. Giữ phiên bản ${d.releaseActiveVersion ?? 0} đang hoạt động.`,
      at,
      version: job.version,
    };
  }
  if (state) {
    state.failedVersion = job.version;
    state.failNextDownload = null; // ca lỗi một lần — lần tải lại sẽ thành công
  }
  db.deviceEvents.unshift({
    id: nextId('ev'),
    deviceId: device.id,
    at,
    type: 'SYNC_FAIL',
    version: job.version,
    message: isChecksum ? 'Sai mã băm SHA-256' : 'Thiếu tệp khi tải',
  });
  deviceSimEvents.emit({ type: 'delivery-failed', deviceId: device.id, version: job.version, at });
}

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
    db.deliveryJobs = db.deliveryJobs.filter((j) => j.deviceId !== device.id);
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
      // Box có mạng và còn bản đã giao chưa nhận → bắt đầu/tiếp tục tải.
      const delivered = device.releaseDeliveredVersion ?? 0;
      const received = device.releaseReceivedVersion ?? 0;
      if (delivered > received && state.failedVersion !== delivered) {
        const hasJob = db.deliveryJobs.some((j) => j.deviceId === device.id);
        if (!hasJob) {
          const rel = db.releases.find((r) => r.deliveries.some((x) => x.deviceId === device.id && x.version === delivered));
          enqueueDelivery(device.id, delivered, rel?.id ?? 'rel');
        }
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

  scanIncidents(now);
  scanAnnouncements(now);
  scanPlayback(now);

  // Chụp số Box trước khi cập nhật từng job để không cấp vượt hạn mức SITE.
  const activeByUnit = new Map<string, number>();
  for (const job of db.deliveryJobs) {
    const device = db.devices.find((d) => d.id === job.deviceId);
    if (job.phase === 'RECEIVE' && device && db.sim.get(job.deviceId)?.networkUp)
      activeByUnit.set(device.unitId, (activeByUnit.get(device.unitId) ?? 0) + 1);
  }
  // C4 — tiến trình giao bản: tải (RECEIVE) → nhận → kích hoạt (ACTIVATE).
  for (const job of [...db.deliveryJobs]) {
    const device = db.devices.find((d) => d.id === job.deviceId);
    const state = db.sim.get(job.deviceId);
    if (!device || !state) {
      db.deliveryJobs = db.deliveryJobs.filter((j) => j !== job);
      continue;
    }
    if (!state.networkUp) {
      job.lastPolicyTickAt = now;
      job.pausedAt ??= now;
      continue;
    }
    if (job.pausedAt !== undefined) {
      const pauseDuration = Math.max(0, now - job.pausedAt);
      job.startedAt += pauseDuration;
      job.nextAt += pauseDuration;
      delete job.pausedAt;
    }
    const unit = db.units.find((u) => u.id === device.unitId);
    const policy = unit?.features.downloadPolicy ? db.downloadPolicies.find((p) => p.unitId === device.unitId) : undefined;
    if (job.phase === 'RECEIVE' && policy && unit) {
      const previous = job.lastPolicyTickAt ?? now; job.lastPolicyTickAt = now;
      if (!isDownloadWindow(policy, now, unit.timezone) || !isDownloadWindow(policy, previous, unit.timezone)) continue;
      const active = activeByUnit.get(device.unitId) ?? 1;
      const rate = computeShare(policy.bytesPerSecond, Math.max(1, active), policy.scope);
      job.bytesDownloaded = Math.min(job.bytesTotal ?? 1, (job.bytesDownloaded ?? 0) + rate * Math.max(0, now - previous) / 1000);
      if (job.bytesDownloaded < (job.bytesTotal ?? 1)) continue;
    } else if (now < job.nextAt) continue;

    if (job.phase === 'RECEIVE') {
      if (job.failWith) {
        failJob(job, device, now);
        db.deliveryJobs = db.deliveryJobs.filter((j) => j !== job);
        continue;
      }
      device.releaseReceivedVersion = job.version;
      db.deviceEvents.unshift({ id: nextId('ev'), deviceId: device.id, at: new Date(now).toISOString(), type: 'SYNC_OK', version: job.version, message: 'Đã nhận đủ tệp và đúng mã băm' });
      deviceSimEvents.emit({ type: 'delivery-received', deviceId: device.id, version: job.version, at: new Date(now).toISOString() });
      job.phase = 'ACTIVATE';
      job.startedAt = now;
      job.durationMs = ACTIVATE_MS;
      job.nextAt = now + ACTIVATE_MS;
    } else {
      device.releaseActiveVersion = job.version;
      if (device.lastError && (device.lastError.version ?? 0) <= job.version) device.lastError = null;
      db.deviceEvents.unshift({ id: nextId('ev'), deviceId: device.id, at: new Date(now).toISOString(), type: 'SYNC_OK', version: job.version, message: 'Đã kích hoạt phiên bản mới' });
      deviceSimEvents.emit({ type: 'delivery-activated', deviceId: device.id, version: job.version, at: new Date(now).toISOString() });
      db.deliveryJobs = db.deliveryJobs.filter((j) => j !== job);
    }
  }
}

export function startSimulator(intervalMs = 1_000): void {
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
  const job = db.deliveryJobs.find((item) => item.deviceId === deviceId);
  if (job && !up) job.pausedAt ??= Date.now();
  if (job && up) job.lastPolicyTickAt = Date.now();
  if (job && up && job.pausedAt !== undefined) {
    const pausedFor = Math.max(0, Date.now() - job.pausedAt);
    job.startedAt += pausedFor;
    job.nextAt += pausedFor;
    delete job.pausedAt;
  }
  const device = db.devices.find((d) => d.id === deviceId);
  if (!device) return false;
  if (up) {
    // Có mạng trở lại → heartbeat ngay lập tức (Box kết nối lại với khoảng chờ tăng dần, AD-01).
    state.nextHeartbeatAt = Date.now();
    state.failedVersion = null; // tải lại khi có mạng (SRS 3.2)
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
