import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CreatePlaylistDialog } from './CreatePlaylistDialog';

const state = vi.hoisted(() => ({ empty: false }));
vi.mock('@/shared/config/mock', () => ({ MOCK_ENABLED: false }));
vi.mock('@/shared/hooks/useUnits', () => ({ useScope: () => ({
  units: [{ id: 'main', name: 'Đơn vị chính' }, { id: 'other', name: 'Đơn vị khác' }],
  writableUnitIds: new Set(['main', 'other']), currentUnitId: 'main',
}) }));
vi.mock('@/features/media/hooks', () => ({ useMediaQuery: () => ({
  data: { media: state.empty ? [] : [
    { id: 'image-main', unitId: 'main', name: 'Ảnh sảnh.png', type: 'IMAGE', status: 'READY' },
    { id: 'video-other', unitId: 'other', name: 'Video chi nhánh.mp4', type: 'VIDEO', status: 'READY' },
    { id: 'processing', unitId: 'main', name: 'Đang xử lý.mp4', type: 'VIDEO', status: 'PROCESSING' },
  ] }, isLoading: false, error: null,
}) }));

beforeEach(() => { state.empty = false; localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/playlists']}><Routes>
    <Route path="/playlists" element={<CreatePlaylistDialog open onOpenChange={() => undefined} />} />
    <Route path="/playlists/:id" element={<h1>Biên tập playlist vừa tạo</h1>} />
    <Route path="/media" element={<h1>Kho media</h1>} />
  </Routes></MemoryRouter></QueryClientProvider>);
}

it('creates a valid Go playlist with a selected ready media item, then opens the editor', async () => {
  const fetch = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === '/api/units') return Response.json([{ id: 'main' }, { id: 'other' }]);
    if (url.startsWith('/api/plans?')) return Response.json({ body: { Lists: [], Slots: [], Fallback: '' }, rev: 0 });
    if (url === '/api/plans/save?unit=main') {
      const data = JSON.parse(String(options?.body));
      expect(data).toMatchObject({ Rev: 0, Body: { Lists: [{ Name: 'Sảnh chính', Items: [{ Media: 'image-main', Seconds: 10 }] }] } });
      return Response.json({ ok: true });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  const user = userEvent.setup(); show();
  await user.type(screen.getByLabelText(/Tên playlist/), 'Sảnh chính');
  expect(screen.getByRole('button', { name: 'Tạo và biên tập' })).toBeDisabled();
  expect(screen.queryByLabelText('Đang xử lý.mp4')).not.toBeInTheDocument();
  await user.click(screen.getByLabelText('Ảnh sảnh.png'));
  await user.click(screen.getByRole('button', { name: 'Tạo và biên tập' }));
  expect(await screen.findByRole('heading', { name: 'Biên tập playlist vừa tạo' })).toBeInTheDocument();
  expect(fetch.mock.calls.filter(([url]) => url.startsWith('/api/plans/save'))).toHaveLength(1);
});

it('clears selected media when switching units and preserves entered text', async () => {
  const user = userEvent.setup(); show();
  await user.type(screen.getByLabelText(/Tên playlist/), 'Playlist của tôi');
  await user.click(screen.getByLabelText('Ảnh sảnh.png'));
  await user.selectOptions(screen.getByRole('combobox'), 'other');
  expect(screen.getByLabelText(/Tên playlist/)).toHaveValue('Playlist của tôi');
  expect(screen.queryByLabelText('Ảnh sảnh.png')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Video chi nhánh.mp4')).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Tạo và biên tập' })).toBeDisabled();
});

it('guides users to the media library when there is no ready content', async () => {
  state.empty = true;
  const user = userEvent.setup(); show();
  expect(screen.getByText('Đơn vị chưa có nội dung sẵn sàng')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Tạo và biên tập' })).toBeDisabled();
  await user.click(screen.getByRole('link', { name: 'Mở kho media' }));
  expect(screen.getByRole('heading', { name: 'Kho media' })).toBeInTheDocument();
});
