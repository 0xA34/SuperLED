/**
 * C2 — So sánh bản đang phát (active) với bản nháp (draft): VH-06, NT-12.
 * HÀM THUẦN: nêu file thêm/gỡ/thay, giờ thay đổi, đơn vị, số Box bị ảnh hưởng.
 */
import type { ReleaseRecord, ReleaseSnapshot } from '@/shared/types/domain';
import type { ScheduleRule } from '@/shared/schedule-engine';


export type DiffFileChange = 'ADDED' | 'REMOVED' | 'REPLACED' | 'UNCHANGED';

export interface FileDiff {
  mediaId: string;
  name: string;
  change: DiffFileChange;
  /** Media cũ bị thay (khi change = REPLACED) — theo cùng vị trí trong playlist. */
  replacedMediaId?: string;
  oldName?: string;
}

export interface ScheduleDiff {
  id: string;
  title: string;
  change: 'ADDED' | 'REMOVED' | 'CHANGED';
  /** Các điểm thay đổi: ngày giờ / thứ / ưu tiên / phạm vi / playlist / bật-tắt. */
  fields: string[];
}

export interface ReleaseDiff {
  /** Đơn vị có đổi (so tên hoặc id) — giữ id + tên hai phía. */
  unit: { from: { id: string; name: string }; to: { id: string; name: string }; changed: boolean };
  files: FileDiff[];
  fileCounts: { added: number; removed: number; replaced: number };
  schedules: ScheduleDiff[];
  /** Box mới thêm vào phạm vi đích so với bản đang phát. */
  addedTargets: { id: string; name: string }[];
  removedTargets: { id: string; name: string }[];
  /** Số Box bị ảnh hưởng (thay đổi nội dung/lịch, hoặc thêm/mất khỏi phạm vi). */
  affectedDeviceCount: number;
  /** Tham số để UI hiển thị danh sách Box ảnh hưởng. */
  affectedDeviceIds: string[];
  /** Tham chiếu bản đang phát (null = đơn vị chưa phát hành lần nào). */
  activeReleaseId: string | null;
  activePublishedAt: string | null;
}

export interface DiffInput {
  /** Bản đã phát hành gần nhất của đơn vị (null = chưa phát hành lần nào). */
  active: ReleaseRecord | null;
  draft: ReleaseSnapshot;
  unitNames: { activeId: string; activeName: string; draftId: string; draftName: string };
}

function describeScheduleChange(a: ScheduleRule, b: ScheduleRule): string[] {
  const fields: string[] = [];
  if (a.title !== b.title) fields.push('title');
  if ((a.campaign ?? null) !== (b.campaign ?? null)) fields.push('campaign');
  if (a.priority !== b.priority) fields.push('priority');
  if (a.startMin !== b.startMin || a.endMin !== b.endMin) fields.push('time');
  if (a.days.join(',') !== b.days.join(',')) fields.push('days');
  if (a.startDate !== b.startDate || a.endDate !== b.endDate) fields.push('dateRange');
  if (a.scope !== b.scope || a.deviceId !== b.deviceId) fields.push('scope');
  if (a.playlistId !== b.playlistId) fields.push('playlist');
  if (a.enabled !== b.enabled) fields.push('enabled');
  return fields;
}

export function diffRelease(input: DiffInput): ReleaseDiff {
  const { active, draft, unitNames } = input;
  const activeSnap = active?.snapshot ?? null;

  // ---- Files: cùng mediaId + cùng sha256/kích thước → không đổi; mất → REMOVED; mới → ADDED;
  //      cùng "vai trò" vị trí (playlist + position) nhưng mediaId khác → REPLACED.
  const oldFiles = new Map((activeSnap?.files ?? []).map((f) => [f.mediaId, f]));
  const newFiles = new Map(draft.files.map((f) => [f.mediaId, f]));

  const fileDiffs: FileDiff[] = [];
  const added: string[] = [];
  const removed: string[] = [];
  const replacedOld = new Set<string>();
  const replacedPairs: { newId: string; oldId: string; oldName: string; newName: string }[] = [];

  for (const f of draft.files) {
    if (!oldFiles.has(f.mediaId)) added.push(f.mediaId);
  }
  for (const f of activeSnap?.files ?? []) {
    if (!newFiles.has(f.mediaId)) removed.push(f.mediaId);
  }

  // Ghép cặp file thay thế theo vị trí (playlistId + position) giữa bản cũ và nháp.
  const oldSlot = new Map<string, string>();
  for (const p of activeSnap?.playlists ?? []) {
    for (const it of p.items) oldSlot.set(`${p.id}#${it.position}`, it.mediaId);
  }
  for (const p of draft.playlists) {
    for (const it of p.items) {
      const prevId = oldSlot.get(`${p.id}#${it.position}`);
      if (!prevId || prevId === it.mediaId) continue;
      if (removed.includes(prevId) && added.includes(it.mediaId) && !replacedOld.has(prevId)) {
        replacedOld.add(prevId);
        replacedPairs.push({ newId: it.mediaId, oldId: prevId, oldName: oldFiles.get(prevId)?.name ?? prevId, newName: it.name });
      }
    }
  }
  const replacedNew = new Set(replacedPairs.map((r) => r.newId));

  // Thay nội dung của cùng một mediaId (kích thước/mã băm đổi) → REPLACED (in-place).
  const modified = new Set<string>();
  for (const [id, f] of newFiles) {
    const o = oldFiles.get(id);
    if (o && (o.sha256 !== f.sha256 || o.sizeBytes !== f.sizeBytes || o.expiryEndAt !== f.expiryEndAt)) {
      modified.add(id);
    }
  }

  for (const id of added) {
    const f = newFiles.get(id);
    if (!f) continue;
    if (replacedNew.has(id)) {
      const pair = replacedPairs.find((r) => r.newId === id);
      fileDiffs.push({ mediaId: id, name: f.name, change: 'REPLACED', replacedMediaId: pair?.oldId, oldName: pair?.oldName });
    } else {
      fileDiffs.push({ mediaId: id, name: f.name, change: 'ADDED' });
    }
  }
  for (const id of removed) {
    if (replacedOld.has(id)) continue;
    const o = oldFiles.get(id);
    fileDiffs.push({ mediaId: id, name: o?.name ?? id, change: 'REMOVED' });
  }
  for (const id of modified) {
    const f = newFiles.get(id);
    if (!f || replacedNew.has(id)) continue;
    fileDiffs.push({ mediaId: id, name: f.name, change: 'REPLACED', replacedMediaId: id, oldName: oldFiles.get(id)?.name });
  }
  for (const id of newFiles.keys()) {
    if (!fileDiffs.some((d) => d.mediaId === id)) {
      const f = newFiles.get(id);
      fileDiffs.push({ mediaId: id, name: f?.name ?? id, change: 'UNCHANGED' });
    }
  }

  // ---- Lịch: so theo id.
  const oldSch = new Map((activeSnap?.schedules ?? []).map((s) => [s.id, s]));
  const newSch = new Map(draft.schedules.map((s) => [s.id, s]));
  const scheduleDiffs: ScheduleDiff[] = [];
  for (const [id, s] of newSch) {
    const o = oldSch.get(id);
    if (!o) scheduleDiffs.push({ id, title: s.title, change: 'ADDED', fields: [] });
    else {
      const fields = describeScheduleChange(o, s);
      if (fields.length > 0) scheduleDiffs.push({ id, title: s.title, change: 'CHANGED', fields });
    }
  }
  for (const [id, s] of oldSch) {
    if (!newSch.has(id)) scheduleDiffs.push({ id, title: s.title, change: 'REMOVED', fields: [] });
  }
  scheduleDiffs.sort((a, b) => a.change.localeCompare(b.change) || a.title.localeCompare(b.title, 'vi'));

  // ---- Phạm vi Box đích.
  const oldTargets = new Map((activeSnap?.targetDevices ?? []).map((d) => [d.id, d]));
  const newTargets = new Map(draft.targetDevices.map((d) => [d.id, d]));
  const addedTargets = draft.targetDevices.filter((d) => !oldTargets.has(d.id));
  const removedTargets = (activeSnap?.targetDevices ?? []).filter((d) => !newTargets.has(d.id));

  const contentChanged =
    fileDiffs.some((d) => d.change !== 'UNCHANGED') || scheduleDiffs.length > 0 || unitNames.activeId !== unitNames.draftId;

  const affected = new Set<string>();
  if (contentChanged) {
    for (const d of draft.targetDevices) affected.add(d.id);
    for (const d of activeSnap?.targetDevices ?? []) affected.add(d.id);
  }
  for (const d of addedTargets) affected.add(d.id);
  for (const d of removedTargets) affected.add(d.id);

  return {
    unit: {
      from: { id: activeSnap?.unitId ?? unitNames.activeId, name: unitNames.activeName },
      to: { id: draft.unitId, name: unitNames.draftName },
      changed: (activeSnap?.unitId ?? unitNames.activeId) !== draft.unitId,
    },
    files: fileDiffs.sort((a, b) => a.change.localeCompare(b.change) || a.name.localeCompare(b.name, 'vi')),
    fileCounts: {
      added: fileDiffs.filter((d) => d.change === 'ADDED').length,
      removed: fileDiffs.filter((d) => d.change === 'REMOVED').length,
      replaced: fileDiffs.filter((d) => d.change === 'REPLACED').length,
    },
    schedules: scheduleDiffs,
    addedTargets,
    removedTargets,
    affectedDeviceCount: affected.size,
    affectedDeviceIds: [...affected].sort(),
    activeReleaseId: active?.id ?? null,
    activePublishedAt: active?.publishedAt ?? null,
  };
}
