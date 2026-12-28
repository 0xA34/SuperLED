import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PairingWizard } from './components/PairingWizard';
import { useSessionStore } from '@/shared/auth/session-store';

vi.mock('@/shared/config/mock', () => ({ MOCK_ENABLED: false }));
vi.mock('@/shared/hooks/useUnits', () => ({ useScope: () => ({ units: [], timezone: 'Asia/Ho_Chi_Minh' }) }));

beforeEach(() => { localStorage.clear(); useSessionStore.setState({ user: null }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function lookup() {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><PairingWizard onPaired={() => undefined} /></QueryClientProvider>);
  await user.click(screen.getByRole('textbox', { name: /chữ số 1/ }));
  await user.paste('012345');
  await user.click(screen.getByRole('button', { name: 'Đối chiếu mã' }));
  return user;
}

it('lets a valid legacy code advance without displaying a fabricated expiry or NaN', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ Name: 'Box cũ', SDK: '28' })));
  const user = await lookup();
  expect(await screen.findByText('Box cũ')).toBeInTheDocument();
  expect(screen.getByText('Máy chủ sẽ kiểm tra thời hạn mã khi xác nhận.')).toBeInTheDocument();
  expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  const next = screen.getByRole('button', { name: 'Đúng Box này, chọn đơn vị' });
  expect(next).toBeEnabled();
  await user.click(next);
  expect(screen.getByRole('combobox', { name: 'Đơn vị quản lý thiết bị' })).toBeInTheDocument();
});

it('shows the real server reason when a code is rejected', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'Mã đã dùng, sai hoặc hết hạn.' }, { status: 400 })));
  await lookup();
  expect(await screen.findByText('Mã đã dùng, sai hoặc hết hạn.')).toBeInTheDocument();
  expect(screen.queryByText('Không đối chiếu được mã. Vui lòng thử lại.')).not.toBeInTheDocument();
});

it('still blocks a known expired code', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ Name: 'Box hết hạn', Expires: '2000-01-01T00:00:00Z' })));
  await lookup();
  expect(await screen.findByText('Mã đã hết hạn')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Đúng Box này, chọn đơn vị' })).toBeDisabled();
});
