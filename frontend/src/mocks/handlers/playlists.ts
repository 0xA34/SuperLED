/**
 * MSW handlers — Playlist (BE-09, NT-06).
 * - Thứ tự mục là duy nhất trong một playlist; thời lượng ảnh > 0.
 * - Chỉ media READY; media/playlist phải CÙNG đơn vị (từ chối kể cả khi gọi API trực tiếp).
 * - Sửa/xóa playlist KHÔNG đổi bản đã phát hành (ảnh chụp bất biến).
 * - Xóa playlist đang được lịch dùng → 409 kèm danh sách lịch.
 */
import { http } from 'msw';
import { addAudit, getDb, nextId, withAuth } from '../db';
import { delay, errorResponse, jsonResponse } from '../lib/delay';
import { chaosGuard, ctxReadableUnits, ctxWritableUnits, requirePermission, type ServerCtx } from './helpers';
import { markDraftChanged } from '../lib/release-ops';
import { countPlaylistReleases } from '../db/seed-usage';
import type { Playlist, PlaylistItem } from '@/shared/types/domain';

export interface PlaylistItemInput {
  mediaId?: string;
  imageDurationSec?: number | null;
}

export interface PlaylistInput {
  unitId?: string;
  name?: string;
  description?: string | null;
  items?: PlaylistItemInput[];
}

/** Kiểm tra đầu vào + trả lỗi chi tiết theo từng mục (dùng chung cho POST/PATCH). */
export function validatePlaylistInput(
  ctx: ServerCtx,
  unitId: string,
  name: string,
  items: PlaylistItemInput[],
  excludePlaylistId?: string,
): { error: Response } | { items: PlaylistItem[] } {
  const db = getDb();
  if (!unitId || !db.units.some((u) => u.id === unitId)) {
    return { error: errorResponse(400, 'UNIT_REQUIRED', 'Vui lòng chọn đơn vị sở hữu cho playlist.') };
  }
  if (!ctxWritableUnits(ctx).has(unitId)) {
    return { error: errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị sở hữu nằm ngoài phạm vi được cấp của tài khoản.') };
  }
  if (!name.trim()) {
    return { error: errorResponse(400, 'NAME_REQUIRED', 'Tên playlist không được để trống.') };
  }
  const mediaById = new Map(db.media.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const out: PlaylistItem[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (!it) continue;
    const mediaId = it.mediaId ?? '';
    const m = mediaById.get(mediaId);
    if (!m) {
      return { error: errorResponse(400, 'MEDIA_NOT_FOUND', `Mục ${i + 1}: không tìm thấy tệp media.`, { index: i, mediaId }) };
    }
    if (m.unitId !== unitId) {
      return {
        error: errorResponse(400, 'UNIT_MISMATCH', `Mục ${i + 1}: tệp “${m.name}” thuộc đơn vị khác — playlist chỉ liên kết media cùng đơn vị (NT-06).`, { index: i, mediaId }),
      };
    }
    if (m.status !== 'READY') {
      return {
        error: errorResponse(400, 'MEDIA_NOT_READY', `Mục ${i + 1}: tệp “${m.name}” chưa ở trạng thái Sẵn sàng.`, { index: i, mediaId }),
      };
    }
    if (seen.has(mediaId)) {
      return { error: errorResponse(400, 'DUPLICATE_MEDIA', `Mục ${i + 1}: tệp “${m.name}” đã có trong playlist.`, { index: i, mediaId }) };
    }
    seen.add(mediaId);
    let dur: number | null = null;
    if (m.type === 'IMAGE') {
      const raw = it.imageDurationSec ?? 10;
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0 || raw > 3600) {
        return { error: errorResponse(400, 'BAD_IMAGE_DURATION', `Mục ${i + 1}: thời lượng ảnh phải lớn hơn 0 giây.`, { index: i, mediaId }) };
      }
      dur = Math.round(raw);
    }
    out.push({ id: nextId('pli'), mediaId, position: i, imageDurationSec: dur });
  }
  void excludePlaylistId;
  return { items: out };
}

function playlistResponse(p: Playlist): Playlist {
  return { ...p, items: [...p.items].sort((a, b) => a.position - b.position) };
}

function visiblePlaylists(ctx: ServerCtx): Playlist[] {
  const readable = ctxReadableUnits(ctx);
  return getDb()
    .playlists.filter((p) => readable.has(p.unitId))
    .map(playlistResponse);
}

export const playlistHandlers = [
  /** Danh sách playlist trong phạm vi đọc; kèm số bản phát hành đang dùng (suy từ ảnh chụp). */
  http.get('*/api/v1/playlists', async ({ request }) => {
    await delay(220);
    return withAuth(request, (ctx) => {
      const chaos = chaosGuard();
      if (chaos) return chaos;
      const db = getDb();
      const lists = visiblePlaylists(ctx);
      const schedules = db.schedules;
      return jsonResponse({
        playlists: lists,
        meta: lists.map((p) => ({
          id: p.id,
          releaseCount: countPlaylistReleases(p.id, db.releases),
          usedBySchedules: schedules
            .filter((s) => s.unitId === p.unitId && s.playlistId === p.id)
            .map((s) => ({ id: s.id, title: s.title })),
        })),
      });
    });
  }),

  /** Chi tiết một playlist — ngoài phạm vi trả 404 (NT-06). */
  http.get('*/api/v1/playlists/:playlistId', async ({ request, params }) => {
    await delay(160);
    return withAuth(request, (ctx) => {
      const db = getDb();
      const p = db.playlists.find((x) => x.id === String(params.playlistId));
      if (!p || !ctxReadableUnits(ctx).has(p.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy playlist trong phạm vi của bạn.');
      }
      return jsonResponse({
        playlist: playlistResponse(p),
        meta: {
          releaseCount: countPlaylistReleases(p.id, db.releases),
          usedBySchedules: db.schedules
            .filter((s) => s.unitId === p.unitId && s.playlistId === p.id)
            .map((s) => ({ id: s.id, title: s.title })),
        },
      });
    });
  }),

  /** Tạo playlist + thứ tự mục. */
  http.post('*/api/v1/playlists', async ({ request }) => {
    await delay(260);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'playlists.manage');
      if (denied) return denied;
      const body = (await request.json().catch(() => ({}))) as PlaylistInput;
      const checked = validatePlaylistInput(ctx, String(body.unitId ?? ''), String(body.name ?? ''), body.items ?? []);
      if ('error' in checked) return checked.error;
      const db = getDb();
      const now = new Date().toISOString();
      const playlist: Playlist = {
        id: nextId('pl'),
        unitId: String(body.unitId),
        name: String(body.name).trim(),
        description: body.description?.trim() || null,
        items: checked.items,
        createdAt: now,
        updatedAt: now,
      };
      db.playlists.unshift(playlist);
      markDraftChanged(db, playlist.unitId, ctx.user.id, ctx.user.fullName);
      addAudit({ at: now, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: playlist.unitId, action: 'PLAYLIST_CREATED', targetType: 'PLAYLIST', targetId: playlist.id, targetName: playlist.name, result: 'SUCCESS', detail: `${playlist.items.length} mục` });
      return jsonResponse({ playlist: playlistResponse(playlist) }, 201);
    });
  }),

  /** Sửa playlist (tên, mô tả, thứ tự/độ dài mục). Ảnh chụp bản đã phát hành giữ nguyên. */
  http.patch('*/api/v1/playlists/:playlistId', async ({ request, params }) => {
    await delay(240);
    return withAuth(request, async (ctx) => {
      const denied = requirePermission(ctx, 'playlists.manage');
      if (denied) return denied;
      const db = getDb();
      const p = db.playlists.find((x) => x.id === String(params.playlistId));
      if (!p || !ctxReadableUnits(ctx).has(p.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy playlist trong phạm vi của bạn.');
      }
      if (!ctxWritableUnits(ctx).has(p.unitId)) {
        return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị sở hữu nằm ngoài phạm vi được cấp của tài khoản.');
      }
      const body = (await request.json().catch(() => ({}))) as PlaylistInput;
      const name = body.name !== undefined ? String(body.name) : p.name;
      const items = body.items !== undefined ? body.items : p.items.map((it) => ({ mediaId: it.mediaId, imageDurationSec: it.imageDurationSec }));
      const checked = validatePlaylistInput(ctx, p.unitId, name, items, p.id);
      if ('error' in checked) return checked.error;
      p.name = name.trim();
      if (body.description !== undefined) p.description = body.description?.trim() || null;
      p.items = checked.items;
      p.updatedAt = new Date().toISOString();
      markDraftChanged(db, p.unitId, ctx.user.id, ctx.user.fullName);
      addAudit({ at: p.updatedAt, actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: p.unitId, action: 'PLAYLIST_UPDATED', targetType: 'PLAYLIST', targetId: p.id, targetName: p.name, result: 'SUCCESS', detail: `${p.items.length} mục` });
      return jsonResponse({ playlist: playlistResponse(p) });
    });
  }),

  /** Xóa playlist: chặn khi đang được lịch dùng (trả kèm danh sách lịch). */
  http.delete('*/api/v1/playlists/:playlistId', async ({ request, params }) => {
    await delay(260);
    return withAuth(request, (ctx) => {
      const denied = requirePermission(ctx, 'playlists.manage');
      if (denied) return denied;
      const db = getDb();
      const idx = db.playlists.findIndex((x) => x.id === String(params.playlistId));
      if (idx < 0 || !ctxReadableUnits(ctx).has(db.playlists[idx]!.unitId)) {
        return errorResponse(404, 'NOT_FOUND', 'Không tìm thấy playlist trong phạm vi của bạn.');
      }
      const p = db.playlists[idx]!;
      if (!ctxWritableUnits(ctx).has(p.unitId)) {
        return errorResponse(403, 'UNIT_OUT_OF_SCOPE', 'Đơn vị sở hữu nằm ngoài phạm vi được cấp của tài khoản.');
      }
      const users = db.schedules.filter((s) => s.unitId === p.unitId && s.playlistId === p.id);
      const isDefault = db.contentDefaults.get(p.unitId)?.playlistId === p.id;
      if (users.length > 0 || isDefault) {
        return errorResponse(409, 'PLAYLIST_IN_USE', 'Playlist đang được lịch hoặc nội dung mặc định sử dụng — gỡ khỏi lịch trước khi xóa.', {
          schedules: users.map((s) => ({ id: s.id, title: s.title })),
          usedAsDefault: isDefault,
        });
      }
      db.playlists.splice(idx, 1);
      markDraftChanged(db, p.unitId, ctx.user.id, ctx.user.fullName);
      addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: ctx.user.id, actorName: ctx.user.username, unitId: p.unitId, action: 'PLAYLIST_DELETED', targetType: 'PLAYLIST', targetId: p.id, targetName: p.name, result: 'SUCCESS' });
      return jsonResponse({ deleted: true });
    });
  }),
];
