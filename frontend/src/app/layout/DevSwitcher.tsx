import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useSessionStore } from '@/shared/auth/session-store';
import { login } from '@/features/auth/api';
import { writeStoredSession } from '@/shared/lib/api';
import { DEMO_PASSWORD } from '@/mocks/db/seed';
import { t } from '@/shared/i18n';
import { DropdownMenu, DropdownTrigger, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator } from '@/shared/ui/dropdown';
import { toast } from '@/shared/ui/toast-store';
import { IconChevronDown } from '@/shared/ui/icons/actions';
import { IconTerminal } from '@/shared/ui/icons/extra';
import { cn } from '@/shared/lib/cn';

const DEMO_ACCOUNTS = [
  { username: 'superadmin', label: 'Super Admin', desc: 'Quản trị Toàn Trung (demo) · toàn hệ thống' },
  { username: 'hcm.admin', label: 'Unit Admin', desc: 'Quản lý Toàn Trung (demo) · Văn phòng Toàn Trung' },
  { username: 'op.hcm', label: 'Operator', desc: 'Kỹ thuật Toàn Trung (demo) · Văn phòng Toàn Trung (2 Box được giao)' },
  { username: 'hanoi.admin', label: 'Unit Admin (HN)', desc: 'Quản lý dự án Hà Nội (demo) · Dự án Hà Nội' },
  { username: 'op.q1', label: 'Operator (showroom)', desc: 'Vận hành showroom (demo) · Showroom Toàn Trung · toàn phạm vi' },
] as const;

/**
 * Công tắc đổi nhanh vai trò/tài khoản mock — CHỈ hiện khi import.meta.env.DEV (yêu cầu đề bài).
 * Đăng nhập lại bằng mật khẩu demo của tài khoản chọn sẵn (không lưu mật khẩu vào mã nguồn thật).
 */
export function DevSwitcher() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useSessionStore((s) => s.user);
  const setUser = useSessionStore((s) => s.setUser);
  const setScopeUnitId = useSessionStore((s) => s.setScopeUnitId);

  const switchTo = async (username: string): Promise<void> => {
    try {
      const res = await login({ username, password: DEMO_PASSWORD });
      writeStoredSession({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      qc.clear();
      setScopeUnitId(null);
      setUser(res.user);
      navigate('/');
      toast.ok('Đã đổi tài khoản demo', `${res.user.fullName} · ${res.user.role}`);
    } catch (err) {
      toast.error('Không đổi được tài khoản demo', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <button
          type="button"
          className={cn(
            'hidden h-8 items-center gap-1.5 rounded-md border border-dashed border-accent-line bg-accent-soft px-2 text-2xs font-semibold uppercase tracking-wider text-accent-text sm:flex',
          )}
          title={t('dev.note')}
        >
          <IconTerminal width={13} height={13} />
          {t('dev.badge')}
          <IconChevronDown width={12} height={12} />
        </button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-80">
        <DropdownLabel>{t('dev.switchAccount')}</DropdownLabel>
        {DEMO_ACCOUNTS.map((acc) => {
          const active = user?.username === acc.username;
          return (
            <DropdownItem key={acc.username} onSelect={() => void switchTo(acc.username)}>
              <span className="flex flex-col">
                <span className="text-sm font-medium">
                  {acc.label} {active ? '· đang dùng' : ''}
                </span>
                <span className="text-2xs text-ink-3">{acc.desc}</span>
              </span>
            </DropdownItem>
          );
        })}
        <DropdownSeparator />
        <p className="px-2.5 pb-1.5 text-2xs leading-snug text-ink-3">{t('dev.note')}</p>
      </DropdownContent>
    </DropdownMenu>
  );
}
