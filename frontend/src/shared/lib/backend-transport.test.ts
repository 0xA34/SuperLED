import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('@/shared/config/mock', () => ({ MOCK_ENABLED: false }));
import { api, backendApiRequest, writeStoredSession, readStoredSession, setSessionExpiredHandler } from './api';

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); setSessionExpiredHandler(null); });

it('refreshes real tokens with a bearer refresh token and retries the request', async () => {
  writeStoredSession({ accessToken: 'old', refreshToken: 'refresh' });
  const fetch = vi.fn().mockResolvedValueOnce(new Response('{"error":"expired"}', { status: 401 }))
    .mockResolvedValueOnce(Response.json({ access: 'new', refresh: 'new-refresh' }))
    .mockResolvedValueOnce(Response.json({ ID: 'u1', Login: 'admin', Role: 'super', Unit: 'main' }));
  vi.stubGlobal('fetch', fetch);
  const me = await api.get<{ user: { role: string } }>('/auth/me');
  expect(me.user.role).toBe('SUPER_ADMIN');
  expect(fetch.mock.calls[1]).toEqual(['/api/refresh', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer refresh' }), body: undefined })]);
  expect(fetch.mock.calls[2]?.[1].headers.Authorization).toBe('Bearer new');
  expect(readStoredSession()?.accessToken).toBe('new');
});

it('surfaces backend error messages without falling back to mock data', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'Không có quyền.' }, { status: 403 })));
  await expect(api.get('/devices')).rejects.toMatchObject({ status: 403, message: 'Không có quyền.' });
});

it('clears the session after refresh failure', async () => {
  writeStoredSession({ accessToken: 'old', refreshToken: 'refresh' });
  const expired = vi.fn(); setSessionExpiredHandler(expired);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'expired' }, { status: 401 })));
  await expect(api.get('/auth/me')).rejects.toMatchObject({ status: 401 });
  expect(readStoredSession()).toBeNull(); expect(expired).toHaveBeenCalledOnce();
});

it('accepts successful empty logout responses and authenticated binary downloads', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 200 })).mockResolvedValueOnce(new Response('image bytes'));
  vi.stubGlobal('fetch', fetch);
  await expect(api.post('/auth/logout')).resolves.toBeUndefined();
  const blob = await backendApiRequest<Blob>('/media/id/thumb?unit=main', { responseType: 'blob' });
  expect(blob.size).toBe(11);
});
