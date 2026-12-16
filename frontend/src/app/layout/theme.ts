import type { ThemeMode } from '@/shared/auth/session-store';

/** Áp theme vào <html data-theme> (system → theo prefers-color-scheme). */
export function applyTheme(mode: ThemeMode): void {
  const resolved = mode === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}
