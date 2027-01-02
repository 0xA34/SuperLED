import { describe, expect, it, vi } from 'vitest';
import { backendRequest, type BackendRequest } from './backend';
import type { RequestOptions } from './api';
import { devicesResponseSchema } from '@/features/devices/types';
import { mediaPageSchema } from '@/features/media/types';
import { loginResponseSchema } from '@/features/auth/types';
import { playsSchema } from '@/features/reports/types';
import { confirmResponseSchema, lookupResponseSchema } from '@/features/pairing/types';

const unit = { id: 'main', name: 'Đơn vị chính', parent: null };
const list = { ID: 'list-1', Name: 'Danh sách', Items: [{ Media: 'media-1', Seconds: 10 }] };
const plan = { Lists: [list], Slots: [], Fallback: 'media-1' };
const media = { id: 'media-1', name: 'Ảnh.png', bytes: 1234, seconds: 10, kind: 'image', tag: '', state: 'ready', error: '', valid_from: 0, valid_until: 0, created: '2026-12-28T01:00:00Z' };
function fixture(extra: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = { '/units': [unit], '/plans?unit=main': { body: plan, rev: 7, live: plan }, '/media?unit=main': [media], ...extra };
  const spy = vi.fn(async (path: string, _options?: RequestOptions) => {
    if (!(path in values)) throw new Error(`Unexpected endpoint: ${path}`);
    return structuredClone(values[path]);
  });
  return { spy, request: spy as BackendRequest };
}

describe('Go backend adapter', () => {
  it('maps login credentials, tokens and Go roles to the auth contract', async () => {
    const { spy, request } = fixture({ '/login': { access: 'new-access', refresh: 'new-refresh' }, '/me': { ID: 'u1', Login: 'admin', Role: 'super', Unit: 'main', Units: [], Boxes: [] } });
    const res = await backendRequest('/auth/login', { method: 'POST', body: { username: 'admin', password: 'secret', captchaId: 'pic', captchaAnswer: '12345' } }, request);
    expect(loginResponseSchema.parse(res?.data).user.role).toBe('SUPER_ADMIN');
    expect(spy).toHaveBeenCalledWith('/login', expect.objectContaining({ body: { Login: 'admin', Password: 'secret', ID: 'pic', Answer: '12345' } }));
    expect(spy).toHaveBeenCalledWith('/me', expect.objectContaining({ headers: { Authorization: 'Bearer new-access' } }));
  });

  it('aggregates devices from accessible units and maps heartbeat fields', async () => {
    const { request } = fixture({ '/units': [unit, { ...unit, id: 'child' }], '/devices?unit=main': [{ id: 'box1', name: 'Box', meta: {}, revoked: false, online: true, seen: null, assigned: 3, status: { Active: 2, Received: 3, Free: 1024 } }], '/devices?unit=child': [] });
    const res = devicesResponseSchema.parse((await backendRequest('/devices', {}, request))?.data);
    expect(res.devices[0]).toMatchObject({ unitId: 'main', releaseActiveVersion: 2, releaseReceivedVersion: 3, freeBytes: 1024 });
  });

  it('preserves default all filters and applies scope, search and pagination', async () => {
    const { request } = fixture();
    const res = mediaPageSchema.parse((await backendRequest('/media?page=1&type=all&status=all&folder=all&tag=all&unitId=all&scope=main&search=ảnh', {}, request))?.data);
    expect(res.total).toBe(1);
    expect(res.media[0]).toMatchObject({ id: 'media-1', type: 'IMAGE', status: 'READY' });
    const empty = mediaPageSchema.parse((await backendRequest('/media?page=1&search=missing', {}, request))?.data);
    expect(empty.total).toBe(0);
  });

  it('sends each uploaded file as the raw request body', async () => {
    const file = new File(['image data'], 'ảnh.png', { type: 'image/png' }), fd = new FormData();
    fd.set('unitId', 'main'); fd.set('tags', '[]'); fd.append('files', file);
    const { request, spy } = fixture({ '/media?name=%E1%BA%A3nh.png&unit=main': { id: 'uploaded' } });
    const res = await backendRequest('/media/upload', { method: 'POST', formData: fd }, request);
    expect(res?.data).toEqual({ created: ['uploaded'] });
    expect(spy).toHaveBeenCalledWith('/media?name=%E1%BA%A3nh.png&unit=main', expect.objectContaining({ method: 'POST', rawBody: file }));
  });

  it('updates expiry without erasing the existing tag', async () => {
    const { request, spy } = fixture({ '/media?unit=main': [{ ...media, tag: 'campaign' }], '/media/media-1?unit=main': { ok: true } });
    await backendRequest('/media/media-1/expiry', { method: 'PATCH', body: { startAt: null, endAt: '2027-01-01T00:00:00Z' } }, request);
    expect(spy).toHaveBeenLastCalledWith('/media/media-1?unit=main', expect.objectContaining({ method: 'PUT', body: { Tag: 'campaign', From: 0, Until: Date.parse('2027-01-01T00:00:00Z'), Archive: false } }));
  });

  it('saves playlist edits with the current revision and preserves schedules and fallback', async () => {
    const { request, spy } = fixture({ '/plans/save?unit=main': { ok: true } });
    await backendRequest('/playlists/list-1', { method: 'PATCH', body: { name: 'Đã sửa', items: [{ mediaId: 'media-1', imageDurationSec: null }] } }, request);
    expect(spy).toHaveBeenLastCalledWith('/plans/save?unit=main', expect.objectContaining({ body: { Rev: 7, Body: { Lists: [{ ...list, Name: 'Đã sửa' }], Slots: [], Fallback: 'media-1' } } }));
  });

  it('maps schedule times and preserves the other parts of the plan', async () => {
    const { request, spy } = fixture({ '/plans/save?unit=main': { ok: true } });
    await backendRequest('/schedules', { method: 'POST', body: { unitId: 'main', title: 'Lịch', scope: 'unit', priority: 'HIGH', startMin: 1380, endMin: 60, startDate: null, endDate: null, days: [], playlistId: 'list-1', enabled: true } }, request);
    expect(spy).toHaveBeenLastCalledWith('/plans/save?unit=main', expect.objectContaining({ body: { Rev: 7, Body: { Lists: [list], Fallback: 'media-1', Slots: [expect.objectContaining({ Start: '23:00', End: '01:00', Priority: 3, Days: [1, 2, 3, 4, 5, 6, 7] })] } } }));
  });

  it('reads and saves a group target without converting it to a unit or a single Box', async () => {
    const slot = { ID: 's', Name: 'Sáng', Group: 'g', GroupBoxes: ['a', 'b'], GroupName: 'Sảnh', Box: '',
      List: 'list-1', Start: '08:00', End: '10:00', Days: [1], Priority: 2 };
    const { request, spy } = fixture({
      '/plans?unit=main': { body: { ...plan, Slots: [slot] }, rev: 7 },
      '/plans/save?unit=main': { ok: true },
    });
    const res = await backendRequest('/schedules', {}, request);
    expect(res?.data).toMatchObject({ schedules: [{ scope: 'group', groupId: 'g', groupName: 'Sảnh', groupDeviceIds: ['a', 'b'], deviceId: null }] });
    await backendRequest('/schedules/s', { method: 'PATCH', body: { unitId: 'main', title: 'Sáng', scope: 'group',
      groupId: 'g', groupDeviceIds: ['a', 'b'], deviceId: 'old', priority: 'MEDIUM', startMin: 480, endMin: 600,
      days: [1], playlistId: 'list-1', enabled: true } }, request);
    expect(spy).toHaveBeenLastCalledWith('/plans/save?unit=main', expect.objectContaining({
      body: { Rev: 7, Body: { ...plan, Slots: [expect.objectContaining({ Group: 'g', GroupBoxes: ['a', 'b'], Box: '' })] } },
    }));
  });

  it('refuses unsupported default content without changing the backend', async () => {
    const { request, spy } = fixture();
    await expect(backendRequest('/units/main/default-content', { method: 'PUT', body: { text: 'Hello', playlistId: null } }, request)).rejects.toThrow('một tệp');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('propagates revision conflicts instead of retrying and overwriting another edit', async () => {
    const { request } = fixture();
    const save = vi.fn(async (path: string, options?: RequestOptions) => {
      if (path.startsWith('/plans/save')) throw new Error('409 conflict');
      return request(path, options);
    }) as BackendRequest;
    await expect(backendRequest('/playlists/list-1', { method: 'DELETE' }, save)).rejects.toThrow('409 conflict');
  });

  it('uses the actual pairing expiry and claims the entered code', async () => {
    const { request, spy } = fixture({ '/pair/inspect': { Name: 'Box', Expires: '2026-12-28T01:05:00Z' }, '/pair/claim?unit=main': { id: 'box1' }, '/devices?unit=main': [{ id: 'box1', name: 'Box' }] });
    const lookup = lookupResponseSchema.parse((await backendRequest('/pairing/lookup', { method: 'POST', body: { code: '012345' } }, request))?.data);
    expect(lookup.session.expiresAt).toBe('2026-12-28T01:05:00Z');
    const confirmed = confirmResponseSchema.parse((await backendRequest('/pairing/confirm', { method: 'POST', body: { sessionId: lookup.session.id, unitId: 'main' } }, request))?.data);
    expect(confirmed.device.id).toBe('box1');
    expect(spy).toHaveBeenCalledWith('/pair/claim?unit=main', expect.objectContaining({ body: { Code: '012345' } }));
  });

  it('accepts legacy pairing metadata without inventing an expiry time', async () => {
    const { request } = fixture({ '/pair/inspect': { Name: 'Box cũ', SDK: '28', IP: '192.168.1.10', Hardware: 'box-old', Size: '1920x1080' } });
    const lookup = lookupResponseSchema.parse((await backendRequest('/pairing/lookup', { method: 'POST', body: { code: '012345' } }, request))?.data);
    expect(lookup.session.deviceName).toBe('Box cũ');
    expect(lookup.session.expiresAt).toBe('');
  });

  it('converts Go play-event milliseconds and result codes', async () => {
    const { request } = fixture();
    const fetch = vi.fn(async (path: string, options?: RequestOptions) => path.startsWith('/events?') ? [{ event_id: 'play1', device_id: 'box1', media: 'media-1', campaign: '', version: 2, started: 1798419600000, played: 12500, outcome: 'complete', synced: '2026-12-28T08:01:00+07:00' }] : request(path, options)) as BackendRequest;
    const res = playsSchema.parse((await backendRequest('/reports/plays?page=1', {}, fetch))?.data);
    expect(res.plays[0]).toMatchObject({ durationSec: 12.5, result: 'COMPLETED', source: 'ANDROID_PLAYER', receivedAt: '2026-12-28T01:01:00.000Z' });
    expect(res.counts.COMPLETED).toBe(1);
  });

  it('leaves frontend-only endpoints untouched', async () => {
    const { request, spy } = fixture();
    expect(await backendRequest('/simulator/box1', {}, request)).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });
});
