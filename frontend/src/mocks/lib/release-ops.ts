/**
 * Nghiệp vụ phát hành phía "server" mock (VH-06, BE-09):
 * - Dựng ảnh chụp nháp hiện tại của đơn vị từ playlist + lịch + nội dung mặc định + media.
 * - Đánh dấu nháp đã đổi khi sửa media/lịch/Box đích sau duyệt → quay về Chờ duyệt.
 * - Phát hành: tạo phiên bản bất biến, cấp số phiên bản RIÊNG cho từng Box, xếp hàng giao bản.
 */
import type { MockDbShape } from '../db/types';
import type { MediaFile, ReleaseDraftState, ReleaseRecord, ReleaseSnapshot, Unit } from '@/shared/types/domain';
import { buildSnapshot, snapshotHash, type SnapshotSources } from '@/shared/lib/release-snapshot';
import { addAudit } from '../db';
import { enqueueDelivery } from '../simulator/deviceSimulator';

/** Ảnh chụp nháp hiện tại của một đơn vị (media kèm hạn hiệu lực đã chuyển vào file entry). */
export function buildUnitDraftSnapshot(db: MockDbShape, unit: Unit, targetDeviceIds?: string[] | null): ReleaseSnapshot {
  const mediaForSnap: MediaFile[] = db.media;
  const src: SnapshotSources = {
    unitId: unit.id,
    timezone: unit.timezone,
    schedules: db.schedules,
    playlists: db.playlists,
    media: mediaForSnap,
    defaultContent: {
      playlistId: db.contentDefaults.get(unit.id)?.playlistId ?? null,
      text: db.contentDefaults.get(unit.id)?.text ?? null,
    },
    devices: db.devices.map((d) => ({ id: d.id, unitId: d.unitId, name: d.name, isRevoked: d.isRevoked })),
    targetDeviceIds: targetDeviceIds ?? null,
  };
  return buildSnapshot(src);
}

export function getDraftState(db: MockDbShape, unitId: string): ReleaseDraftState {
  const existing = db.draftStates.get(unitId);
  if (existing) return existing;
  const fresh: ReleaseDraftState = {
    unitId,
    status: 'DRAFT',
    authorId: 'usr-super',
    authorName: 'Hệ thống',
    updatedAt: new Date().toISOString(),
    submittedAt: null,
    submittedHash: null,
    submittedDeviceIds: [],
    approvedAt: null,
    approvedById: null,
    approvedByName: null,
    approvedHash: null,
    approvedDeviceIds: [],
    rejectedAt: null,
    rejectedByName: null,
    rejectReason: null,
    lastReleaseId: null,
    lastPublishedAt: null,
  };
  db.draftStates.set(unitId, fresh);
  return fresh;
}

/**
 * Nháp của đơn vị vừa bị sửa (media / lịch / playlist / nội dung mặc định / Box đích).
 * Nếu đang Chờ duyệt hoặc Đã duyệt mà nội dung khác ảnh chụp đã duyệt → quay về Chờ duyệt
 * và xóa quyết định duyệt cũ (VH-06 / NT-12).
 */
export function markDraftChanged(db: MockDbShape, unitId: string, actorId: string, actorName: string): void {
  const state = getDraftState(db, unitId);
  const now = new Date().toISOString();
  state.updatedAt = now;
  if (state.status === 'DRAFT' || state.status === 'REJECTED' || state.status === 'PUBLISHED') {
    state.status = 'DRAFT';
    state.authorId = actorId;
    state.authorName = actorName;
    return;
  }
  // PENDING_APPROVAL / APPROVED: so ảnh chụp với bản đã trình duyệt.
  const unit = db.units.find((u) => u.id === unitId);
  if (!unit) return;
  const snap = buildUnitDraftSnapshot(db, unit, null);
  const hash = snapshotHash(snap);
  const approvedHash = state.status === 'APPROVED' ? state.approvedHash : state.submittedHash;
  if (hash === approvedHash) return;
  state.status = 'PENDING_APPROVAL';
  state.authorId = actorId;
  state.authorName = actorName;
  state.submittedAt = now;
  state.submittedHash = hash;
  state.submittedDeviceIds = snap.targetDevices.map((d) => d.id);
  state.approvedAt = null;
  state.approvedById = null;
  state.approvedByName = null;
  state.approvedHash = null;
  state.approvedDeviceIds = [];
}

export interface PublishArgs {
  unit: Unit;
  snapshot: ReleaseSnapshot;
  actorId: string;
  actorName: string;
  approvedByName: string | null;
}

/** Phát hành: ảnh chụp bất biến + số phiên bản riêng từng Box + xếp hàng giao cho Box online. */
export function createRelease(db: MockDbShape, args: PublishArgs): ReleaseRecord {
  const { unit, snapshot, actorId, actorName, approvedByName } = args;
  const nowIso = new Date().toISOString();
  const sequence = db.releases.filter((r) => r.unitId === unit.id).length + 1;
  const id = `rel-${unit.code.toLowerCase()}-${sequence}-${Date.now().toString(36)}`;

  const deliveries = snapshot.targetDevices.map((t) => {
    const device = db.devices.find((d) => d.id === t.id);
    const version = (device?.releaseDeliveredVersion ?? 0) + 1;
    if (device) {
      device.releaseDeliveredVersion = version;
      const sim = db.sim.get(device.id);
      // Box online nhận bản mới → tải → kích hoạt; Box offline giữ "Đã giao" chờ xác nhận (C4).
      if (sim?.networkUp) enqueueDelivery(device.id, version, id);
    }
    return { deviceId: t.id, deviceName: t.name, version, deliveredAt: nowIso };
  });

  const release: ReleaseRecord = {
    id,
    unitId: unit.id,
    publishedAt: nowIso,
    publishedById: actorId,
    publishedByName: actorName,
    approvedByName,
    hash: snapshotHash(snapshot),
    snapshot,
    deliveries,
  };
  db.releases.unshift(release);

  const state = getDraftState(db, unit.id);
  state.status = 'PUBLISHED';
  state.lastReleaseId = id;
  state.lastPublishedAt = nowIso;
  state.updatedAt = nowIso;
  state.approvedAt = null;
  state.approvedById = null;
  state.approvedByName = null;
  state.approvedHash = null;
  state.approvedDeviceIds = [];
  state.submittedAt = null;
  state.submittedHash = null;
  state.submittedDeviceIds = [];

  addAudit({
    at: nowIso,
    actorType: 'USER',
    actorId,
    actorName,
    unitId: unit.id,
    action: 'RELEASE_PUBLISHED',
    targetType: 'RELEASE',
    targetId: id,
    targetName: `Bản phát hành #${sequence}`,
    result: 'SUCCESS',
    detail: `${deliveries.length} Box · ${snapshot.files.length} tệp${approvedByName ? ` · duyệt bởi ${approvedByName}` : ''}`,
  });

  return release;
}
