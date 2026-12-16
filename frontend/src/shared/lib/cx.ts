export type ClassValue = string | false | null | undefined | 0;

/** Ghép class có điều kiện, không cần thư viện ngoài. */
export function cx(...parts: ClassValue[]): string {
  return parts.filter(Boolean).join(' ');
}
