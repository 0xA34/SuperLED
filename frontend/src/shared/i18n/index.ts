import { vi } from './vi';

type LeafPaths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : LeafPaths<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

/** Đường dẫn khóa hợp lệ, ví dụ 'nav.dashboard', 'auth.errors.invalid'. */
export type I18nKey = LeafPaths<typeof vi>;

function resolve(key: string): string | undefined {
  let cur: unknown = vi;
  for (const part of key.split('.')) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

/**
 * Dịch khóa i18n với biến nội suy `{{ten}}`.
 * Khóa không tồn tại trả về chính khóa (giúp phát hiện sớm khi phát triển, không crash UI).
 */
export function t(key: I18nKey | (string & {}), vars?: Record<string, string | number>): string {
  const raw = resolve(key);
  if (raw === undefined) return key;
  if (!vars) return raw;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const v = vars[name];
    return v === undefined ? `{{${name}}}` : String(v);
  });
}

export { vi };

/** Định dạng số đếm đơn giản cho tiếng Việt (không có biến đổi số nhiều). */
export function plural(count: number, key: I18nKey, vars?: Record<string, string | number>): string {
  return t(key, { count, ...vars });
}
