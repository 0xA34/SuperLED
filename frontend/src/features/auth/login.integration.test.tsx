import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { resetDb, getDb } from '@/mocks/db';
import App from '@/App';
import { useSessionStore } from '@/shared/auth/session-store';
import { DEMO_PASSWORD } from '@/mocks/db/seed';

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

beforeEach(() => {
  resetDb();
  localStorage.clear();
  useSessionStore.setState({ user: null, scopeUnitId: null, theme: 'dark', sidebarCollapsed: false });
  window.history.pushState({}, '', '/login');
});

describe('Đăng nhập (BE-01/02/03) — tích hợp qua MSW', () => {
  it('Operator đăng nhập thành công và KHÔNG thấy mục quản trị tài khoản trong menu', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Trang đăng nhập hiển thị
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Tài khoản/), 'op.hcm');
    await user.type(screen.getByLabelText(/Mật khẩu/), DEMO_PASSWORD);
    await user.click(screen.getByRole('button', { name: /Đăng nhập$/ }));

    // Vào được trang tổng quan
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tổng quan' })).toBeInTheDocument(), { timeout: 5000 });

    // Menu: có Thiết bị, Media, Lịch… nhưng KHÔNG có Đơn vị & Người dùng / Nhật ký
    expect(screen.getByRole('link', { name: /Thiết bị/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Đơn vị & Người dùng/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Nhật ký thao tác/ })).not.toBeInTheDocument();
    // Operator cũng không thấy mục Ghép thiết bị (chỉ admin được ghép — 2.1)
    expect(screen.queryByRole('link', { name: /Ghép thiết bị/ })).not.toBeInTheDocument();

    // Phiên đã được lưu
    const db = getDb();
    expect([...db.sessions.values()].some((s) => s.userId === 'usr-op-hcm' && !s.revoked)).toBe(true);
  });

  it('Sai mật khẩu 1 lần báo lỗi; sai liên tiếp sẽ xuất hiện CAPTCHA', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: 'Đăng nhập' });

    const username = screen.getByLabelText(/Tài khoản/);
    const password = screen.getByLabelText(/Mật khẩu/);
    await user.type(username, 'hcm.admin');
    await user.type(password, 'sai-mat-khau');
    await user.click(screen.getByRole('button', { name: /Đăng nhập$/ }));

    expect(await screen.findByText('Tài khoản hoặc mật khẩu không đúng.', {}, { timeout: 5000 })).toBeInTheDocument();

    // Lần sai thứ 2 → yêu cầu CAPTCHA
    await user.click(screen.getByRole('button', { name: /Đăng nhập$/ }));
    await waitFor(() => expect(screen.getByLabelText(/Mã xác nhận/)).toBeInTheDocument(), { timeout: 8000 });
  }, 15000);

  it('Gõ URL quản trị trực tiếp khi là Operator bị chặn (route guard)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: 'Đăng nhập' });
    await user.type(screen.getByLabelText(/Tài khoản/), 'op.hcm');
    await user.type(screen.getByLabelText(/Mật khẩu/), DEMO_PASSWORD);
    await user.click(screen.getByRole('button', { name: /Đăng nhập$/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tổng quan' })).toBeInTheDocument(), { timeout: 5000 });

    // Điều hướng trực tiếp tới /system/units
    act(() => {
      window.history.pushState({}, '', '/system/units');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByText('Bạn không có quyền truy cập trang này', {}, { timeout: 5000 })).toBeInTheDocument();
    act(() => {
      window.history.pushState({}, '', '/system/audit');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByText('Bạn không có quyền truy cập trang này', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
