import { describe, expect, it } from 'vitest';
import { getDb, resetDb } from '../db';
import { auditLog } from './audit-log';
describe('BE-10 · nhật ký không chứa thông tin xác thực', () => {
  it('làm sạch thông tin nhạy cảm ở mọi trường trước khi ghi', () => {
    resetDb(); const db = getDb(); const password = db.users[0]!.password;
    auditLog.record(db, 'aud-test', { at: '2026-01-01', actorType: 'USER', actorId: '1', actorName: password, unitId: 'u-root', action: 'TEST', targetType: 'USER', targetId: '1', targetName: 'x', result: 'FAILURE', detail: `password=not-known Bearer abcd.def ${password}` });
    const text = JSON.stringify(db.auditLog[0]);
    expect(text).not.toContain(password); expect(text).not.toContain('not-known'); expect(text).not.toContain('abcd.def');
  });
});
