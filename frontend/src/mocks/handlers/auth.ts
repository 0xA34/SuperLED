/**
 * MSW handlers cho xác thực — BE-01 (JWT access/refresh), BE-02 (CAPTCHA), BE-03 (rate limit 429, khóa tài khoản).
 * Mô phỏng: sai 3 lần → yêu cầu CAPTCHA; sai 5 lần → khóa tạm 60 giây (429); quá 5 yêu cầu/giây → 429.
 */
import { http } from 'msw';
import { getDb, randomToken, addAudit, nextId, authenticate } from '../db';
import { toAuthUser } from '../db/types';
import { delay, errorResponse, jsonResponse } from '../lib/delay';

const ACCESS_TTL = 15 * 60 * 1000; // demo ngắn để thấy làm mới token
const REFRESH_TTL = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILURES_BEFORE_CAPTCHA = 2;
const MAX_FAILURES_BEFORE_LOCK = 5;
const LOCK_SECONDS = 60;
const RATE_LIMIT_WINDOW = 1000;
const RATE_LIMIT_MAX = 5;

function clientIp(request: Request): string {
  return request.headers.get('X-Mock-Ip') ?? '127.0.0.1';
}

function attemptKey(username: string, request: Request): string {
  return `${clientIp(request)}|${username.toLowerCase()}`;
}

function getAttempt(key: string): { failures: number; blockedUntil: number; recentRequests: number[] } {
  const db = getDb();
  let s = db.loginAttempts.get(key);
  if (!s) {
    s = { failures: 0, firstFailureAt: 0, blockedUntil: 0, recentRequests: [] };
    db.loginAttempts.set(key, s);
  }
  return s;
}

function generateCaptcha(): { id: string; question: string; answer: string; svg: string; expiresAt: number } {
  const db = getDb();
  // Dọn captcha cũ
  for (const [k, v] of db.captchas) if (Date.now() > v.expiresAt) db.captchas.delete(k);
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 2 + Math.floor(Math.random() * 8);
  const op = Math.random() < 0.5 ? '+' : '×';
  const answer = op === '+' ? a + b : a * b;
  const question = `${a} ${op} ${b} = ?`;
  const id = nextId('cap');
  const expiresAt = Date.now() + 3 * 60 * 1000;
  db.captchas.set(id, { id, answer: String(answer), question, expiresAt, used: false });
  const svg = renderCaptchaSvg(question, id);
  return { id, question, answer: String(answer), svg, expiresAt };
}

function renderCaptchaSvg(question: string, seedId: string): string {
  // "Nhiễu" tất định theo id để ảnh ổn định trong cùng một lần hiển thị.
  let h = 0;
  for (const ch of seedId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = (i: number): number => ((h >> (i % 24)) & 0xff) / 255;
  const noise = Array.from({ length: 7 })
    .map((_, i) => {
      const x1 = Math.floor(rnd(i * 3) * 180);
      const y1 = Math.floor(rnd(i * 3 + 1) * 56);
      const x2 = Math.floor(rnd(i * 3 + 2) * 180);
      const y2 = Math.floor(rnd(i + 4) * 56);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="hsl(${Math.floor(rnd(i) * 360)},70%,55%)" stroke-width="1" opacity="0.55"/>`;
    })
    .join('');
  const dots = Array.from({ length: 14 })
    .map((_, i) => `<circle cx="${Math.floor(rnd(i * 2 + 1) * 180)}" cy="${Math.floor(rnd(i * 2) * 56)}" r="1.4" fill="hsl(${Math.floor(rnd(i + 2) * 360)},65%,50%)" opacity="0.6"/>`)
    .join('');
  const chars = [...question]
    .map((ch, i) => {
      const x = 14 + i * 15 + (ch === ' ' ? 0 : 0);
      const y = 30 + Math.floor(rnd(i) * 10) - 5;
      const rot = Math.floor(rnd(i + 1) * 24) - 12;
      return `<text x="${x}" y="${y}" font-family="ui-monospace,monospace" font-size="26" font-weight="700" fill="hsl(${Math.floor(rnd(i + 3) * 360)},60%,32%)" transform="rotate(${rot} ${x} ${y})">${ch === ' ' ? '' : ch}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="56" viewBox="0 0 180 56" role="img" aria-label="Mã xác nhận"><rect width="180" height="56" rx="6" fill="#f1f4f8"/><g>${noise}${dots}${chars}</g></svg>`;
}

export const authHandlers = [
  /** BE-02: cấp captcha mới. */
  http.post('*/api/v1/auth/captcha', async () => {
    await delay(120);
    const cap = generateCaptcha();
    return jsonResponse({ id: cap.id, svg: cap.svg, expiresInSec: 180 });
  }),

  /** BE-01/02/03: đăng nhập. */
  http.post('*/api/v1/auth/login', async ({ request }) => {
    await delay(420);
    const body = (await request.json()) as {
      username?: string;
      password?: string;
      captchaId?: string;
      captchaAnswer?: string;
    };
    const username = (body.username ?? '').trim();
    const password = body.password ?? '';
    const key = attemptKey(username, request);
    const state = getAttempt(key);
    const now = Date.now();

    // BE-03: sliding window 5 yêu cầu/giây → 429
    state.recentRequests = state.recentRequests.filter((t) => now - t < RATE_LIMIT_WINDOW);
    state.recentRequests.push(now);
    if (state.recentRequests.length > RATE_LIMIT_MAX) {
      const retryAfter = Math.ceil((RATE_LIMIT_WINDOW - (now - (state.recentRequests[0] ?? now))) / 1000) || 1;
      return errorResponse(429, 'RATE_LIMITED', `Thử quá nhanh. Vui lòng thử lại sau ${retryAfter} giây.`, { retryAfterSec: retryAfter }, { 'Retry-After': String(retryAfter) });
    }

    // Đang bị khóa tạm do sai quá nhiều → 429 kèm đếm ngược
    if (state.blockedUntil > now) {
      const retryAfter = Math.ceil((state.blockedUntil - now) / 1000);
      return errorResponse(429, 'TOO_MANY_ATTEMPTS', `Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ${retryAfter} giây.`, { retryAfterSec: retryAfter }, { 'Retry-After': String(retryAfter) });
    }
    if (state.blockedUntil && state.blockedUntil <= now) {
      state.blockedUntil = 0;
      state.failures = 0;
    }

    const db = getDb();
    const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());

    // BE-02: kiểm tra captcha một cách nghiêm túc kể cả khi gọi API trực tiếp
    const needCaptcha = state.failures >= MAX_FAILURES_BEFORE_CAPTCHA;
    if (needCaptcha) {
      const cap = body.captchaId ? db.captchas.get(body.captchaId) : undefined;
      const wrong = !cap || cap.used || Date.now() > cap.expiresAt || String(cap.answer) !== String(body.captchaAnswer ?? '').trim();
      if (cap && !cap.used) cap.used = true; // mã chỉ dùng một lần
      if (wrong) {
        return errorResponse(400, 'CAPTCHA_INVALID', 'Mã xác nhận không đúng hoặc đã hết hạn.', {
          requireCaptcha: true,
          captchaId: (() => { const c = generateCaptcha(); return c.id; })(),
        });
      }
    }

    // BE-01: kiểm tra mật khẩu và trạng thái khóa
    const passwordOk = user && user.password === password;
    if (!user || !passwordOk) {
      state.failures += 1;
      if (state.failures >= MAX_FAILURES_BEFORE_LOCK) {
        state.blockedUntil = now + LOCK_SECONDS * 1000;
        addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: user?.id ?? 'anon', actorName: username, unitId: user?.unitId ?? 'u-root', action: 'AUTH_LOGIN', targetType: 'USER', targetId: user?.id ?? 'unknown', targetName: username, result: 'FAILURE', detail: 'Sai mật khẩu quá số lần cho phép' }, [password]);
        return errorResponse(429, 'TOO_MANY_ATTEMPTS', `Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ${LOCK_SECONDS} giây.`, { retryAfterSec: LOCK_SECONDS }, { 'Retry-After': String(LOCK_SECONDS) });
      }
      const requireCaptchaNow = state.failures >= MAX_FAILURES_BEFORE_CAPTCHA;
      addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: user?.id ?? 'anon', actorName: username, unitId: user?.unitId ?? 'u-root', action: 'AUTH_LOGIN', targetType: 'USER', targetId: user?.id ?? 'unknown', targetName: username, result: 'FAILURE', detail: 'Sai thông tin đăng nhập' }, [password]);
      return errorResponse(401, 'INVALID_CREDENTIALS', 'Tài khoản hoặc mật khẩu không đúng.', { requireCaptcha: requireCaptchaNow });
    }

    if (!user.isActive) {
      addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: user.id, actorName: user.username, unitId: user.unitId, action: 'AUTH_LOGIN', targetType: 'USER', targetId: user.id, targetName: user.username, result: 'DENIED', detail: 'Tài khoản đang bị khóa' }, [password]);
      return errorResponse(403, 'ACCOUNT_LOCKED', 'Tài khoản đang bị khóa. Liên hệ quản trị hệ thống để mở lại.');
    }

    // Thành công → cấp token
    state.failures = 0;
    state.blockedUntil = 0;
    const accessToken = randomToken('at');
    const refreshToken = randomToken('rt');
    db.sessions.set(accessToken, { accessToken, refreshToken, userId: user.id, accessExpiresAt: now + ACCESS_TTL, refreshExpiresAt: now + REFRESH_TTL, revoked: false });
    addAudit({ at: new Date().toISOString(), actorType: 'USER', actorId: user.id, actorName: user.username, unitId: user.unitId, action: 'AUTH_LOGIN', targetType: 'USER', targetId: user.id, targetName: user.username, result: 'SUCCESS' }, [password]);

    return jsonResponse({
      accessToken,
      refreshToken,
      expiresInSec: Math.floor(ACCESS_TTL / 1000),
      user: toAuthUser(user),
    });
  }),

  /** BE-01: làm mới phiên. */
  http.post('*/api/v1/auth/refresh', async ({ request }) => {
    await delay(180);
    const body = (await request.json().catch(() => ({}))) as { refreshToken?: string };
    const db = getDb();
    let found: { accessToken: string; refreshToken: string; userId: string; accessExpiresAt: number; refreshExpiresAt: number; revoked: boolean } | null = null;
    for (const s of db.sessions.values()) {
      if (s.refreshToken === body.refreshToken) {
        found = s;
        break;
      }
    }
    if (!found || found.revoked || Date.now() > found.refreshExpiresAt) {
      return errorResponse(401, 'REFRESH_INVALID', 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.');
    }
    const user = db.users.find((u) => u.id === found.userId);
    if (!user || !user.isActive) return errorResponse(401, 'REFRESH_INVALID', 'Tài khoản đã bị khóa.');
    // Xoay token
    const oldAccess = found.accessToken;
    const newAccess = randomToken('at');
    const newRefresh = randomToken('rt');
    db.sessions.delete(oldAccess);
    db.sessions.set(newAccess, { accessToken: newAccess, refreshToken: newRefresh, userId: user.id, accessExpiresAt: Date.now() + ACCESS_TTL, refreshExpiresAt: Date.now() + REFRESH_TTL, revoked: false });
    return jsonResponse({ accessToken: newAccess, refreshToken: newRefresh, expiresInSec: Math.floor(ACCESS_TTL / 1000) });
  }),

  /** Hồ sơ người dùng hiện tại. */
  http.get('*/api/v1/auth/me', async ({ request }) => {
    await delay(120);
    const ctx = authenticate(request);
    if (!ctx) return errorResponse(401, 'UNAUTHORIZED', 'Phiên đăng nhập hết hạn.');
    return jsonResponse({ user: toAuthUser(ctx.user) });
  }),

  /** Đăng xuất — thu hồi token. */
  http.post('*/api/v1/auth/logout', async ({ request }) => {
    await delay(120);
    const auth = request.headers.get('Authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const db = getDb();
    const s = db.sessions.get(token);
    if (s) s.revoked = true;
    return jsonResponse({ ok: true });
  }),
];
