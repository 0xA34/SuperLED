import { loadPlayQueue } from '../simulator/playQueueStorage';
import { auditLog } from '../services/audit-log';
/** CSDL giả lập dùng chung cho các handler MSW (reset khi tải lại trang). */
import { buildDb } from './seed';
import type { MockDbShape, MockUser } from './types';
import type { AuditEntry } from '@/shared/types/domain';
import type { Role } from '@/shared/auth/permissions';

const globalKey = '__ledMockDb__';

type GlobalWithDb = typeof globalThis & { [globalKey]?: MockDbShape };

export function getDb(): MockDbShape {
  const g = globalThis as GlobalWithDb;
  if (!g[globalKey]) {
    g[globalKey] = buildDb();
    g[globalKey].queuedPlays = loadPlayQueue();
  }
  return g[globalKey] as MockDbShape;
}

export function resetDb(): void {
  const g = globalThis as GlobalWithDb;
  g[globalKey] = buildDb();
}

let seq = 1000;
export function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Băm "token" giả lập — thực tế Backend lưu hash; mock chỉ cần giá trị không đoán được. */
export function randomToken(prefix: string): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, '').slice(0, 32);
  return `${prefix}.${b64}`;
}

export function addAudit(entry: Omit<AuditEntry, 'id'>, transientSecrets: readonly string[] = []): void {
  auditLog.record(getDb(), nextId('aud'), entry, transientSecrets);
}

export interface MockRequestAuth {
  user: MockUser;
  role: Role;
}

/** Đọc Bearer token từ header và tra user; trả null nếu thiếu/hết hạn/thu hồi. */
export function authenticate(request: Request): MockRequestAuth | null {
  const auth = request.headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return null;
  const db = getDb();
  const session = db.sessions.get(token);
  if (!session || session.revoked) return null;
  if (Date.now() > session.accessExpiresAt) return null;
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || !user.isActive) return null;
  return { user, role: user.role };
}

/** Chạy handler cần đăng nhập; trả 401 nếu chưa xác thực. */
export async function withAuth(
  request: Request,
  handler: (ctx: MockRequestAuth) => Promise<Response> | Response,
): Promise<Response> {
  const ctx = authenticate(request);
  if (!ctx) {
    return new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return handler(ctx);
}
