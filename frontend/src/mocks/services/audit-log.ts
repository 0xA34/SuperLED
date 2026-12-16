import { auditEntrySchema, type AuditEntryDto } from '@/features/audit-log/types';
import type { MockDbShape } from '../db/types';

/** BE-10 — chỉ nhận các trường công khai; lọc bí mật đã biết và mẫu credential thường gặp. */
export function sanitizeAuditText(value: string, secrets: readonly string[]): string {
  let result = value;
  for (const secret of secrets.filter((s) => s.length >= 4).sort((a, b) => b.length - a.length)) {
    result = result.split(secret).join('[REDACTED]');
  }
  return result
    .replace(/\bBearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/\b(password|passwd|mật khẩu|access[_-]?token|refresh[_-]?token|token)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED]');
}

/** Tất cả handler dùng một cửa ghi; không nhận hoặc lưu trường ngoài schema. */
export const auditLog = {
  record(db: MockDbShape, id: string, input: Omit<AuditEntryDto, 'id'>, transientSecrets: readonly string[] = []): void {
    const secrets = [...transientSecrets, ...db.users.map((u) => u.password), ...[...db.sessions.values()].flatMap((s) => [s.accessToken, s.refreshToken])];
    const parsed = auditEntrySchema.parse({ ...input, id });
    const textFields = new Set(['actorName', 'targetName', 'detail']);
    const clean = Object.fromEntries(Object.entries(parsed).map(([key, value]) => {
      if (typeof value !== 'string' || !textFields.has(key)) return [key, value];
      if (transientSecrets.some((s) => s.length > 0 && s.length < 4 && value.includes(s))) return [key, '[REDACTED]'];
      return [key, sanitizeAuditText(value, secrets)];
    }));
    db.auditLog.unshift(auditEntrySchema.parse(clean));
    if (db.auditLog.length > 500) db.auditLog.length = 500;
  },
};
