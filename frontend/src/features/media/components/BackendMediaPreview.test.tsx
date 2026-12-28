import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BackendMediaPreview } from './BackendMediaPreview';
const request = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/api', () => ({ backendApiRequest: request }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('loads protected content on demand and releases its object URL when closed', async () => {
  const revoke = vi.fn();
  vi.stubGlobal('URL', class extends URL { static createObjectURL = vi.fn(() => 'blob:preview'); static revokeObjectURL = revoke; });
  request.mockResolvedValue(new Blob(['image']));
  const user = userEvent.setup(); render(<BackendMediaPreview mediaId="image1" unitId="main" type="IMAGE" />);
  expect(request).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Xem tệp đã xử lý' }));
  expect(await screen.findByRole('img')).toHaveAttribute('src', 'blob:preview');
  expect(request).toHaveBeenCalledWith('/media/image1/play?unit=main', expect.objectContaining({ responseType: 'blob', signal: expect.any(AbortSignal) }));
  await user.click(screen.getByRole('button', { name: 'Đóng bản xem' }));
  expect(revoke).toHaveBeenCalledWith('blob:preview');
});

it('cancels an in-flight preview download', async () => {
  request.mockImplementation(() => new Promise(() => undefined));
  const user = userEvent.setup(); render(<BackendMediaPreview mediaId="video1" unitId="main" type="VIDEO" />);
  await user.click(screen.getByRole('button', { name: 'Xem tệp đã xử lý' }));
  const signal = request.mock.calls[0]![1].signal as AbortSignal;
  await user.click(screen.getByRole('button', { name: 'Hủy tải bản xem' }));
  expect(signal.aborted).toBe(true);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
