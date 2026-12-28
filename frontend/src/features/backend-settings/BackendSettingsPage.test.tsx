import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BackendSettings } from './BackendSettingsPage';
import { useSessionStore } from '@/shared/auth/session-store';
import type { BackendConfig } from '@/shared/lib/backend-config';

vi.mock('@/shared/config/mock', () => ({ MOCK_ENABLED: false }));
vi.mock('@/shared/hooks/useUnits', () => ({ useScope: () => ({ units: [{ id: 'main', name: 'Đơn vị chính' }], visibleUnitIds: new Set(['main']), writableUnitIds: new Set(['main']), isLoading: false }) }));
const config: BackendConfig = { Zone: 'UTC', Width: 1920, Height: 1080, X: 0, Y: 0, W: 1920, H: 1080, Bitrate: 3500, BoxKbps: 0, SiteKbps: 0, EmailDelay: 300, Fit: 'contain', From: '', To: '', Email: '', Review: false };
beforeEach(() => { localStorage.clear(); useSessionStore.setState({ user: { id: 'u', username: 'admin', fullName: 'admin', role: 'SUPER_ADMIN', unitId: 'main', isActive: true, scopeGrants: [], assignedDeviceIds: [], fullUnitAccess: true } }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function show() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><BackendSettings section="download" /></QueryClientProvider>);
}

it('validates complete time windows and merges edited fields into the latest server config', async () => {
  let reads = 0;
  const fetch = vi.fn(async (_url: string, options?: RequestInit) => {
    if (options?.method === 'PUT') return Response.json({ ok: true });
    reads++;
    return Response.json(reads === 1 ? config : { ...config, Email: 'new@example.com' });
  });
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); show();
  const start = await screen.findByLabelText('Bắt đầu khung tải');
  fireEvent.change(start, { target: { value: '23:00' } });
  expect(screen.getByRole('button', { name: 'Lưu cấu hình' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Kết thúc khung tải'), { target: { value: '05:00' } });
  await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
  await waitFor(() => expect(fetch.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(true));
  const sent = fetch.mock.calls.find(([, options]) => options?.method === 'PUT')![1]!;
  expect(JSON.parse(String(sent.body))).toMatchObject({ From: '23:00', To: '05:00', Email: 'new@example.com', Width: 1920, Review: false });
});
