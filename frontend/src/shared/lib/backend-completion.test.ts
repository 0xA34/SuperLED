import { expect, it, vi } from 'vitest';
import { backendRequest, type BackendRequest } from './backend';
import { ApiError } from './api';
import { playlistsResponseSchema } from '@/features/playlists/types';
import { schedulesResponseSchema } from '@/features/schedules/types';

const main = { id: 'main', name: 'Đơn vị chính', parent: null };
const first = { ID: 'a', Name: 'A', Items: [{ Media: 'm', Seconds: 10 }] };
const second = { ID: 'b', Name: 'B', Items: [{ Media: 'n', Seconds: 12 }] };
const slot = { ID: 's', Name: 'Lịch', Box: '', List: 'a', Start: '08:00', End: '17:00', First: '', Last: '', Days: [1], Priority: 2 };
const body = { Lists: [first, second], Slots: [slot], Fallback: 'n' };
const user = { id: 'u', login: 'admin', role: 'super', unit: 'main', units: [], boxes: [], disabled: false };
function setup(extra: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = { '/units': [main], '/plans?unit=main': { rev: 7, body, live: { Lists: [], Slots: [], Fallback: '' }, publication: 0 }, '/users?unit=main': [user], ...extra };
  const spy = vi.fn(async (path: string) => {
    if (!(path in values)) throw new Error(`Unexpected request: ${path}`);
    return structuredClone(values[path]);
  });
  return { spy, request: spy as BackendRequest };
}

it('edits a root unit without making it its own parent', async () => {
  const { spy, request } = setup({ '/units': [main], '/config?unit=main': { Zone: 'Asia/Ho_Chi_Minh', Review: true } });
  await backendRequest('/units/main', { method: 'PATCH', body: { name: 'Tên mới', timezone: 'UTC' } }, request);
  expect(spy).toHaveBeenCalledWith('/units', expect.objectContaining({ method: 'POST', body: { ID: 'main', Name: 'Tên mới', Parent: '' } }));
  expect(spy).toHaveBeenLastCalledWith('/config?unit=main', expect.objectContaining({ body: { Zone: 'UTC', Review: true } }));
});

it('prevents duplicate unit codes from silently overwriting an existing unit', async () => {
  const { spy, request } = setup();
  await expect(backendRequest('/units', { method: 'POST', body: { name: 'Khác', code: 'main', parentId: '' } }, request)).rejects.toMatchObject({ code: 'UNIT_CODE_EXISTS' });
  expect(spy.mock.calls.every(([path]) => path === '/units')).toBe(true);
  expect(spy).not.toHaveBeenCalledWith('/units', expect.objectContaining({ method: 'POST' }));
});

it('returns a successful account edit without reading through a revoked session', async () => {
  const { request, spy } = setup();
  const result = await backendRequest('/users/u', { method: 'PATCH', body: { username: 'admin2', password: 'new-password12', scopeGrants: [{ unitId: 'main' }, { unitId: 'child' }] } }, request);
  expect(result?.data).toMatchObject({ user: { id: 'u', username: 'admin2' } });
  expect(spy).toHaveBeenLastCalledWith('/users?unit=main', expect.objectContaining({ method: 'POST', body: expect.objectContaining({ ID: 'u', Login: 'admin2', Password: 'new-password12', Units: ['child'] }) }));
});

it('rejects moving an existing account to another unit before saving', async () => {
  const { request, spy } = setup();
  await expect(backendRequest('/users/u', { method: 'PATCH', body: { unitId: 'elsewhere' } }, request)).rejects.toThrow('giữ nguyên đơn vị');
  expect(spy).not.toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ method: 'POST' }));
});

it('exposes draft revisions and rejects stale edits without overwriting data', async () => {
  const { request, spy } = setup();
  const list = playlistsResponseSchema.parse((await backendRequest('/playlists', {}, request))?.data);
  expect(list.playlists[0]?.revision).toBe(7);
  await expect(backendRequest('/playlists/a', { method: 'PATCH', body: { revision: 6, name: 'Sửa cũ', items: [{ mediaId: 'm' }] } }, request)).rejects.toMatchObject({ status: 409, code: 'DRAFT_CONFLICT' });
  expect(spy).not.toHaveBeenCalledWith('/plans/save?unit=main', expect.anything());
});

it('preserves plan ordering while editing a playlist shared with protected schedules', async () => {
  const { request, spy } = setup({ '/plans/save?unit=main': { ok: true } });
  const result = await backendRequest('/playlists/a', { method: 'PATCH', body: { revision: 7, name: 'Đã sửa', items: [{ mediaId: 'm', imageDurationSec: 30 }] } }, request);
  expect(result?.data).toMatchObject({ playlist: { revision: 8 } });
  expect(spy).toHaveBeenLastCalledWith('/plans/save?unit=main', expect.objectContaining({ body: { Rev: 7, Body: { ...body, Lists: [{ ...first, Name: 'Đã sửa', Items: [{ Media: 'm', Seconds: 30 }] }, second] } } }));
});

it('blocks empty playlists and deletion of playlists referenced by schedules', async () => {
  const { request, spy } = setup();
  await expect(backendRequest('/playlists/a', { method: 'PATCH', body: { name: 'Empty', items: [] } }, request)).rejects.toThrow('ít nhất một tệp');
  await expect(backendRequest('/playlists/a', { method: 'DELETE' }, request)).rejects.toMatchObject({ code: 'PLAYLIST_IN_USE', details: { schedules: [{ id: 's', title: 'Lịch' }] } });
  expect(spy).not.toHaveBeenCalledWith('/plans/save?unit=main', expect.anything());
});

it('uses published plans for dashboard predictions, including single-media fallback', async () => {
  const { request } = setup({ '/plans?unit=main': { rev: 7, body, live: { Lists: [], Slots: [], Fallback: 'published-media' } } });
  const playlists = playlistsResponseSchema.parse((await backendRequest('/playlists?live=1', {}, request))?.data);
  const schedules = schedulesResponseSchema.parse((await backendRequest('/schedules?live=1', {}, request))?.data);
  expect(playlists.playlists).toHaveLength(1);
  expect(playlists.playlists[0]?.items[0]?.mediaId).toBe('published-media');
  expect(schedules.schedules).toEqual([]);
  expect(schedules.defaultContent.main?.playlistId).toBe(playlists.playlists[0]?.id);
});

it('returns 404 for a removed playlist rather than an invalid schema', async () => {
  await expect(backendRequest('/playlists/missing', {}, setup().request)).rejects.toMatchObject({ status: 404, code: 'PLAYLIST_NOT_FOUND' });
});

it('updates media tags while preserving expiry and reports uploaded file IDs on metadata failure', async () => {
  const media = { id: 'm', name: 'm.png', state: 'ready', kind: 'image', tag: 'old, news', valid_from: 1000, valid_until: 9000, bytes: 1, seconds: 10, created: '' };
  const { request, spy } = setup({ '/media?unit=main': [media], '/media/m?unit=main': { ok: true } });
  await backendRequest('/media/m/tag', { method: 'PATCH', body: { tag: 'new, sale' } }, request);
  expect(spy).toHaveBeenLastCalledWith('/media/m?unit=main', expect.objectContaining({ body: { Tag: 'new, sale', From: 1000, Until: 9000, Archive: false } }));
  const fd = new FormData(); fd.set('unitId', 'main'); fd.set('tags', '["news"]'); fd.append('files', new File(['x'], 'm.png'));
  const upload = vi.fn(async (path: string) => { if (path.includes('name=')) return { id: 'uploaded' }; throw new Error('save failed'); }) as BackendRequest;
  await expect(backendRequest('/media/upload', { method: 'POST', formData: fd }, upload)).rejects.toMatchObject({ code: 'MEDIA_TAG_SAVE_FAILED', details: { mediaId: 'uploaded' } });
});

it('reports partially sent notices so retries can exclude successful devices', async () => {
  let count = 0;
  const request = vi.fn(async () => { if (count++ === 0) return { id: 'notice1' }; throw new ApiError(403, 'FORBIDDEN', 'Không có quyền.'); }) as BackendRequest;
  await expect(backendRequest('/announcements', { method: 'POST', body: { unitId: 'main', mediaId: 'm', endAt: '2027-01-01T00:00:00Z', deviceIds: ['box1', 'box1', 'box2', 'box3'] } }, request)).rejects.toMatchObject({ code: 'NOTICE_PARTIAL_FAILURE', details: { successfulDeviceIds: ['box1'] } });
  expect(request).toHaveBeenCalledTimes(2);
});

it('fills incident unit names from actual units', async () => {
  const { request } = setup({ '/incidents?unit=main': [{ id: 1, box: 'b', name: 'Box', cause: 'offline', opened: '2026-01-01', seen: null, closed: null }] });
  expect((await backendRequest('/incidents?status=open', {}, request))?.data).toMatchObject({ incidents: [{ branchName: 'Đơn vị chính', type: 'DISCONNECTED', status: 'OPEN' }] });
});
