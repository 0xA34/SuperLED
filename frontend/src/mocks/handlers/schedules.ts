/**
 * MSW handlers — Lịch phát (BE-09, FE-04, NT-02/NT-06) + nội dung mặc định của đơn vị (SRS 2.3).
 * - Validate bằng `validateSchedule` (chung với Web): start = end bị từ chối, thứ 1–7, endDate ≥ startDate.
 * - Xung đột KHÔNG chặn lưu lịch (Web cảnh báo, timeline hiển thị) — server từ chối ở bước PHÁT HÀNH.
 * - Operator chỉ gán lịch riêng cho thiết bị được giao; gán cả đơn vị cần `canAssignUnitSchedule` → 403.
 * - Lịch/thiết bị/playlist phải cùng đơn vị (NT-06).
 */
import { http } from 'msw';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { delay, errorResponse, jsonResponse } from '../lib/delay';
import { canAccessDevice, chaosGuard, ctxReadableUnits, ctxWritableUnits, requirePermission, type ServerCtx } from './helpers';
import { markDraftChanged } from '../lib/release-ops';
import { validateSchedule } from '@/shared/schedule-engine';
import { canAssignUnitSchedule, canTargetDevice, type AuthUser } from '@/shared/auth/permissions';
import { toAuthUser } from '../db/types';
import type { Schedule } from '@/shared/types/domain';

interface ScheduleBody {
  campaign?: string | null;
  unitId?: string;
  title?: string;
  scope?: 'device' | 'unit';
  deviceId?: string | null;
  priority?: Schedule['priority'];
  days?: number[];
  startDate?: string | null;
  endDate?: string | null;
  startMin?: number;
  endMin?: number;
  playlistId?: string;
  enabled?: boolean;
}

function toAuth(ctx: ServerCtx): AuthUser {
  return toAuthUser(ctx.user);
}

/** Kiểm tra nghiệp vụ phía server cho một lịch (mới hoặc sửa). Trả Response lỗi hoặc null. */
function checkSchedule(ctx: ServerCtx, body: Required<ScheduleBody>, existingId?: string): Response | null {
  const db = getDb();
  const v = validateSchedule({ ...body, startDate: body.startDate, endDate: body.endDate, deviceId: body.deviceId });
  if (!v.ok) {
    const first = v.issues[0]!;
    const messages: Record<string, string> = {
      START_EQUALS_END: 'Giờ bắt đầu và giờ kết thúc không được trùng nhau.',
      BAD_DATE_ORDER: 'Ngày kết thúc phải từ ngày bắt đầu trở đi.',
      BAD_DAYS: 'Thứ phải nằm trong 1–7 (T2–CN).',
      BAD_TIME: 'Giờ phải nằm trong 00:00–23:59.',
      UNIT_REQUIRED: 'Thiếu đơn vị.',
      SCOPE_DEVICE_REQUIRED: 'Lịch riêng cần chọn thiết bị.',
      TITLE_REQUIRED: 'Thiếu tên lịch.',
      PLAYLIST_REQUIRED: 'Lịch phải chọn playlist.',
      BAD_DATE_FORMAT: 'Ngày không đúng định dạng YYYY-MM-DD.',
      BAD_PRIORITY: 'Mức ưu tiên không hợp lệ.',
    };
    return errorResponse(400, first.code, messages[first.code] ?? 'Lịch không hợp lệ.', { issues: v.issues.map((i) => i.code) });
  }
  if (!ctxWritableUnits(ctx).has(body.unitId)) {
    return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị nằm ngoài phạm vi được cấp của tài khoản.');
  }
  const auth = toAuth(ctx);
  const device = body.scope === 'device' ? db.devices.find((d) => d.id === body.deviceId) : null;

  if (body.scope === 'unit') {
    if (!canAssignUnitSchedule(auth, body.unitId, true)) {
      return errorResponse(403, 'FORBIDDEN', 'Gán lịch cho cả đơn vị cần quyền trên toàn bộ phạm vi đơn vị (SRS 2.2).');
    }
  } else {
    if (!device || device.isRevoked) {
      return errorResponse(400, 'DEVICE_NOT_FOUND', 'Không tìm thấy thiết bị cho lịch riêng.');
    }
    if (device.unitId !== body.unitId) {
      return errorResponse(400, 'UNIT_MISMATCH', 'Thiết bị phải thuộc cùng đơn vị với lịch (mục 4).');
    }
    if (!canTargetDevice(auth, device.id) || !canAccessDevice(ctx, device.id, device.unitId)) {
      return errorResponse(403, 'FORBIDDEN', 'Operator chỉ gán lịch cho thiết bị được giao (SRS 2.2).');
    }
  }

  const playlist = db.playlists.find((p) => p.id === body.playlistId);
  if (!playlist) return errorResponse(400, 'PLAYLIST_NOT_FOUND', 'Không tìm thấy playlist.');
  if (playlist.unitId !== body.unitId) {
    return errorResponse(400, 'UNIT_MISMATCH', 'Playlist phải thuộc cùng đơn vị với lịch (NT-06).');
  }

  // Lịch đơn vị đã tắt → không chặn (trùng khung giờ với lịch đã tắt không phải xung đột — engine bỏ qua).
  void existingId;
  return null;
}

function visibleSchedules(ctx: ServerCtx): Schedule[] {
  const db = getDb();
  const readable = ctxReadableUnits(ctx);
  return db.schedules.filter((s) => {
    if (!readable.has(s.unitId)) return false;
    if (s.scope === 'device' && s.deviceId) {
      // Operator chỉ thấy lịch thiết bị được giao; lịch có thiết bị đã rời danh sách vẫn hiển thị cho admin.
      if (ctx.role === 'OPERATOR') return canAccessDevice(ctx, s.deviceId, s.unitId);
    }
    return true;
  });
}

export const scheduleHandlers = [
  /** Danh sách lịch trong phạm vi đọc. */
  http.get('*/api/v1/schedules', async ({ request }) => {
    await delay(200);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const db = getDb();
      return jsonResponse({
        schedules: visibleSchedules(ctx),
        defaultContent: Object.fromEntries(db.contentDefaults),
      });
    });
  }),

  /** Tạo lịch. */
  http.post('*/api/v1/schedules', async ({ request }) => {
    await delay(260);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'schedules.manage');
      if (denied) return denied;
      const raw = (await request.json().catch(() => ({}))) as ScheduleBody;
      const body: Required<ScheduleBody> = {
        campaign: typeof raw.campaign === 'string' ? raw.campaign.trim().slice(0,120) || null : null,
        unitId: String(raw.unitId ?? ''),
        title: String(raw.title ?? '').trim(),
        scope: raw.scope === 'device' ? 'device' : 'unit',
        deviceId: raw.scope === 'device' ? (raw.deviceId ?? null) : null,
        priority: raw.priority ?? 'MEDIUM',
        days: Array.isArray(raw.days) ? raw.days : [],
        startDate: raw.startDate ?? null,
        endDate: raw.endDate ?? null,
        startMin: Number(raw.startMin),
        endMin: Number(raw.endMin),
        playlistId: String(raw.playlistId ?? ''),
        enabled: raw.enabled !== false,
      };
      const bad = checkSchedule(ctx, body);
      if (bad) return bad;
      const db = getDb();
      const now = new Date().toISOString();
      const schedule: Schedule = { id: nextId('sch'), ...body, createdAt: now, updatedAt: now };
      db.schedules.push(schedule);
      markDraftChanged(db, schedule.unitId, ctx.user.id, ctx.user.fullName);
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: schedule.unitId, action: 'SCHEDULE_CREATED', targetType: 'SCHEDULE', targetId: schedule.id, targetName: schedule.title, result: 'SUCCESS', detail: schedule.scope === 'unit' ? 'Cả đơn vị' : `Thiết bị ${schedule.deviceId}` });
      return jsonResponse({ schedule }, 201);
    });
  }),

  /** Sửa lịch. */
  http.patch('*/api/v1/schedules/:scheduleId', async ({ request, params }) => {
    await delay(240);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'schedules.manage');
      if (denied) return denied;
      const db = getDb();
      const s = db.schedules.find((x) => x.id === String(params.scheduleId));
      if (!s || !ctxReadableUnits(ctx).has(s.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy lịch trong phạm vi của bạn.');
      }
      const raw = (await request.json().catch(() => ({}))) as ScheduleBody;
      const merged: Required<ScheduleBody> = {
        campaign: raw.campaign !== undefined ? (typeof raw.campaign === 'string' ? raw.campaign.trim().slice(0,120) || null : null) : s.campaign ?? null,
        unitId: s.unitId,
        title: raw.title !== undefined ? String(raw.title).trim() : s.title,
        scope: raw.scope === 'device' || raw.scope === 'unit' ? raw.scope : s.scope,
        deviceId: raw.scope === 'device' ? (raw.deviceId ?? null) : raw.scope === 'unit' ? null : s.deviceId,
        priority: raw.priority ?? s.priority,
        days: raw.days !== undefined && Array.isArray(raw.days) ? raw.days : s.days,
        startDate: raw.startDate !== undefined ? raw.startDate : s.startDate,
        endDate: raw.endDate !== undefined ? raw.endDate : s.endDate,
        startMin: raw.startMin !== undefined ? Number(raw.startMin) : s.startMin,
        endMin: raw.endMin !== undefined ? Number(raw.endMin) : s.endMin,
        playlistId: raw.playlistId !== undefined ? String(raw.playlistId) : s.playlistId,
        enabled: raw.enabled !== undefined ? raw.enabled : s.enabled,
      };
      const bad = checkSchedule(ctx, merged, s.id);
      if (bad) return bad;
      Object.assign(s, merged, { updatedAt: new Date().toISOString() });
      markDraftChanged(db, s.unitId, ctx.user.id, ctx.user.fullName);
      addAudit({ at: s.updatedAt, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: s.unitId, action: 'SCHEDULE_UPDATED', targetType: 'SCHEDULE', targetId: s.id, targetName: s.title, result: 'SUCCESS' });
      return jsonResponse({ schedule: s });
    });
  }),

  /** Xóa lịch. */
  http.delete('*/api/v1/schedules/:scheduleId', async ({ request, params }) => {
    await delay(220);
    return withAuth(request, (ctx) => {
      const denied = requirePermission(ctx, 'schedules.manage');
      if (denied) return denied;
      const db = getDb();
      const idx = db.schedules.findIndex((x) => x.id === String(params.scheduleId));
      if (idx < 0 || !ctxReadableUnits(ctx).has(db.schedules[idx]!.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy lịch trong phạm vi của bạn.');
      }
      const s = db.schedules[idx]!;
      if (!ctxWritableUnits(ctx).has(s.unitId)) {
        return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị nằm ngoài phạm vi được cấp của tài khoản.');
      }
      if (s.scope === 'unit' && !canAssignUnitSchedule(toAuth(ctx), s.unitId, true)) {
        return errorResponse(403, 'FORBIDDEN', 'Cần quyền trên toàn bộ phạm vi đơn vị để xóa lịch cả đơn vị.');
      }
      db.schedules.splice(idx, 1);
      markDraftChanged(db, s.unitId, ctx.user.id, ctx.user.fullName);
      addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: s.unitId, action: 'SCHEDULE_DELETED', targetType: 'SCHEDULE', targetId: s.id, targetName: s.title, result: 'SUCCESS' });
      return jsonResponse({ deleted: true });
    });
  }),

  /** Nội dung mặc định của đơn vị (SRS 2.3): playlist hoặc dòng chữ; dùng khi không có lịch hiệu lực. */
  http.put('*/api/v1/units/:unitId/default-content', async ({ request, params }) => {
    await delay(220);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'schedules.manage');
      if (denied) return denied;
      const db = getDb();
      const unitId = String(params.unitId);
      const unit = db.units.find((u) => u.id === unitId);
      if (!unit) return errorResponse(404, 'UNIT_NOT_FOUND', 'Không tìm thấy đơn vị.');
      if (!ctxWritableUnits(ctx).has(unitId)) {
        return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị nằm ngoài phạm vi được cấp của tài khoản.');
      }
      const body = (await request.json().catch(() => ({}))) as { playlistId?: string | null; text?: string | null };
      const playlistId = body.playlistId ?? null;
      const text = (body.text ?? '').trim() || null;
      if (playlistId) {
        const pl = db.playlists.find((p) => p.id === playlistId);
        if (!pl) return errorResponse(400, 'PLAYLIST_NOT_FOUND', 'Không tìm thấy playlist.');
        if (pl.unitId !== unitId) return errorResponse(400, 'UNIT_MISMATCH', 'Playlist phải thuộc cùng đơn vị (NT-06).');
      }
      const now = new Date().toISOString();
      db.contentDefaults.set(unitId, { playlistId, text, updatedAt: now });
      markDraftChanged(db, unitId, ctx.user.id, ctx.user.fullName);
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId, action: 'DEFAULT_CONTENT_UPDATED', targetType: 'UNIT', targetId: unitId, targetName: unit.name, result: 'SUCCESS' });
      return jsonResponse({ defaultContent: db.contentDefaults.get(unitId) });
    });
  }),
];
