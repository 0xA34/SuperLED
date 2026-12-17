/**
 * NT-03 · NT-06 — kiểm tra tích hợp qua MSW (server giả lập kiểm tra quyền + phạm vi thật sự):
 * - Hai Box trùng tên: ghép đúng Box theo mã → chỉ Box đó nhận liên kết đúng đơn vị, Box kia vẫn chờ.
 * - Mã đã dùng / hết hạn bị từ chối.
 * - Hai lần duyệt đồng thời → chỉ một liên kết (lần sau 409).
 * - Backend chưa cấp token (lần đầu) → 503, phiên vẫn còn để thử lại.
 * - Operator gọi thẳng API ghép → 403; đơn vị ngoài phạm vi → 403.
 * - Thu hồi → "Chờ thiết bị xác nhận"; bộ mô phỏng đưa Box liên lạc lại về hàng chờ ghép.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';
import { getDb, resetDb } from '@/mocks/db';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
import { startSimulator, stopSimulator } from '@/mocks/simulator/deviceSimulator';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

beforeEach(() => {
  resetDb();
  localStorage.clear();
});

interface CallResult {
  status: number;
  body: Record<string, unknown>;
}

async function call(method: string, path: string, token?: string, body?: unknown): Promise<CallResult> {
  const res = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

async function login(username: string): Promise<string> {
  const r = await call('POST', '/auth/login', undefined, { username, password: DEMO_PASSWORD });
  expect(r.status).toBe(200);
  return String(r.body.accessToken);
}

describe('NT-03 · Ghép thiết bị — tích hợp qua MSW', () => {
  it('hàng chờ KHÔNG trả mã 6 số', async () => {
    const token = await login('hcm.admin');
    const res = await call('GET', '/pairing/pending', token);
    expect(res.status).toBe(200);
    const items = res.body.items as Record<string, unknown>[];
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      expect(it).not.toHaveProperty('code');
      expect(JSON.stringify(it)).not.toContain('715204');
    }
  });

  it('hai Box trùng tên: ghép Box A bằng mã → chỉ A được liên kết đúng đơn vị, B vẫn chờ', async () => {
    const token = await login('hcm.admin');
    // pair-2 (mã 715204) và pair-2b (mã 604217) cùng tên "Toàn Trung · LED GOB (Box thay thế)"
    const before = await call('GET', '/pairing/pending', token);
    const sameName = (before.body.items as { id: string; deviceName: string }[]).filter((p) => p.deviceName === 'Toàn Trung · LED GOB (Box thay thế)');
    expect(sameName.map((p) => p.id).sort()).toEqual(['pair-2', 'pair-2b']);

    const lookup = await call('POST', '/pairing/lookup', token, { code: '604217' });
    expect(lookup.status).toBe(200);
    const session = lookup.body.session as { id: string; deviceName: string; hardwareId: string };
    expect(session.id).toBe('pair-2b');
    expect(session.hardwareId).toBe('BX-NEW0HCM3');

    const confirm = await call('POST', '/pairing/confirm', token, { sessionId: 'pair-2b', unitId: 'u-hcm' });
    expect(confirm.status).toBe(200);
    const dev = confirm.body.device as { id: string; hardwareId: string; unitId: string };
    expect(dev.hardwareId).toBe('BX-NEW0HCM3');
    expect(dev.unitId).toBe('u-hcm');

    // Chỉ Box A được tạo; Box B (pair-2) vẫn PENDING trong hàng chờ
    const devices = getDb().devices.filter((d) => d.hardwareId === 'BX-NEW0HCM3' || d.hardwareId === 'BX-NEW0HCM2');
    expect(devices).toHaveLength(1);
    expect(devices[0]?.hardwareId).toBe('BX-NEW0HCM3');
    const after = await call('GET', '/pairing/pending', token);
    expect((after.body.items as { id: string }[]).map((p) => p.id)).toContain('pair-2');
    expect((after.body.items as { id: string }[]).map((p) => p.id)).not.toContain('pair-2b');
  });

  it('mã đã dùng và mã hết hạn bị từ chối', async () => {
    const token = await login('hcm.admin');
    const used = await call('POST', '/pairing/lookup', token, { code: '901884' });
    expect(used.status).toBe(409);
    expect(used.body.code).toBe('PAIR_CODE_USED');
    const expired = await call('POST', '/pairing/lookup', token, { code: '560377' });
    expect(expired.status).toBe(410);
    expect(expired.body.code).toBe('PAIR_CODE_EXPIRED');
    const missing = await call('POST', '/pairing/lookup', token, { code: '000000' });
    expect(missing.status).toBe(404);
  });

  it('mã đã được xác nhận rồi: xác nhận lại lần hai → 409, vẫn chỉ một liên kết', async () => {
    const token = await login('hcm.admin');
    // pair-1 (Box "LOTTE MART · LED cong bổ sung"): hcm.admin ghép vào u-hcm (trong phạm vi ghi) lần đầu thành công,
    // lần thứ hai trên cùng phiên → 409 PAIR_ALREADY_CONFIRMED, không tạo thêm thiết bị.
    const first = await call('POST', '/pairing/confirm', token, { sessionId: 'pair-1', unitId: 'u-hcm' });
    expect(first.status).toBe(200);
    const second = await call('POST', '/pairing/confirm', token, { sessionId: 'pair-1', unitId: 'u-hcm' });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('PAIR_ALREADY_CONFIRMED');
    expect(getDb().devices.filter((d) => d.hardwareId === 'BX-NEW0HN01')).toHaveLength(1);
  });

  it('hai lần duyệt ĐỒNG THỜI cùng một phiên → chỉ một liên kết được tạo (lần kia 409)', async () => {
    const token = await login('superadmin');
    const [a, b] = await Promise.all([
      call('POST', '/pairing/confirm', token, { sessionId: 'pair-3', unitId: 'u-hcm' }),
      call('POST', '/pairing/confirm', token, { sessionId: 'pair-3', unitId: 'u-hcm' }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const created = getDb().devices.filter((d) => d.hardwareId === 'BX-NEW0HCM1');
    expect(created).toHaveLength(1);
  });

  it('backend chưa cấp được token ở lần đầu → 503, phiên còn hiệu lực, thử lại thành công', async () => {
    const token = await login('superadmin');
    const first = await call('POST', '/pairing/confirm', token, { sessionId: 'pair-6', unitId: 'u-hcm-q7' });
    expect(first.status).toBe(503);
    expect(first.body.code).toBe('DEVICE_TOKEN_ISSUE_FAILED');
    const lookup = await call('POST', '/pairing/lookup', token, { code: '246801' });
    expect(lookup.status).toBe(200); // vẫn PENDING
    const second = await call('POST', '/pairing/confirm', token, { sessionId: 'pair-6', unitId: 'u-hcm-q7' });
    expect(second.status).toBe(200);
  });

  it('NT-06 · Operator gọi thẳng API ghép → 403; đơn vị ngoài phạm vi → 403', async () => {
    const opToken = await login('op.hcm');
    const pending = await call('GET', '/pairing/pending', opToken);
    expect(pending.status).toBe(403);
    const lookup = await call('POST', '/pairing/lookup', opToken, { code: '715204' });
    expect(lookup.status).toBe(403);
    const confirm = await call('POST', '/pairing/confirm', opToken, { sessionId: 'pair-2', unitId: 'u-hcm' });
    expect(confirm.status).toBe(403);

    // hcm.admin không được ghi vào đơn vị Hà Nội (ngoài phạm vi)
    const hnAdminToken = await login('hcm.admin');
    const outOfScope = await call('POST', '/pairing/confirm', hnAdminToken, { sessionId: 'pair-1', unitId: 'u-hn' });
    expect(outOfScope.status).toBe(403);
    expect(outOfScope.body.code).toBe('UNIT_OUT_OF_SCOPE');
  });

  it('NT-06 · đơn vị A không đọc được thiết bị của đơn vị B', async () => {
    const hnAdmin = await login('hanoi.admin');
    // dev-hcm-1 thuộc u-hcm → hanoi.admin nhận 404
    const r = await call('GET', '/devices/dev-hcm-1', hnAdmin);
    expect(r.status).toBe(404);
    const list = await call('GET', '/devices', hnAdmin);
    const ids = (list.body.devices as { id: string }[]).map((d) => d.id);
    expect(ids).not.toContain('dev-hcm-1');
  });

  it('thu hồi → 409 nếu đã thu hồi; sau khi Box liên lạc lại, thiết bị rời danh sách và vào hàng chờ ghép', async () => {
    const token = await login('superadmin');
    const revoke = await call('POST', '/devices/dev-hcm-1/revoke', token);
    expect(revoke.status).toBe(200);
    expect((revoke.body.device as { isRevoked: boolean }).isRevoked).toBe(true);
    const again = await call('POST', '/devices/dev-hcm-1/revoke', token);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_REVOKED');

    // Bộ mô phỏng: cho "mạng" Box hoạt động trở lại rồi chạy vài tick → Box liên lạc lại → về hàng chờ ghép.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const sim = getDb().sim.get('dev-hcm-1');
      if (sim) {
        sim.networkUp = true;
        sim.revokedContactAt = Date.now() - 1;
      }
      startSimulator(50);
      await vi.advanceTimersByTimeAsync(300);
      stopSimulator();
      expect(getDb().devices.some((d) => d.id === 'dev-hcm-1')).toBe(false);
      const pending = getDb().pairingSessions.filter((p) => p.status === 'PENDING' && p.hardwareId === 'BX-A1B2C3D4');
      expect(pending.length).toBeGreaterThan(0);
    } finally {
      stopSimulator();
      vi.useRealTimers();
    }
  });
});
