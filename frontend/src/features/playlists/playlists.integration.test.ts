/**
 * @vitest-environment node — gọi API trực tiếp qua MSW (không cần jsdom).
 * BE-09 · NT-06 — kiểm tra "server" mock cho playlist:
 * - Chỉ media READY; media khác đơn vị bị từ chối KỂ CẢ KHI GỌI API TRỰC TIẾP (NT-06).
 * - Thời lượng ảnh > 0; thứ tự mục duy nhất sau khi lưu; trùng media bị từ chối.
 * - Sửa playlist KHÔNG đổi ảnh chụp bản đã phát hành.
 * - Xóa playlist đang được lịch dùng → 409 kèm danh sách lịch.
 * - NT-06: tài khoản đơn vị A không đọc/sửa được playlist của B.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb, resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => resetDb());

const ORIGIN = 'http://mock.local';

async function call(method: string, path: string, token?: string, body?: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${ORIGIN}/api/v1${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

async function login(username: string): Promise<string> {
  const r = await call('POST', '/auth/login', undefined, { username, password: DEMO_PASSWORD });
  expect(r.status).toBe(200);
  return String(r.body.accessToken);
}

describe('BE-09 · Playlist — tích hợp qua MSW', () => {
  it('tạo playlist: trả về đúng mục với position duy nhất 0..n-1; ảnh giữ thời lượng, video bỏ thời lượng', async () => {
    const token = await login('hcm.admin');
    const r = await call('POST', '/playlists', token, {
      unitId: 'u-hcm',
      name: 'PL kiểm thử',
      items: [
        { mediaId: 'med-1', imageDurationSec: 99 }, // video → bỏ qua thời lượng
        { mediaId: 'med-2', imageDurationSec: 12 }, // ảnh → giữ 12
      ],
    });
    expect(r.status).toBe(201);
    const pl = r.body.playlist as { id: string; items: { mediaId: string; position: number; imageDurationSec: number | null }[] };
    expect(pl.items.map((i) => i.position)).toEqual([0, 1]);
    expect(pl.items[0]).toMatchObject({ mediaId: 'med-1', imageDurationSec: null });
    expect(pl.items[1]).toMatchObject({ mediaId: 'med-2', imageDurationSec: 12 });
  });

  it('từ chối media chưa READY và thời lượng ảnh ≤ 0', async () => {
    const token = await login('hcm.admin');
    const notReady = await call('POST', '/playlists', token, { unitId: 'u-hcm', name: 'PL lỗi', items: [{ mediaId: 'med-4', imageDurationSec: null }] });
    expect(notReady.status).toBe(400);
    expect(notReady.body.code).toBe('MEDIA_NOT_READY');

    const badDur = await call('POST', '/playlists', token, { unitId: 'u-hcm', name: 'PL lỗi', items: [{ mediaId: 'med-2', imageDurationSec: 0 }] });
    expect(badDur.status).toBe(400);
    expect(badDur.body.code).toBe('BAD_IMAGE_DURATION');
    expect(badDur.body.index).toBe(0);
  });

  it('NT-06: media đơn vị khác bị từ chối KỂ CẢ KHI GỌI API TRỰC TIẾP (media HCM vào playlist HN)', async () => {
    const token = await login('hanoi.admin');
    const r = await call('POST', '/playlists', token, { unitId: 'u-hn', name: 'PL HN lỗi', items: [{ mediaId: 'med-1', imageDurationSec: null }] });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('UNIT_MISMATCH');
  });

  it('trùng media trong một playlist bị từ chối (thứ tự mục duy nhất)', async () => {
    const token = await login('hcm.admin');
    const r = await call('POST', '/playlists', token, {
      unitId: 'u-hcm', name: 'PL trùng',
      items: [{ mediaId: 'med-1', imageDurationSec: null }, { mediaId: 'med-1', imageDurationSec: null }],
    });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('DUPLICATE_MEDIA');
  });

  it('sửa playlist KHÔNG đổi ảnh chụp bản đã phát hành (rel-7 giữ nguyên danh mục tệp)', async () => {
    const db = getDb();
    const rel = db.releases.find((r) => r.id === 'rel-7')!;
    const before = JSON.stringify(rel.snapshot);
    const token = await login('hcm.admin');
    const r = await call('PATCH', '/playlists/pl-1', token, {
      name: 'Giới thiệu Toàn Trung (đổi tên)',
      items: [{ mediaId: 'med-2', imageDurationSec: 15 }, { mediaId: 'med-1', imageDurationSec: null }],
    });
    expect(r.status).toBe(200);
    expect(JSON.stringify(rel.snapshot)).toBe(before);
    // và file entry của bản đã giao không có med-2
    expect(rel.snapshot.files.some((f) => f.mediaId === 'med-2')).toBe(false);
  });

  it('xóa playlist đang được lịch dùng → 409 kèm danh sách lịch', async () => {
    const token = await login('hcm.admin');
    const r = await call('DELETE', '/playlists/pl-1', token);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('PLAYLIST_IN_USE');
    const schedules = r.body.schedules as { id: string; title: string }[];
    expect(schedules.length).toBeGreaterThan(0);
    expect(schedules.some((s) => s.id === 'sch-1')).toBe(true);
  });

  it('xóa playlist không còn lịch/nội dung mặc định dùng → 200', async () => {
    const token = await login('hcm.admin');
    const created = await call('POST', '/playlists', token, { unitId: 'u-hcm', name: 'PL tạm', items: [] });
    const id = (created.body.playlist as { id: string }).id;
    const r = await call('DELETE', `/playlists/${id}`, token);
    expect(r.status).toBe(200);
    expect(r.body.deleted).toBe(true);
  });

  it('NT-06: tài khoản HN không đọc/sửa được playlist HCM (404)', async () => {
    const hn = await login('hanoi.admin');
    const list = await call('GET', '/playlists', hn);
    const items = list.body.playlists as { unitId: string }[];
    expect(items.every((p) => p.unitId !== 'u-hcm')).toBe(true);

    const detail = await call('GET', '/playlists/pl-1', hn);
    expect(detail.status).toBe(404);

    const patch = await call('PATCH', '/playlists/pl-1', hn, { name: 'hack' });
    expect(patch.status).toBe(404);

    const del = await call('DELETE', '/playlists/pl-1', hn);
    expect(del.status).toBe(404);
  });

  it('meta trả "đang được N bản phát hành dùng" và lịch đang dùng (suy từ dữ liệu thật)', async () => {
    const token = await login('hcm.admin');
    const r = await call('GET', '/playlists', token);
    const meta = r.body.meta as { id: string; releaseCount: number; usedBySchedules: { id: string }[] }[];
    const pl1 = meta.find((m) => m.id === 'pl-1');
    expect(pl1?.releaseCount).toBeGreaterThanOrEqual(1);
    expect(pl1?.usedBySchedules.map((s) => s.id)).toContain('sch-1');
  });
});
