import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CreatePlaylistDialog } from './CreatePlaylistDialog';

const state = vi.hoisted(() => ({ loaded: true, mutate: vi.fn() }));
vi.mock('@/shared/hooks/useUnits', () => ({
  // Scope can return new collections after any render or query refresh.
  useScope: () => ({
    units: state.loaded ? [{ id: 'main', name: 'Đơn vị chính' }, { id: 'other', name: 'Đơn vị khác' }] : [],
    writableUnitIds: new Set(['main', 'other']), currentUnitId: null,
  }),
}));
vi.mock('../hooks', () => ({ useCreatePlaylistMutation: () => ({ mutate: state.mutate, isPending: false }) }));

const onOpenChange = vi.fn();
const dialog = (open = true) => <MemoryRouter><CreatePlaylistDialog open={open} onOpenChange={onOpenChange} /></MemoryRouter>;
beforeEach(() => { state.loaded = true; vi.clearAllMocks(); });
afterEach(cleanup);

it('keeps the typed name, description and chosen unit across scope refreshes', async () => {
  const user = userEvent.setup(), view = render(dialog());
  await user.type(screen.getByLabelText(/Tên playlist/), 'Lịch phát sảnh chính');
  await user.type(screen.getByLabelText('Mô tả (tùy chọn)'), 'Nội dung giới thiệu công ty');
  await user.selectOptions(screen.getByRole('combobox'), 'other');
  view.rerender(dialog());
  expect(screen.getByLabelText(/Tên playlist/)).toHaveValue('Lịch phát sảnh chính');
  expect(screen.getByLabelText('Mô tả (tùy chọn)')).toHaveValue('Nội dung giới thiệu công ty');
  expect(screen.getByRole('combobox')).toHaveValue('other');
  await user.click(screen.getByRole('button', { name: 'Tạo và biên tập' }));
  expect(state.mutate).toHaveBeenCalledWith({ unitId: 'other', name: 'Lịch phát sảnh chính', description: 'Nội dung giới thiệu công ty', items: [] }, expect.any(Object));
});

it('resets the form when a new creation is opened', async () => {
  const user = userEvent.setup(), view = render(dialog());
  await user.type(screen.getByLabelText(/Tên playlist/), 'Bản trước');
  view.rerender(dialog(false));
  view.rerender(dialog());
  expect(screen.getByLabelText(/Tên playlist/)).toHaveValue('');
  expect(screen.getByLabelText('Mô tả (tùy chọn)')).toHaveValue('');
});

it('selects the default unit when units load without clearing text already entered', async () => {
  state.loaded = false;
  const user = userEvent.setup(), view = render(dialog());
  await user.type(screen.getByLabelText(/Tên playlist/), 'Đang soạn');
  state.loaded = true;
  view.rerender(dialog());
  expect(screen.getByRole('combobox')).toHaveValue('main');
  expect(screen.getByLabelText(/Tên playlist/)).toHaveValue('Đang soạn');
});
