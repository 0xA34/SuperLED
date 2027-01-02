/** Adapts the existing Go API to the frontend contracts. No mock fallback on errors. */
import type { RequestOptions } from './api';
import { ApiError } from './api-error';

// The Go endpoints expose several different, unversioned JSON records.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export type BackendRequest = <T = Row>(path: string, options?: RequestOptions) => Promise<T>;
const epoch = '1970-01-01T00:00:00.000Z';
const iso = (ms: number) => ms ? new Date(ms).toISOString() : null;
const roles: Record<string, string> = { super: 'SUPER_ADMIN', admin: 'UNIT_ADMIN', operator: 'OPERATOR' };
const goRoles: Record<string, string> = { SUPER_ADMIN: 'super', UNIT_ADMIN: 'admin', OPERATOR: 'operator' };
const time = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
const key = (v: string) => encodeURIComponent(v);
const atUnit = (path: string, unit: string) => `${path}${path.includes('?') ? '&' : '?'}unit=${key(unit)}`;

export function mapUser(u: Row, unit = '') {
  return { id: u.ID ?? u.id, username: u.Login ?? u.login, fullName: u.Login ?? u.login,
    role: roles[u.Role ?? u.role], unitId: u.Unit ?? u.unit ?? unit, isActive: !u.disabled,
    scopeGrants: (u.Units ?? u.units ?? []).map((id: string) => ({ unitId: id, includeDescendants: false })),
    assignedDeviceIds: u.Boxes ?? u.boxes ?? [], fullUnitAccess: (u.Role ?? u.role) !== 'operator', createdAt: epoch };
}

export function mapDevice(d: Row, unitId: string) {
  const m = d.meta ?? {}, st = d.status ?? {};
  return { id: d.id, unitId, name: d.name, hardwareId: m.Hardware ?? '', model: '', ipAddress: m.IP ?? '',
    androidSdk: m.SDK ?? '', screenResolution: m.Size ?? '', isRevoked: d.revoked, revokedAt: null,
    isOnline: d.online, lastSeen: d.seen, releaseDeliveredVersion: d.assigned || null,
    releaseReceivedVersion: st.Received || null, releaseActiveVersion: st.Active || null,
    lastError: st.Error ? { code: 'PLAYBACK_ERROR', message: st.Error, at: d.seen ?? '' } : null,
    freeBytes: st.Free ?? null, totalBytes: null, createdAt: '',
    currentPlayback: st.Playing ? { contentName: st.Playing, playlistName: '', source: 'schedule', version: st.Active || null, reportedAt: d.seen ?? '' } : null };
}

export function mapMedia(m: Row, unitId: string) {
  return { id: m.id, unitId, name: m.name, type: m.kind === 'image' ? 'IMAGE' : 'VIDEO',
    mimeType: m.kind === 'image' ? 'image/png' : 'video/mp4', sizeBytes: m.bytes, durationSec: m.seconds,
    width: 0, height: 0, folder: null, tags: m.tag ? m.tag.split(',').map((v: string) => v.trim()).filter(Boolean) : [],
    status: ({ queued: 'PENDING', processing: 'PROCESSING', ready: 'READY', error: 'FAILED' } as Record<string, string>)[m.state] ?? 'PENDING',
    failureReason: m.error || null, checksumSha256: '', uploadedBy: '', uploadedAt: m.created,
    thumbSeed: 0, outputs: [], expiry: { startAt: iso(m.valid_from), endAt: iso(m.valid_until) } };
}

function mapPlaylist(l: Row, unitId: string, revision?: number) {
  return { id: l.ID, unitId, revision, name: l.Name, description: null, createdAt: '', updatedAt: '',
    items: (l.Items ?? []).map((i: Row, position: number) => ({ id: `${l.ID}:${position}`, mediaId: i.Media, position, imageDurationSec: i.Seconds || null })) };
}
function mapSchedule(s: Row, unitId: string, revision?: number) {
  return { id: s.ID, unitId, revision, title: s.Name, scope: s.Group ? 'group' : s.Box ? 'device' : 'unit', deviceId: s.Box || null,
    ...(s.Group ? { groupId: s.Group, groupName: s.GroupName ?? '', groupDeviceIds: s.GroupBoxes ?? [] } : {}),
    priority: s.Priority >= 3 ? 'HIGH' : s.Priority === 2 ? 'MEDIUM' : 'LOW', days: s.Days ?? [],
    startDate: s.First || null, endDate: s.Last || null, startMin: minutes(s.Start), endMin: minutes(s.End),
    playlistId: s.List, enabled: true, createdAt: '', updatedAt: '' };
}

function page<T>(items: T[], q: URLSearchParams) {
  const page = Math.max(1, Number(q.get('page')) || 1), pageSize = 20;
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
}
function requireSupported(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}

/** Return undefined only for frontend-only endpoints, leaving their original behavior intact. */
export async function backendRequest(path: string, options: RequestOptions, request: BackendRequest): Promise<{ data: unknown } | undefined> {
  const url = new URL(path, 'http://frontend.local'), p = url.pathname, q = url.searchParams;
  const method = options.method ?? 'GET', input = (options.body ?? {}) as Row;
  const result = (data: unknown) => ({ data });
  const call: BackendRequest = (path, opts = {}) => request(path, { signal: options.signal, ...opts });
  const units = () => call<Row[]>('/units');
  const across = async (endpoint: string, mapper: (row: Row, unit: string) => Row) => {
    const us = await units();
    return (await Promise.all(us.map(async u => (await call<Row[]>(atUnit(endpoint, u.id))).map(row => mapper(row, u.id))))).flat();
  };
  const plans = async (): Promise<Row[]> => Promise.all((await units()).map(async u => ({ unit: u.id, ...await call(atUnit('/plans', u.id)) })));
  const find = async (endpoint: string, id: string, mapper: (row: Row, unit: string) => Row) => {
    const item = (await across(endpoint, mapper)).find(i => i.id === id);
    if (!item) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy dữ liệu trong phạm vi tài khoản.');
    return item;
  };

  if (p === '/auth/captcha') {
    const c = await call('/captcha', { skipAuthRefresh: true });
    return result({ id: c.id, svg: c.image, expiresInSec: 180 });
  }
  if (p === '/auth/login') {
    const tokens = await call('/login', { method: 'POST', skipAuthRefresh: true,
      body: { Login: input.username, Password: input.password, ID: input.captchaId, Answer: input.captchaAnswer } });
    const me = await call('/me', { headers: { Authorization: `Bearer ${tokens.access}` }, skipAuthRefresh: true });
    return result({ accessToken: tokens.access, refreshToken: tokens.refresh, expiresInSec: 900, user: mapUser(me) });
  }
  if (p === '/auth/me') return result({ user: mapUser(await call('/me')) });
  if (p === '/auth/logout') return result(await call('/logout', { method: 'POST', skipAuthRefresh: true }));

  if (p === '/units' && method === 'GET') {
    return result({ units: await Promise.all((await units()).map(async u => {
      const c = await call(atUnit('/config', u.id));
      return { id: u.id, name: u.name, parentId: u.parent, code: u.id, timezone: c.Zone,
        features: { reports: true, contentExpiry: true, announcements: true, approvalWorkflow: c.Review, downloadPolicy: true }, createdAt: '' };
    })) });
  }
  const unitMatch = p.match(/^\/units\/([^/]+)$/);
  const featureMatch = p.match(/^\/units\/([^/]+)\/features$/);
  if (featureMatch && Object.keys(input.features ?? {}).every(k => k === 'approvalWorkflow')) {
    const path = atUnit('/config', decodeURIComponent(featureMatch[1]!));
    const config = await call(path);
    return result(await call(path, { method: 'PUT', body: { ...config, Review: input.features.approvalWorkflow } }));
  }
  if ((p === '/units' && method === 'POST') || unitMatch) {
    const id = unitMatch ? decodeURIComponent(unitMatch[1]!) : '';
    if (method === 'DELETE') return result(await call(`/units/${key(id)}`, { method: 'DELETE' }));
    const old = id ? (await units()).find(u => u.id === id) : undefined;
    if (id && !old) throw new ApiError(404, 'NOT_FOUND', 'Không tìm thấy đơn vị.');
    const newId = id || input.code?.trim() || '';
    if (!id && newId && (await units()).some(u => u.id === newId)) throw new ApiError(409, 'UNIT_CODE_EXISTS', 'Mã đơn vị đã tồn tại.');
    const saved = await call('/units', { method: 'POST', body: { ID: newId, Name: input.name ?? old?.name, Parent: Object.hasOwn(input, 'parentId') ? input.parentId ?? '' : old?.parent ?? '' } });
    if (input.timezone) {
      const c = await call(atUnit('/config', id || saved.id));
      await call(atUnit('/config', id || saved.id), { method: 'PUT', body: { ...c, Zone: input.timezone } });
    }
    return result(saved);
  }
  if (p === '/users' && method === 'GET') return result({ users: await across('/users', mapUser) });
  const userMatch = p.match(/^\/users\/([^/]+)$/);
  if ((p === '/users' && method === 'POST') || (userMatch && method === 'PATCH')) {
    const old = userMatch ? await find('/users', decodeURIComponent(userMatch[1]!), mapUser) : {};
    const u = { ...old, ...input };
    requireSupported(!old.id || old.unitId === u.unitId, 'Tài khoản đã có cần giữ nguyên đơn vị sở hữu.');
    const grants = [...new Set<string>((u.scopeGrants ?? []).map((g: Row) => g.unitId))].filter(id => id !== u.unitId);
    await call(atUnit('/users', u.unitId), { method: 'POST', body: { ID: old.id ?? '', Login: u.username, Password: u.password ?? '',
      Role: goRoles[u.role], Units: grants, Boxes: u.assignedDeviceIds ?? [], Disabled: !u.isActive } });
    // Editing your own account revokes its session; do not turn a successful save into a failed follow-up GET.
    if (old.id) return result({ user: { ...u, scopeGrants: grants.map(unitId => ({ unitId, includeDescendants: false })) } });
    const saved = (await call<Row[]>(atUnit('/users', u.unitId))).find(x => x.login === u.username.trim().toLowerCase());
    if (!saved) throw new ApiError(502, 'USER_RESPONSE_INVALID', 'Tài khoản đã lưu nhưng chưa tải lại được. Hãy làm mới danh sách.');
    return result({ user: mapUser(saved, u.unitId) });
  }
  if (p === '/devices' && method === 'GET') return result({ devices: await across('/devices', mapDevice) });
  const deviceMatch = p.match(/^\/devices\/([^/]+)(\/revoke)?$/);
  if (deviceMatch) {
    const d = await find('/devices', decodeURIComponent(deviceMatch[1]!), mapDevice);
    if (deviceMatch[2]) {
      await call(atUnit(`/devices/${key(d.id)}/revoke`, d.unitId), { method: 'POST' });
      return result({ device: { ...d, isRevoked: true, isOnline: false } });
    }
    return result({ device: d });
  }
  if (p === '/pairing/pending') {
    const pending = await call('/pair/pending');
    return result({ items: [], count: pending.count }); // Backend intentionally exposes only a count.
  }
  if (p === '/pairing/lookup') {
    const m = await call('/pair/inspect', { method: 'POST', body: { Code: input.code } });
    return result({ session: { id: input.code, deviceName: m.Name, hardwareId: m.Hardware ?? '', ipAddress: m.IP ?? '',
      // Older shipped servers return only Meta. Leave expiry unknown; claim still validates it on the server.
      androidSdk: m.SDK ?? '', screenResolution: m.Size ?? '', freeBytes: 0, createdAt: '', expiresAt: m.Expires ?? '', usedAt: null, status: 'PENDING' } });
  }
  if (p === '/pairing/confirm') {
    const d = await call(atUnit('/pair/claim', input.unitId), { method: 'POST', body: { Code: input.sessionId } });
    const u = (await units()).find(u => u.id === input.unitId);
    return result({ device: { id: d.id, name: (await call<Row[]>(atUnit('/devices', input.unitId))).find(x => x.id === d.id)?.name ?? '', unitId: input.unitId }, unitName: u?.name ?? input.unitId });
  }

  if (p === '/media' && method === 'GET') {
    const all = await across('/media', mapMedia);
    const scope = q.getAll('scope');
    const scoped = all.filter(m => !scope.length || scope.includes(m.unitId));
      const filtered = scoped.filter(m => (!q.get('search') || m.name.toLowerCase().includes(q.get('search')!.toLowerCase())) &&
      (!q.get('unitId') || q.get('unitId') === 'all' || m.unitId === q.get('unitId')) &&
      (!q.get('folder') || q.get('folder') === 'all' || m.folder === q.get('folder')) &&
      (!q.get('type') || q.get('type') === 'all' || m.type === q.get('type')) && (!q.get('status') || q.get('status') === 'all' || m.status === q.get('status')) &&
      (!q.get('tag') || q.get('tag') === 'all' || m.tags.includes(q.get('tag'))));
    const sort = q.get('sort'), us = await units();
    const sortValue = (m: Row): string | number => {
      if (sort === 'size') return m.sizeBytes;
      if (sort === 'duration') return m.durationSec;
      if (sort === 'unit') return us.find(u => u.id === m.unitId)?.name ?? m.unitId;
      if (sort === 'uploadedAt') return Date.parse(m.uploadedAt);
      return String(m[sort ?? 'name'] ?? '').toLowerCase();
    };
    if (sort) filtered.sort((a, b) => {
      const av = sortValue(a), bv = sortValue(b);
      return (typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv))) * (q.get('direction') === 'asc' ? 1 : -1);
    });
    const paged = page(filtered, q);
    return result({ media: q.has('page') ? paged.items : filtered, total: paged.total, page: paged.page, pageSize: paged.pageSize,
      jobs: scoped.filter(m => ['PENDING', 'PROCESSING'].includes(m.status)).map(m => ({ mediaId: m.id, state: m.status, progress: 0 })),
      activeJobs: scoped.some(m => ['PENDING', 'PROCESSING'].includes(m.status)), facets: { folders: [], tags: [...new Set(scoped.flatMap(m => m.tags))] },
      storage: { totalBytes: scoped.reduce((n, m) => n + m.sizeBytes, 0), totalCount: scoped.length, byUnit: us.map(u => {
        const ms = scoped.filter(m => m.unitId === u.id), ready = ms.filter(m => m.status === 'READY');
        return { unitId: u.id, unitName: u.name, usedBytes: ms.reduce((n, m) => n + m.sizeBytes, 0), readyBytes: ready.reduce((n, m) => n + m.sizeBytes, 0), count: ms.length, readyCount: ready.length };
      }) }, unitIds: us.map(u => u.id) });
  }
  if (p === '/media/upload') {
    const fd = options.formData!, unit = String(fd.get('unitId')), created: string[] = [];
    for (const file of fd.getAll('files')) {
      if (!(file instanceof File)) continue;
      const m = await call(atUnit(`/media?name=${key(file.name)}`, unit), { method: 'POST', rawBody: file });
      created.push(m.id);
      const tags = JSON.parse(String(fd.get('tags') ?? '[]')) as string[];
      if (tags.length) {
        try { await call(atUnit(`/media/${key(m.id)}`, unit), { method: 'PUT', body: { Tag: tags.join(', ') } }); }
        catch { throw new ApiError(502, 'MEDIA_TAG_SAVE_FAILED', 'Tệp đã tải lên nhưng chưa lưu được thẻ. Thử lại để lưu thẻ, không cần tải tệp lần nữa.', { mediaId: m.id, unitId: unit }); }
      }
    }
    return result({ created });
  }
  const mediaMatch = p.match(/^\/media\/([^/]+)(\/(?:expiry|tag))?$/);
  if (mediaMatch) {
    const m = await find('/media', decodeURIComponent(mediaMatch[1]!), mapMedia);
    if (method === 'GET') {
      const drafts = (await plans()).filter(d => d.unit === m.unitId);
      const usage = drafts.flatMap(d => [
        ...(d.body.Lists ?? []).filter((l: Row) => l.Items.some((i: Row) => i.Media === m.id)).map((l: Row) => ({ kind: 'PLAYLIST', id: l.ID, name: l.Name, effective: false })),
        ...((d.live?.Fallback === m.id || (d.live?.Lists ?? []).some((l: Row) => l.Items.some((i: Row) => i.Media === m.id))) && d.publication ? [{ kind: 'RELEASE', id: String(d.publication), name: `v${d.publication}`, effective: true }] : []),
      ]);
      return result({ media: m, usage });
    }
    const expiry = mediaMatch[2] === '/expiry' ? { startAt: input.startAt, endAt: input.endAt } : m.expiry;
    const tag = mediaMatch[2] === '/tag' ? input.tag.trim() : m.tags.join(', ');
    await call(atUnit(`/media/${key(m.id)}`, m.unitId), { method: 'PUT', body: { Tag: tag,
      From: expiry.startAt ? Date.parse(expiry.startAt) : 0,
      Until: expiry.endAt ? Date.parse(expiry.endAt) : 0, Archive: method === 'DELETE' } });
    return result(method === 'DELETE' ? { deleted: true, physicalDeleteDelayed: true } : { media: { ...m, tags: tag.split(',').map((v: string) => v.trim()).filter(Boolean), expiry } });
  }

  const listMatch = p.match(/^\/playlists(?:\/([^/]+))?$/), scheduleMatch = p.match(/^\/schedules(?:\/([^/]+))?$/);
  const defaultMatch = p.match(/^\/units\/([^/]+)\/default-content$/);
  if (listMatch || scheduleMatch || defaultMatch) {
    const drafts = await plans(), listId = listMatch?.[1] ? decodeURIComponent(listMatch[1]) : '', scheduleId = scheduleMatch?.[1] ? decodeURIComponent(scheduleMatch[1]) : '';
    if (method === 'GET' && q.get('live') === '1') {
      for (const draft of drafts) {
        draft.body = { Lists: draft.live?.Lists ?? [], Slots: draft.live?.Slots ?? [], Fallback: draft.live?.Fallback ?? '' };
        // The dashboard's engine uses a one-item playlist to represent Go's single fallback media.
        if (draft.body.Fallback && !draft.body.Lists.some((l: Row) => l.Items?.length === 1 && l.Items[0].Media === draft.body.Fallback)) {
          draft.body.Lists.push({ ID: `__fallback/${draft.unit}`, Name: 'Nội dung mặc định', Items: [{ Media: draft.body.Fallback, Seconds: 10 }] });
        }
      }
    }
    const playlists = drafts.flatMap(d => (d.body.Lists ?? []).map((l: Row) => mapPlaylist(l, d.unit, d.rev)));
    const meta = (id: string) => ({ id, releaseCount: drafts.filter(d => (d.live?.Lists ?? []).some((l: Row) => l.ID === id)).length,
      usedBySchedules: drafts.flatMap(d => (d.body.Slots ?? []).filter((s: Row) => s.List === id).map((s: Row) => ({ id: s.ID, title: s.Name }))) });
    if (method === 'GET') {
      if (listMatch) {
        if (listId && !playlists.some(l => l.id === listId)) throw new ApiError(404, 'PLAYLIST_NOT_FOUND', 'Không tìm thấy playlist.');
        return result(listId ? { playlist: playlists.find(l => l.id === listId), meta: meta(listId) } : { playlists, meta: playlists.map(l => meta(l.id)) });
      }
      return result({ schedules: drafts.flatMap(d => (d.body.Slots ?? []).map((s: Row) => mapSchedule(s, d.unit, d.rev))),
        defaultContent: Object.fromEntries(drafts.map(d => [d.unit, { playlistId: (d.body.Lists ?? []).find((l: Row) => l.Items?.length === 1 && l.Items[0].Media === d.body.Fallback)?.ID ?? null, text: null, updatedAt: '' }])) });
    }
    const unit = defaultMatch ? decodeURIComponent(defaultMatch[1]!) : input.unitId ?? playlists.find(l => l.id === listId)?.unitId ?? drafts.find(d => (d.body.Slots ?? []).some((s: Row) => s.ID === scheduleId))?.unit;
    const draft = drafts.find(d => d.unit === unit);
    requireSupported(Boolean(draft), 'Hãy chọn đơn vị trước khi lưu.');
    if ((listId || scheduleId) && input.revision !== undefined && input.revision !== draft!.rev) {
      throw new ApiError(409, 'DRAFT_CONFLICT', 'Bản nháp đã thay đổi từ khi mở trình biên tập. Tải lại dữ liệu trước khi lưu.');
    }
    const body = structuredClone(draft!.body), id = listId || scheduleId || crypto.randomUUID();
    if (listMatch) {
      const index = body.Lists.findIndex((l: Row) => l.ID === id);
      if (listId && index < 0) throw new ApiError(404, 'PLAYLIST_NOT_FOUND', 'Playlist đã bị xóa.');
      if (method === 'DELETE') {
        const usedBySchedules = body.Slots.filter((s: Row) => s.List === id).map((s: Row) => ({ id: s.ID, title: s.Name }));
        if (usedBySchedules.length) throw new ApiError(409, 'PLAYLIST_IN_USE', 'Playlist đang được lịch phát sử dụng.', { schedules: usedBySchedules, usedAsDefault: false });
        body.Lists.splice(index, 1);
      } else {
        requireSupported(Boolean(input.name?.trim()) && input.items?.length > 0, 'Playlist cần tên và ít nhất một tệp nội dung.');
        requireSupported(input.items.every((i: Row) => i.imageDurationSec == null || (Number.isInteger(i.imageDurationSec) && i.imageDurationSec > 0 && i.imageDurationSec <= 86400)), 'Thời lượng ảnh phải là số giây nguyên từ 1 đến 86400.');
        const saved = { ID: id, Name: input.name.trim(), Items: input.items.map((i: Row) => ({ Media: i.mediaId, Seconds: i.imageDurationSec ?? 10 })) };
        if (index < 0) body.Lists.push(saved); else body.Lists[index] = saved;
      }
    } else if (scheduleMatch) {
      requireSupported(method === 'DELETE' || input.enabled !== false, 'Backend chưa hỗ trợ tắt lịch; hãy giữ lịch hiện tại hoặc xóa lịch.');
      const index = body.Slots.findIndex((s: Row) => s.ID === id);
      if (scheduleId && index < 0) throw new ApiError(404, 'SCHEDULE_NOT_FOUND', 'Lịch phát đã bị xóa.');
      if (method === 'DELETE') body.Slots.splice(index, 1);
      else {
        requireSupported(input.scope !== 'group' || Boolean(input.groupId), 'Hãy chọn nhóm màn hình.');
        const saved = { ID: id, Name: input.title,
        ...(input.scope === 'group' ? { Group: input.groupId, GroupBoxes: input.groupDeviceIds } : {}),
        Box: input.scope === 'device' ? input.deviceId : '', List: input.playlistId,
        Start: time(input.startMin), End: time(input.endMin), First: input.startDate ?? '', Last: input.endDate ?? '',
        Days: input.days.length ? input.days : [1, 2, 3, 4, 5, 6, 7], Priority: ({ LOW: 1, MEDIUM: 2, HIGH: 3 } as Row)[input.priority] };
        if (index < 0) body.Slots.push(saved); else body.Slots[index] = saved;
      }
    } else {
      const list = body.Lists.find((l: Row) => l.ID === input.playlistId);
      requireSupported(!input.text && (!input.playlistId || list?.Items.length === 1), 'Nội dung mặc định của backend hỗ trợ một tệp media. Hãy chọn playlist có đúng một tệp.');
      body.Fallback = list?.Items[0]?.Media ?? '';
    }
    await call(atUnit('/plans/save', unit), { method: 'POST', body: { Rev: draft!.rev, Body: body } });
    if (method === 'DELETE') return result({ deleted: true });
    if (listMatch) return result({ playlist: mapPlaylist(body.Lists.find((l: Row) => l.ID === id), unit, draft!.rev + 1) });
    if (scheduleMatch) return result({ schedule: mapSchedule(body.Slots.find((s: Row) => s.ID === id), unit, draft!.rev + 1) });
    return result({ defaultContent: { playlistId: input.playlistId, text: null, updatedAt: '' } });
  }

  if (p === '/incidents') {
    const names = new Map((await units()).map(u => [u.id, u.name]));
    const incidents = await across('/incidents', (i, unitId) => ({ id: String(i.id), unitId, deviceId: i.box, deviceName: i.name,
      type: i.cause === 'offline' ? 'DISCONNECTED' : 'MISSING_CONTENT', status: i.closed ? 'RESOLVED' : 'OPEN', startedAt: i.opened,
      branchName: names.get(unitId) ?? unitId, lastReportAt: i.seen, detail: i.cause }));
    return result({ incidents: q.get('status') === 'open' ? incidents.filter(i => i.status === 'OPEN') : incidents });
  }
  if (p === '/announcements' && method === 'GET') {
    return result({ announcements: await across('/notices', (n, unitId) => ({ id: n.id, unitId, authorId: '', authorName: '', title: n.title,
      mediaId: n.media, createdAt: '', endAt: iso(n.until_ms), cancelledAt: n.cancelled ? epoch : null,
      deliveries: [{ deviceId: n.box, state: n.cancelled ? 'ENDED' : Date.now() > n.until_ms ? 'EXPIRED' : ({ received: 'RECEIVED', playing: 'PLAYING', ended: 'ENDED' } as Row)[n.status] ?? 'WAITING', receivedAt: null, cancelPending: false, fileReadyAt: null }] })) });
  }
  if (p === '/announcements' && method === 'POST') {
    // Each device has its own notice ID in the Go backend.
    const ids = [], successfulDeviceIds: string[] = [];
    for (const box of [...new Set<string>(input.deviceIds)]) {
      try {
        ids.push(await call(atUnit('/notices', input.unitId), { method: 'POST', body: { Box: box, Media: input.mediaId, Until: Date.parse(input.endAt) } }));
        successfulDeviceIds.push(box);
      } catch (error) {
        if (!successfulDeviceIds.length) throw error;
        throw new ApiError(502, 'NOTICE_PARTIAL_FAILURE', `Đã gửi ${successfulDeviceIds.length} Box; một số Box chưa nhận yêu cầu. ${error instanceof Error ? error.message : 'Hãy thử lại các Box còn lại.'}`, { successfulDeviceIds });
      }
    }
    return result({ ids });
  }
  const noticeMatch = p.match(/^\/announcements\/([^/]+)\/cancel$/);
  if (noticeMatch) {
    const n = await find('/notices', decodeURIComponent(noticeMatch[1]!), (n, unitId) => ({ ...n, unitId }));
    return result(await call(atUnit(`/notices/${key(n.id)}`, n.unitId), { method: 'DELETE' }));
  }
  if (p === '/audit') {
    const all = await across('/audit', (a, unitId) => ({ id: `${unitId}:${a.created}:${a.actor}:${a.action}:${a.object}`, at: a.created, actorType: 'USER', actorId: '', actorName: a.actor,
      unitId, action: a.action, targetType: '', targetId: a.object, targetName: a.object, result: a.action === 'login_failed' ? 'FAILURE' : 'SUCCESS' }));
    const entries = all.filter(a => (!q.get('unit') || a.unitId === q.get('unit')) && (!q.getAll('scope').length || q.getAll('scope').includes(a.unitId)) &&
      (!q.get('action') || a.action === q.get('action')) && (!q.get('result') || a.result === q.get('result')) &&
      (!q.get('search') || `${a.actorName} ${a.targetName}`.toLowerCase().includes(q.get('search')!.toLowerCase())) &&
      (!q.get('from') || Date.parse(a.at) >= Date.parse(q.get('from')!)) && (!q.get('to') || Date.parse(a.at) <= Date.parse(q.get('to')!)));
    entries.sort((a, b) => (Date.parse(b.at) - Date.parse(a.at)) * (q.get('sort') === 'asc' ? -1 : 1));
    const paged = page(entries, q);
    return result({ entries: paged.items, total: paged.total, page: paged.page, pageSize: paged.pageSize, actions: [...new Set(all.map(a => a.action))] });
  }
  if (p === '/reports/plays') {
    const params = new URLSearchParams();
    for (const [front, back] of [['device', 'box'], ['media', 'media'], ['campaign', 'campaign'], ['from', 'from'], ['to', 'until']]) {
      const value = q.get(front!); if (value) params.set(back!, ['from', 'to'].includes(front!) ? String(Date.parse(value)) : value);
    }
    const all = await across(`/events?${params}`, (e, unitId) => ({ playId: e.event_id, deviceId: e.device_id, unitId, mediaId: e.media,
      campaign: e.campaign || null, scheduleVersion: e.version || null, startedAt: iso(e.started), durationSec: e.played / 1000,
      result: ({ complete: 'COMPLETED', interrupted: 'INTERRUPTED', error: 'ERROR', unknown: 'UNKNOWN' } as Row)[e.outcome] ?? 'UNKNOWN', receivedAt: new Date(e.synced).toISOString(), source: 'ANDROID_PLAYER' }));
    const plays = all.filter(e => (!q.get('unit') || e.unitId === q.get('unit')) && (!q.getAll('scope').length || q.getAll('scope').includes(e.unitId)));
    plays.sort((a, b) => (Date.parse(b.startedAt) - Date.parse(a.startedAt)) * (q.get('sort') === 'asc' ? -1 : 1));
    const paged = page(plays, q);
    return result({ plays: paged.items, total: paged.total, page: paged.page, pageSize: paged.pageSize,
      counts: Object.fromEntries(['COMPLETED', 'INTERRUPTED', 'ERROR', 'UNKNOWN'].map(r => [r, plays.filter(p => p.result === r).length])),
      sync: [...new Set(plays.map(p => p.deviceId))].map(deviceId => ({ deviceId, receivedAt: plays.filter(p => p.deviceId === deviceId).map(p => p.receivedAt).sort().at(-1) })) });
  }
  return undefined;
}
