import { nextRuleStart } from '@/features/download-policy/logic/next-event';
import { estimateDownloadRisk } from '@/features/download-policy/logic/policy';
import { isDownloadWindow } from '@/features/download-policy/logic/policy';
/**
 * MSW handlers — Phát hành, phiên bản, duyệt (VH-06 · BE-09 · NT-12).
 * - GET /releases: danh sách đơn vị (trạng thái nháp/duyệt) + bản đã phát hành theo phạm vi đọc.
 * - GET /releases/unit/:unitId: ảnh chụp nháp, bản đang phát, diff, lỗi chặn phát hành, trạng thái duyệt.
 * - POST /releases/unit/:unitId/submit: gửi duyệt (khi cờ approvalWorkflow bật).
 * - POST /releases/unit/:unitId/approve | reject: duyệt độc lập (≠ người soạn, bắt buộc lý do khi từ chối).
 * - POST /releases/unit/:unitId/publish: kiểm tra lại mọi điều kiện + mã băm ảnh chụp + phạm vi Box (lệch → 409).
 */
import { http } from 'msw';
import { addAudit, getDb, withAuth } from '../db';
import { delay, errorResponse, jsonResponse } from '../lib/delay';
import { chaosGuard, ctxReadableUnits, requirePermission, requireWritableUnit, type ServerCtx } from './helpers';
import { buildUnitDraftSnapshot, createRelease, getDraftState } from '../lib/release-ops';
import { findPublishBlockers } from '@/shared/lib/publish-check';
import { diffRelease } from '@/shared/lib/release-diff';
import { snapshotHash } from '@/shared/lib/release-snapshot';
import { deliveryProgress, simRetryDelivery, simSetFailNextDownload } from '../simulator/deviceSimulator';
import { canAccessDevice } from './helpers';
import { canApprove, hasPermission, type AuthUser } from '@/shared/auth/permissions';
import { toAuthUser } from '../db/types';
import type { MockDbShape } from '../db/types';
import type { ReleaseDraftState, Unit } from '@/shared/types/domain';

function requireUnit(ctx: ServerCtx, unitId: string): { unit: Unit } | { error: Response } {
  const db = getDb();
  const unit = db.units.find((u) => u.id === unitId);
  if (!unit || !ctxReadableUnits(ctx).has(unitId)) {
    return { error: errorResponse(404, 'NOT_FOUND', 'Không tìm thấy đơn vị trong phạm vi của bạn.') };
  }
  return { unit };
}

function lastReleaseOf(db: MockDbShape, unitId: string) {
  const list = db.releases.filter((r) => r.unitId === unitId).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return list[0] ?? null;
}

/** Mô tả trạng thái duyệt của đơn vị — không trả mã băm kỹ thuật cho UI (chỉ trả cờ khớp/lệch). */
function draftStateDto(state: ReleaseDraftState) {
  return {
    status: state.status,
    authorId: state.authorId,
    authorName: state.authorName,
    updatedAt: state.updatedAt,
    submittedAt: state.submittedAt,
    approvedAt: state.approvedAt,
    approvedById: state.approvedById,
    approvedByName: state.approvedByName,
    approvedDeviceIds: state.approvedDeviceIds,
    rejectedAt: state.rejectedAt,
    rejectedByName: state.rejectedByName,
    rejectReason: state.rejectReason,
    lastReleaseId: state.lastReleaseId,
    lastPublishedAt: state.lastPublishedAt,
  };
}

function blockersFor(db: MockDbShape, unit: Unit) {
  const playlistById = new Map(db.playlists.map((p) => [p.id, p]));
  const mediaById = new Map(db.media.map((m) => [m.id, m]));
  return findPublishBlockers({
    unitId: unit.id,
    schedules: db.schedules.filter((s) => s.unitId === unit.id),
    playlists: db.playlists
      .filter((p) => p.unitId === unit.id)
      .map((p) => ({
        id: p.id,
        unitId: p.unitId,
        name: p.name,
        items: p.items.map((it) => {
          const m = mediaById.get(it.mediaId);
          return {
            mediaId: it.mediaId,
            media: m
              ? {
                  id: m.id, unitId: m.unitId, name: m.name, type: m.type, status: m.status,
                  expiryStartAt: m.expiry?.startAt ?? null, expiryEndAt: m.expiry?.endAt ?? null,
                }
              : null,
          };
        }),
      })),
    defaultContent: { playlistId: db.contentDefaults.get(unit.id)?.playlistId ?? null, text: db.contentDefaults.get(unit.id)?.text ?? null },
    devices: db.devices.map((d) => ({ id: d.id, unitId: d.unitId, name: d.name, revoked: d.isRevoked })),
    now: Date.now(),
  });
  void playlistById;
}

function unitReleasePayload(db: MockDbShape, unit: Unit, ctx: ServerCtx, historyPage = 1) {
  const state = getDraftState(db, unit.id);
  const active = lastReleaseOf(db, unit.id);
  const draft = buildUnitDraftSnapshot(db, unit, null);
  const unitName = unit.name;
  const diff = diffRelease({
    active,
    draft,
    unitNames: {
      activeId: active?.snapshot.unitId ?? unit.id,
      activeName: active ? (db.units.find((u) => u.id === active.snapshot.unitId)?.name ?? unitName) : unitName,
      draftId: unit.id,
      draftName: unitName,
    },
  });
  return {
    unit: { id: unit.id, name: unit.name, timezone: unit.timezone, approvalWorkflow: unit.features.approvalWorkflow },
    draftState: draftStateDto(state),
    draft: {
      playlistCount: draft.playlists.length,
      scheduleCount: draft.schedules.length,
      fileCount: draft.files.length,
      targetDeviceCount: draft.targetDevices.length,
      hashSuffix: snapshotHash(draft).slice(0, 8),
    },
    active: active
      ? {
          id: active.id,
          publishedAt: active.publishedAt,
          publishedByName: active.publishedByName,
          approvedByName: active.approvedByName,
          versionByDevice: active.deliveries.filter((d) => canAccessDevice(ctx, d.deviceId, unit.id)),
          fileCount: active.snapshot.files.length,
          scheduleCount: active.snapshot.schedules.length,
        }
      : null,
    diff: {
      ...diff,
      addedTargets: diff.addedTargets.filter((d) => canAccessDevice(ctx, d.id, unit.id)),
      removedTargets: diff.removedTargets.filter((d) => canAccessDevice(ctx, d.id, unit.id)),
      affectedDeviceIds: diff.affectedDeviceIds.filter((id) => canAccessDevice(ctx, id, unit.id)),
      affectedDeviceCount: diff.affectedDeviceIds.filter((id) => canAccessDevice(ctx, id, unit.id)).length,
    },
    history: db.releases.filter((r) => r.unitId === unit.id).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice((historyPage - 1) * 20, historyPage * 20).map((r) => ({ id: r.id, publishedAt: r.publishedAt, publishedByName: r.publishedByName, approvedByName: r.approvedByName, fileCount: r.snapshot.files.length, deviceCount: r.deliveries.length, hash: r.hash })),
    historyPage,
    historyTotal: db.releases.filter((r) => r.unitId === unit.id).length,
    deliveryProgress: db.deliveryJobs.filter((job) => db.devices.some((d) => d.id === job.deviceId && d.unitId === unit.id && canAccessDevice(ctx, d.id, d.unitId))).map((job) => {
      const now = Date.now(); const policy = unit.features.downloadPolicy ? db.downloadPolicies.find((p) => p.unitId === unit.id) : undefined;
      const waitingWindow = job.phase === 'RECEIVE' && !!policy && !isDownloadWindow(policy, now, unit.timezone);
      const release = db.releases.find((r) => r.id === job.releaseId);
      const neededAt = waitingWindow && release ? nextRuleStart(release.snapshot.schedules, unit.id, job.deviceId, unit.timezone, now) : null;
      const remainingBytes = Math.max(0, (job.bytesTotal ?? 0) - (job.bytesDownloaded ?? 0));
      const activeDevices = Math.max(1, db.deliveryJobs.filter((j) => j.phase === 'RECEIVE' && db.devices.some((d) => d.id === j.deviceId && d.unitId === unit.id && db.sim.get(d.id)?.networkUp)).length);
      const riskLate = !!(policy && neededAt !== null && estimateDownloadRisk({policy, tz:unit.timezone, now, neededAt, remainingBytes, activeDevices}).atRisk);
      return { deviceId: job.deviceId, version: job.version, phase: job.phase, progress: deliveryProgress(job), waitingWindow, remainingBytes, riskLate };
    }),
    blockers: blockersFor(db, unit),
  };
}

export const releaseHandlers = [
  /** Điều khiển mô phỏng, chỉ cho mock; kiểm tra quyền và phạm vi thiết bị. */
  http.post('*/api/v1/releases/sim/:deviceId', async ({ request, params }) => {
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'devices.edit');
      if (denied) return denied;
      const device = getDb().devices.find((d) => d.id === String(params.deviceId));
      if (!device || !canAccessDevice(ctx, device.id, device.unitId)) return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy thiết bị.');
      const scopeDenied = requireWritableUnit(ctx, device.unitId);
      if (scopeDenied) return scopeDenied;
      const body = await request.json().catch(() => ({})) as { mode?: string };
      if (body.mode === 'retry') simRetryDelivery(device.id);
      else if (body.mode === 'CHECKSUM_MISMATCH' || body.mode === 'MISSING_FILE') simSetFailNextDownload(device.id, body.mode);
      else if (body.mode === 'off') simSetFailNextDownload(device.id, null);
      else return errorResponse(400, 'BAD_MODE', 'Chế độ mô phỏng không hợp lệ.');
      return jsonResponse({ ok: true });
    });
  }),

  /** Danh sách đơn vị có nội dung phát hành trong phạm vi đọc. */
  http.get('*/api/v1/releases', async ({ request }) => {
    await delay(240);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const db = getDb();
      const readable = ctxReadableUnits(ctx);
      const units = db.units.filter((u) => readable.has(u.id) && u.id !== 'u-root');
      return jsonResponse({
        units: units.map((u) => {
          const state = getDraftState(db, u.id);
          const active = lastReleaseOf(db, u.id);
          const blockers = blockersFor(db, u);
          return {
            unitId: u.id,
            unitName: u.name,
            timezone: u.timezone,
            approvalWorkflow: u.features.approvalWorkflow,
            status: state.status,
            authorName: state.authorName,
            updatedAt: state.updatedAt,
            lastPublishedAt: active?.publishedAt ?? null,
            activeReleaseId: active?.id ?? null,
            blockerCount: blockers.errors.length,
            warningCount: blockers.warnings.length,
            deviceCount: db.devices.filter((d) => d.unitId === u.id && !d.isRevoked).length,
          };
        }),
      });
    });
  }),

  /** Chi tiết một đơn vị: nháp, bản đang phát, diff, lỗi chặn, trạng thái duyệt. */
  http.get('*/api/v1/releases/unit/:unitId', async ({ request, params }) => {
    await delay(220);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const found = requireUnit(ctx, String(params.unitId));
      if ('error' in found) return found.error;
      const requested = Number(new URL(request.url).searchParams.get('historyPage') ?? '1');
      const page = Number.isSafeInteger(requested) && requested >= 1 ? requested : 1;
      return jsonResponse(unitReleasePayload(getDb(), found.unit, ctx, page));
    });
  }),

  /** Gửi duyệt: chỉ khi đơn vị bật cờ approvalWorkflow. Ghi ảnh chụp đã trình (mã băm + phạm vi Box). */
  http.post('*/api/v1/releases/unit/:unitId/submit', async ({ request, params }) => {
    await delay(280);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'releases.publish');
      if (denied) return denied;
      const unitIdOf = String(params.unitId);
      const found = requireUnit(ctx, unitIdOf);
      if ('error' in found) return found.error;
      const { unit } = found;
      const scopeDenied = requireWritableUnit(ctx, unit.id);
      if (scopeDenied) return scopeDenied;
      if (ctx.role === 'OPERATOR' && !ctx.user.fullUnitAccess) return errorResponse(403, 'FORBIDDEN', 'Phát hành toàn đơn vị yêu cầu quyền truy cập đầy đủ đơn vị.');
      if (!unit.features.approvalWorkflow) {
        return errorResponse(400, 'APPROVAL_NOT_ENABLED', 'Đơn vị không bật quy trình duyệt — hãy phát hành trực tiếp sau khi xem lại.');
      }
      const db = getDb();
      const state = getDraftState(db, unitIdOf);
      const blockers = blockersFor(db, unit);
      if (blockers.errors.length > 0) {
        return errorResponse(422, 'PUBLISH_BLOCKED', 'Không thể gửi duyệt khi còn lỗi chặn phát hành.', { blockers });
      }
      const snap = buildUnitDraftSnapshot(db, unit, null);
      const now = new Date().toISOString();
      state.status = 'PENDING_APPROVAL';
      state.authorId = ctx.user.id;
      state.authorName = ctx.user.fullName;
      state.updatedAt = now;
      state.submittedAt = now;
      state.submittedHash = snapshotHash(snap);
      state.submittedDeviceIds = snap.targetDevices.map((d) => d.id);
      state.approvedAt = null;
      state.approvedById = null;
      state.approvedByName = null;
      state.approvedHash = null;
      state.approvedDeviceIds = [];
      state.rejectedAt = null;
      state.rejectedByName = null;
      state.rejectReason = null;
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: unit.id, action: 'RELEASE_SUBMITTED', targetType: 'RELEASE', targetId: state.lastReleaseId ?? unit.id, targetName: `Nháp ${unit.name}`, result: 'SUCCESS', detail: `${snap.targetDevices.length} Box mục tiêu` });
      return jsonResponse(unitReleasePayload(db, unit, ctx));
    });
  }),

  /** Duyệt: người duyệt ≠ người soạn (VH-06), chỉ khi đang Chờ duyệt. */
  http.post('*/api/v1/releases/unit/:unitId/approve', async ({ request, params }) => {
    await delay(260);
    return withAuth(request, (ctx) => {
      const unitIdOf = String(params.unitId);
      const found = requireUnit(ctx, unitIdOf);
      if ('error' in found) return found.error;
      const { unit } = found;
      const scopeDenied = requireWritableUnit(ctx, unit.id);
      if (scopeDenied) return scopeDenied;
      if (ctx.role === 'OPERATOR' && !ctx.user.fullUnitAccess) return errorResponse(403, 'FORBIDDEN', 'Phát hành toàn đơn vị yêu cầu quyền truy cập đầy đủ đơn vị.');
      const db = getDb();
      const state = getDraftState(db, unit.id);
      const auth: AuthUser = toAuthUser(ctx.user);
      const verdict = canApprove(auth, { authorId: state.authorId, status: state.status });
      if (!verdict.allowed) {
        return errorResponse(403, 'FORBIDDEN', verdict.reasonKey === 'perm.reason.selfApprove' ? 'Người duyệt phải khác người soạn bản nháp (VH-06).' : 'Không đủ điều kiện duyệt bản này.', { reasonKey: verdict.reasonKey });
      }
      // So mã băm ảnh chụp đã trình — lệch nghĩa là nháp đã bị sửa sau khi gửi duyệt → vẫn Chờ duyệt.
      const snap = buildUnitDraftSnapshot(db, unit, null);
      if (snapshotHash(snap) !== state.submittedHash) {
        return errorResponse(409, 'APPROVAL_STALE', 'Bản nháp đã thay đổi — vui lòng gửi duyệt lại.');
      }
      const now = new Date().toISOString();
      state.status = 'APPROVED';
      state.approvedAt = now;
      state.approvedById = ctx.user.id;
      state.approvedByName = ctx.user.fullName;
      state.approvedHash = state.submittedHash;
      state.approvedDeviceIds = snap.targetDevices.map((d) => d.id);
      state.updatedAt = now;
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: unit.id, action: 'RELEASE_APPROVED', targetType: 'RELEASE', targetId: state.lastReleaseId ?? unit.id, targetName: `Nháp ${unit.name}`, result: 'SUCCESS', detail: `Người soạn: ${state.authorName} · ${state.approvedDeviceIds.length} Box` });
      return jsonResponse(unitReleasePayload(db, unit, ctx));
    });
  }),

  /** Từ chối duyệt — bắt buộc lý do; ghi nhật ký (VH-06). */
  http.post('*/api/v1/releases/unit/:unitId/reject', async ({ request, params }) => {
    await delay(240);
    return withAuth(request, async (ctx) => {
      const unitIdOf = String(params.unitId);
      const found = requireUnit(ctx, unitIdOf);
      if ('error' in found) return found.error;
      const { unit } = found;
      const scopeDenied = requireWritableUnit(ctx, unit.id);
      if (scopeDenied) return scopeDenied;
      if (ctx.role === 'OPERATOR' && !ctx.user.fullUnitAccess) return errorResponse(403, 'FORBIDDEN', 'Phát hành toàn đơn vị yêu cầu quyền truy cập đầy đủ đơn vị.');
      const body = (await request.json().catch(() => ({}))) as { reason?: string };
      const reason = (body.reason ?? '').trim();
      if (!reason) return errorResponse(400, 'REASON_REQUIRED', 'Vui lòng nhập lý do từ chối (bắt buộc theo VH-06).');
      const db = getDb();
      const state = getDraftState(db, unit.id);
      const auth = toAuthUser(ctx.user);
      const verdict = canApprove(auth, { authorId: state.authorId, status: state.status });
      if (!verdict.allowed) {
        return errorResponse(403, 'FORBIDDEN', 'Chỉ người có quyền duyệt độc lập mới được từ chối.', { reasonKey: verdict.reasonKey });
      }
      const now = new Date().toISOString();
      state.status = 'REJECTED';
      state.rejectedAt = now;
      state.rejectedByName = ctx.user.fullName;
      state.rejectReason = reason;
      state.updatedAt = now;
      state.approvedAt = null;
      state.approvedById = null;
      state.approvedByName = null;
      state.approvedHash = null;
      state.approvedDeviceIds = [];
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: unit.id, action: 'RELEASE_REJECTED', targetType: 'RELEASE', targetId: state.lastReleaseId ?? unit.id, targetName: `Nháp ${unit.name}`, result: 'SUCCESS', detail: reason });
      return jsonResponse(unitReleasePayload(db, unit, ctx));
    });
  }),

  /**
   * Phát hành (NT-12):
   * - Cờ duyệt bật → chỉ phát hành ĐÚNG bản đã duyệt: so mã băm ảnh chụp + phạm vi Box (lệch → 409).
   * - Cờ duyệt tắt → phát hành trực tiếp sau bước xem lại.
   * - Luôn kiểm tra lại lịch/xung đột/media READY/đơn vị bằng findPublishBlockers.
   */
  http.post('*/api/v1/releases/unit/:unitId/publish', async ({ request, params }) => {
    await delay(340);
    return withAuth(request, (ctx) => {
      const denied = requirePermission(ctx, 'releases.publish');
      if (denied) return denied;
      const unitIdOf = String(params.unitId);
      const found = requireUnit(ctx, unitIdOf);
      if ('error' in found) return found.error;
      const { unit } = found;
      const scopeDenied = requireWritableUnit(ctx, unit.id);
      if (scopeDenied) return scopeDenied;
      if (ctx.role === 'OPERATOR' && !ctx.user.fullUnitAccess) return errorResponse(403, 'FORBIDDEN', 'Phát hành toàn đơn vị yêu cầu quyền truy cập đầy đủ đơn vị.');
      const db = getDb();
      const state = getDraftState(db, unit.id);

      const blockers = blockersFor(db, unit);
      if (blockers.errors.length > 0) {
        return errorResponse(422, 'PUBLISH_BLOCKED', 'Bản nháp còn lỗi chặn phát hành — sửa hết rồi thử lại.', { blockers });
      }

      let approvedByName: string | null = null;
      if (unit.features.approvalWorkflow) {
        if (state.status !== 'APPROVED') {
          const msg =
            state.status === 'PENDING_APPROVAL'
              ? 'Bản nháp đang Chờ duyệt — chỉ phát hành được sau khi người có quyền duyệt đồng ý.'
              : state.status === 'REJECTED'
                ? 'Bản nháp đã bị từ chối — sửa theo lý do rồi gửi duyệt lại.'
                : 'Bản nháp chưa được gửi duyệt.';
          return errorResponse(409, 'NOT_APPROVED', msg, { draftStatus: state.status });
        }
        const snap = buildUnitDraftSnapshot(db, unit, null);
        const hash = snapshotHash(snap);
        const deviceIds = snap.targetDevices.map((d) => d.id).sort().join(',');
        const approvedIds = [...state.approvedDeviceIds].sort().join(',');
        if (hash !== state.approvedHash || deviceIds !== approvedIds) {
          // Nháp/Box đích đã đổi sau khi duyệt → quay về Chờ duyệt, từ chối phát hành (409).
          state.status = 'PENDING_APPROVAL';
          state.approvedAt = null;
          state.approvedById = null;
          state.approvedByName = null;
          state.approvedHash = null;
          state.approvedDeviceIds = [];
          state.updatedAt = new Date().toISOString();
          return errorResponse(409, 'APPROVAL_STALE', 'Nội dung hoặc phạm vi Box đã thay đổi sau khi duyệt — bản nháp quay về Chờ duyệt.', { draftStatus: 'PENDING_APPROVAL' });
        }
        approvedByName = state.approvedByName;
      } else if (!hasPermission(ctx.role, 'releases.publish')) {
        return errorResponse(403, 'FORBIDDEN', 'Vai trò hiện tại không có quyền phát hành.');
      }

      const targets = state.approvedDeviceIds.length > 0 && unit.features.approvalWorkflow ? state.approvedDeviceIds : null;
      const snapshot = buildUnitDraftSnapshot(db, unit, targets);
      const release = createRelease(db, { unit, snapshot, actorId: ctx.user.id, actorName: ctx.user.fullName, approvedByName });
      return jsonResponse({ ...unitReleasePayload(db, unit, ctx), release }) ;
    });
  }),
];
