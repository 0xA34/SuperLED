import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useUploadQueue } from './use-upload-queue';
import { ApiError } from '@/shared/lib/api';
import type { ReactNode } from 'react';

const state = vi.hoisted(() => ({ upload: vi.fn(), tag: vi.fn(), ready: false }));
vi.mock('@/shared/config/mock', () => ({ MOCK_ENABLED: false }));
vi.mock('./api', () => ({ uploadMedia: state.upload, updateMediaTag: state.tag, deleteMedia: vi.fn() }));
vi.mock('./hooks', () => ({ useMediaQuery: () => ({ data: { media: state.ready ? [{ id: 'uploaded', status: 'READY' }] : [], jobs: [] } }) }));
beforeEach(() => { vi.clearAllMocks(); state.ready = false; });
afterEach(cleanup);
function show() {
  const qc = new QueryClient();
  return renderHook(() => useUploadQueue(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> });
}

it('allows starting selected files and prevents duplicate submissions while uploading', async () => {
  let complete!: (ids: string[]) => void;
  state.upload.mockImplementation(() => new Promise<string[]>(resolve => { complete = resolve; }));
  const view = show();
  act(() => view.result.current.addFiles([new File(['data'], 'photo.png')]));
  expect(view.result.current.busy).toBe(false);
  act(() => { view.result.current.startAll('main', '', []); view.result.current.startAll('main', '', []); });
  expect(view.result.current.busy).toBe(true);
  expect(state.upload).toHaveBeenCalledOnce();
  await act(async () => { state.ready = true; complete(['uploaded']); });
  view.rerender();
  await waitFor(() => expect(view.result.current.counts.ready).toBe(1));
  expect(view.result.current.busy).toBe(false);
});

it('retries metadata without uploading the same file a second time', async () => {
  state.upload.mockRejectedValue(new ApiError(502, 'MEDIA_TAG_SAVE_FAILED', 'Retry tags', { mediaId: 'uploaded' }));
  state.tag.mockResolvedValue({ id: 'uploaded' });
  const view = show();
  act(() => view.result.current.addFiles([new File(['data'], 'photo.png')]));
  act(() => view.result.current.startAll('main', '', ['news']));
  await waitFor(() => expect(view.result.current.counts.failed).toBe(1));
  state.ready = true; view.rerender();
  expect(view.result.current.counts.failed).toBe(1);
  await act(async () => { view.result.current.retry(view.result.current.rows[0]!.id, 'main', '', ['news']); });
  await waitFor(() => expect(view.result.current.counts.ready).toBe(1));
  expect(state.upload).toHaveBeenCalledOnce();
  expect(state.tag).toHaveBeenCalledWith('uploaded', 'news');
});
