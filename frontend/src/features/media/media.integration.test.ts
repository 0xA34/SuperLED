/**
 * @vitest-environment node — môi trường node để FormData/File/Request multipart chạy chuẩn (jsdom treo request.formData()).
 *
 * FE-03 · BE-07/08 · VH-04 — kiểm tra tích hợp qua MSW:
 * - Tải đồng thời 1 tệp hợp lệ + 1 tệp hỏng (tên chứa "hong") → mỗi tệp một bản ghi, kết quả độc lập.
 * - FFmpeg mô phỏng 2 worker: tải 3 tệp video cùng lúc → tối đa 2 tệp PROCESSING, tệp thứ 3 PENDING ("Chờ xử lý").
 * - Sai định dạng bị từ chối ngay, nêu tên tệp; quyền & phạm vi kiểm tra phía "server" (NT-06).
 * - Hạn sử dụng (VH-04) chỉ đặt được khi đơn vị bật cờ contentExpiry; validation end > start.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb, resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
import { startMediaWorker, stopMediaWorker } from '@/mocks/simulator/mediaQueue';
import { buildMediaUsage } from '@/mocks/db/seed-usage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

beforeEach(() => {
  resetDb();
  // Môi trường node không có localStorage — handler không dùng nên bỏ qua.
  startMediaWorker();
});

afterEach(() => {
  stopMediaWorker();
});

interface CallResult {
  status: number;
  body: Record<string, unknown>;
}

// Môi trường node cần URL tuyệt đối (không có document.baseURI); handler MSW dùng mẫu */api/v1 nên khớp mọi origin.
const ORIGIN = 'http://mock.local';

async function call(method: string, path: string, token?: string, body?: unknown): Promise<CallResult> {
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

async function upload(token: string, files: File[], unitId = 'u-hcm'): Promise<CallResult> {
  const fd = new FormData();
  fd.set('unitId', unitId);
  for (const f of files) fd.append('files', f, f.name);
  const res = await fetch(`${ORIGIN}/api/v1/media/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('FE-03 · Media — tích hợp qua MSW', () => {
  it('tệp sai định dạng bị từ chối ngay, lỗi nêu tên tệp', async () => {
    const token = await login('hcm.admin');
    const r = await upload(token, [new File(['x'], 'tai-lieu.pdf', { type: 'application/pdf' })]);
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('UNSUPPORTED_MEDIA');
    const invalid = r.body.invalid as { name: string }[];
    expect(invalid.map((i) => i.name)).toEqual(['tai-lieu.pdf']);
  });

  it('video hợp lệ + tệp hỏng tải đồng thời → tiến trình/kết quả độc lập', async () => {
    const token = await login('hcm.admin');
    const okFile = new File([new Uint8Array(4096)], 'clip-hop-le.mp4', { type: 'video/mp4' });
    const badFile = new File([new Uint8Array(4096)], 'video_hong.mp4', { type: 'video/mp4' });
    const r = await upload(token, [okFile, badFile]);
    expect(r.status).toBe(201);
    const [okId, badId] = r.body.created as string[];

    const db = getDb();
    const okRow = db.media.find((m) => m.id === okId);
    const badRow = db.media.find((m) => m.id === badId);
    expect(okRow?.name).toBe('clip-hop-le.mp4');
    expect(badRow?.name).toBe('video_hong.mp4');

    // Chờ worker mô phỏng xử lý xong (video tối đa ~5.2s)
    let tries = 0;
    while (tries < 80 && (db.mediaJobs.has(okId!) || db.mediaJobs.has(badId!))) {
      await wait(150);
      tries += 1;
    }
    expect(db.media.find((m) => m.id === okId)?.status).toBe('READY');
    expect(db.media.find((m) => m.id === badId)?.status).toBe('FAILED');
    expect(db.media.find((m) => m.id === badId)?.failureReason).toBe('CORRUPT_FILE');
    expect(db.media.find((m) => m.id === okId)?.outputs.length).toBeGreaterThan(0);
  }, 20000);

  it('2 worker FFmpeg mô phỏng: 3 tệp video cùng lúc → tối đa 2 PROCESSING, tệp thứ 3 ở "Chờ xử lý" (PENDING)', async () => {
    const token = await login('hcm.admin');
    const files = [1, 2, 3].map((i) => new File([new Uint8Array(2048)], `clip-${i}.mp4`, { type: 'video/mp4' }));
    const r = await upload(token, files);
    expect(r.status).toBe(201);
    const ids = r.body.created as string[];
    const jobs = getDb().mediaJobs;
    const states = ids.map((id) => jobs.get(id)?.state);
    expect(states.filter((s) => s === 'PROCESSING').length).toBeLessThanOrEqual(2);
    expect(states.filter((s) => s === 'PROCESSING').length).toBe(2);
    expect(states.filter((s) => s === 'PENDING').length).toBe(1);
    // Tệp PENDING có trạng thái media PENDING ("Chờ xử lý")
    const pendingId = ids.find((id) => jobs.get(id)?.state === 'PENDING')!;
    expect(getDb().media.find((m) => m.id === pendingId)?.status).toBe('PENDING');
  });

  it('NT-06 · upload vào đơn vị ngoài phạm vi → 403; Operator xóa media → 403', async () => {
    const hnAdmin = await login('hanoi.admin');
    const out = await upload(hnAdmin, [new File([new Uint8Array(16)], 'a.png', { type: 'image/png' })], 'u-hcm');
    expect(out.status).toBe(403);
    expect(out.body.code).toBe('UNIT_OUT_OF_SCOPE');

    const op = await login('op.hcm');
    const del = await call('DELETE', '/media/med-1', op);
    expect(del.status).toBe(403);
  });

  it('NT-06 · media của đơn vị B không hiện trong danh sách đơn vị A; chi tiết trả 404', async () => {
    const hnAdmin = await login('hanoi.admin');
    const list = await call('GET', '/media', hnAdmin);
    const items = list.body.media as { id: string; unitId: string }[];
    expect(items.every((m) => m.unitId !== 'u-hcm')).toBe(true);
    const detail = await call('GET', '/media/med-1', hnAdmin);
    expect(detail.status).toBe(404);
  });

  it('VH-04 · đặt hạn sử dụng: chỉ khi cờ contentExpiry bật; end phải sau start; để trống = lâu dài', async () => {
    // Tìm một media thuộc đơn vị có contentExpiry bật và một đơn vị tắt
    const db = getDb();
    const unitWith = db.units.find((u) => u.features.contentExpiry);
    const unitWithout = db.units.find((u) => !u.features.contentExpiry);
    expect(unitWith).toBeTruthy();
    expect(unitWithout).toBeTruthy();
    const token = await login('superadmin');

    const okMedia = db.media.find((m) => m.unitId === unitWith!.id)!;
    const bad = await call('PATCH', `/media/${okMedia.id}/expiry`, token, { startAt: '2026-12-20T00:00:00.000Z', endAt: '2026-12-19T00:00:00.000Z' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('EXPIRY_INVALID');

    const ok = await call('PATCH', `/media/${okMedia.id}/expiry`, token, { startAt: '2026-12-18T00:00:00.000Z', endAt: '2026-12-20T00:00:00.000Z' });
    expect(ok.status).toBe(200);
    expect((ok.body.media as { expiry: { endAt: string } }).expiry.endAt).toBe('2026-12-20T00:00:00.000Z');

    const cleared = await call('PATCH', `/media/${okMedia.id}/expiry`, token, { startAt: null, endAt: null });
    expect(cleared.status).toBe(200);
    expect((cleared.body.media as { expiry: unknown }).expiry).toBeNull();

    const disabledMedia = db.media.find((m) => m.unitId === unitWithout!.id);
    if (disabledMedia) {
      const off = await call('PATCH', `/media/${disabledMedia.id}/expiry`, token, { startAt: null, endAt: '2026-12-20T00:00:00.000Z' });
      expect(off.status).toBe(403);
      expect(off.body.code).toBe('FEATURE_DISABLED');
    }
  });

  it('xóa media đang được phiên bản hiệu lực dùng → physicalDeleteDelayed = true', async () => {
    const token = await login('superadmin');
    const db = getDb();
    const usageMap = buildMediaUsage(db.playlists, db.releases, db.units);
    const used = db.media.find((m) => (usageMap.get(m.id) ?? []).some((u) => u.kind === 'RELEASE' && u.effective));
    expect(used).toBeTruthy();
    const r = await call('DELETE', `/media/${used!.id}`, token);
    expect(r.status).toBe(200);
    expect(r.body.physicalDeleteDelayed).toBe(true);
    expect(getDb().media.some((m) => m.id === used!.id)).toBe(false);
  });
  it('lọc, sắp xếp và phân trang media trong phạm vi ở mock server', async () => {
    const token = await login('hcm.admin'); const db = getDb(); const seed = db.media.find((m) => m.unitId === 'u-hcm')!;
    for (let i=0;i<45;i++) db.media.push({...seed,id:`page-media-${i}`,name:`Page Media ${String(i).padStart(2,'0')}`,folder:'Trang thử'});
    const first=await call('GET','/media?page=1&scope=u-hcm&folder=Trang%20th%E1%BB%AD&sort=name&direction=desc',token);
    const last=await call('GET','/media?page=3&scope=u-hcm&folder=Trang%20th%E1%BB%AD&sort=name&direction=desc',token);
    expect(first.status).toBe(200);expect(first.body.total).toBe(45);expect(first.body.media).toHaveLength(20);expect(last.body.media).toHaveLength(5);
    expect((first.body.media as {id:string}[])[0]?.id).toBe('page-media-44');
    const out=await call('GET','/media?page=1&scope=u-hn',token);expect(out.body.media).toEqual([]);expect((out.body.storage as {byUnit:unknown[]}).byUnit).toEqual([]);
  });

});
