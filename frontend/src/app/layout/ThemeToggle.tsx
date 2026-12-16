import { useEffect } from 'react';
import { useSessionStore } from '@/shared/auth/session-store';
import { applyTheme } from './theme';
import { DropdownMenu, DropdownTrigger, DropdownContent, DropdownItem, DropdownLabel } from '@/shared/ui/dropdown';
import { IconButton } from '@/shared/ui/Button';
import { IconMoon, IconSun, IconLaptop } from '@/shared/ui/icons/actions';
import { t } from '@/shared/i18n';

export function ThemeSync() {
  const theme = useSessionStore((s) => s.theme);
  useEffect(() => {
    applyTheme(theme);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (): void => {
      if (useSessionStore.getState().theme === 'system') applyTheme('system');
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme]);
  return null;
}

export function ThemeToggle() {
  const theme = useSessionStore((s) => s.theme);
  const setTheme = useSessionStore((s) => s.setTheme);
  const current = theme === 'dark' ? <IconMoon /> : theme === 'light' ? <IconSun /> : <IconLaptop />;
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <IconButton label={t('nav.theme')} variant="ghost" size="sm">
          {current}
        </IconButton>
      </DropdownTrigger>
      <DropdownContent align="end">
        <DropdownLabel>{t('nav.theme')}</DropdownLabel>
        <DropdownItem icon={<IconMoon />} onSelect={() => setTheme('dark')}>
          {t('nav.themeDark')}
        </DropdownItem>
        <DropdownItem icon={<IconSun />} onSelect={() => setTheme('light')}>
          {t('nav.themeLight')}
        </DropdownItem>
        <DropdownItem icon={<IconLaptop />} onSelect={() => setTheme('system')}>
          {t('nav.themeSystem')}
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}

