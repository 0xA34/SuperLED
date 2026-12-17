import { DEMO_PASSWORD } from '@/mocks/db/seed';
import { t } from '@/shared/i18n';
import { IconUser } from '@/shared/ui/icons/actions';

interface DemoAccount {
  username: string;
  label: string;
  desc: string;
  locked?: boolean;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { username: 'superadmin', label: 'Super Admin', desc: 'Toàn hệ thống · cây đơn vị · tài khoản · cấu hình' },
  { username: 'hcm.admin', label: 'Unit Admin', desc: 'Văn phòng Toàn Trung · quản lý showroom và dự án Bình Vinh' },
  { username: 'op.hcm', label: 'Operator', desc: 'Văn phòng Toàn Trung · 2 Box được giao · không thấy quản trị tài khoản' },
  { username: 'op.q1', label: 'Operator (toàn phạm vi)', desc: 'Showroom Toàn Trung · được gán lịch cho cả đơn vị' },
  { username: 'locked.user', label: 'Tài khoản bị khóa', desc: 'Demo trạng thái khóa tài khoản (BE-01)', locked: true },
];

/** Danh sách tài khoản demo bấm để điền nhanh tên đăng nhập (chỉ là dữ liệu mô phỏng). */
export function DemoAccounts({
  onPick,
  currentUsername,
}: {
  onPick: (username: string) => void;
  currentUsername?: string;
}) {
  return (
    <div>
      <div className="flex flex-col gap-1">
        {DEMO_ACCOUNTS.map((acc) => (
          <button
            key={acc.username}
            type="button"
            onClick={() => onPick(acc.username)}
            className={
              'flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors ' +
              (currentUsername === acc.username
                ? 'border-accent-line bg-accent-soft'
                : 'border-line bg-surface-2 hover:border-line-strong')
            }
          >
            <IconUser width={14} height={14} className={acc.locked ? 'shrink-0 text-danger-fg' : 'shrink-0 text-ink-3'} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                {acc.label}
                {acc.locked ? <span className="rounded-xs bg-danger-bg px-1 text-2xs text-danger-fg">{t('auth.lockedDemo')}</span> : null}
              </span>
              <span className="block truncate text-2xs text-ink-3">{acc.desc}</span>
            </span>
            <span className="shrink-0 font-mono text-2xs text-ink-3">{acc.username}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-2xs text-ink-3">{t('auth.demoNote', { pw: DEMO_PASSWORD })}</p>
    </div>
  );
}
