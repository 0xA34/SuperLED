import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { BackendUserForm } from './BackendUserForm';
import { useSessionStore } from '@/shared/auth/session-store';
import { writeStoredSession, readStoredSession } from '@/shared/lib/api';
import type { Unit } from '@/shared/types/domain';
import type { UserAccountDto } from '../types';

const api = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }));
vi.mock('../api', () => ({ createUser: api.create, updateUser: api.update }));
const account: UserAccountDto = { id: 'admin', username: 'admin', fullName: 'admin', role: 'SUPER_ADMIN', unitId: 'main', isActive: true, scopeGrants: [], assignedDeviceIds: [], fullUnitAccess: true, createdAt: '' };
const features = { reports: true, contentExpiry: true, announcements: true, approvalWorkflow: false, downloadPolicy: true };
const units: Unit[] = [{ id: 'main', name: 'Đơn vị chính', parentId: null, code: 'main', timezone: 'UTC', features, createdAt: '' }, { id: 'child', name: 'Đơn vị con', parentId: 'main', code: 'child', timezone: 'UTC', features, createdAt: '' }];
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); useSessionStore.setState({ user: account }); api.create.mockResolvedValue({ id: 'new' }); api.update.mockResolvedValue(account); });
afterEach(cleanup);
function show(current: UserAccountDto | null = null) {
  const qc = new QueryClient();
  return render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={['/users']}><Routes>
    <Route path="/users" element={<BackendUserForm current={current} units={units} devices={[]} canGrantSuper close={() => undefined} />} />
    <Route path="/login" element={<h1>Đăng nhập lại</h1>} />
  </Routes></MemoryRouter></QueryClientProvider>);
}

it('creates an account using only supported fields and enforces the server password minimum', async () => {
  const user = userEvent.setup(); show();
  await user.type(screen.getByLabelText('Tên đăng nhập'), 'New.User');
  await user.type(screen.getByLabelText('Mật khẩu'), 'short');
  expect(screen.getByRole('button', { name: 'Lưu tài khoản' })).toBeDisabled();
  await user.clear(screen.getByLabelText('Mật khẩu'));
  await user.type(screen.getByLabelText('Mật khẩu'), 'a-password12');
  await user.click(screen.getByLabelText('Đơn vị con'));
  await user.click(screen.getByRole('button', { name: 'Lưu tài khoản' }));
  expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ username: 'new.user', password: 'a-password12', unitId: 'main', scopeGrants: [{ unitId: 'child', includeDescendants: false }] }));
});

it('supports changing the current password and ends the local session after successful save', async () => {
  const user = userEvent.setup(); writeStoredSession({ accessToken: 'old', refreshToken: 'old-refresh' }); show(account);
  expect(screen.getByLabelText('Đơn vị sở hữu')).toBeDisabled();
  expect(screen.getByLabelText('Vai trò')).toBeDisabled();
  await user.type(screen.getByLabelText(/Mật khẩu mới/), 'new-password12');
  await user.click(screen.getByRole('button', { name: 'Lưu tài khoản' }));
  expect(await screen.findByRole('heading', { name: 'Đăng nhập lại' })).toBeInTheDocument();
  expect(api.update).toHaveBeenCalledWith('admin', expect.objectContaining({ password: 'new-password12', unitId: 'main' }));
  expect(readStoredSession()).toBeNull(); expect(useSessionStore.getState().user).toBeNull();
});
