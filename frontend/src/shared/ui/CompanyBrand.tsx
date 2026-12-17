import { Link } from 'react-router-dom';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { CompanyLogo } from './CompanyLogo';

export function CompanyBrand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" aria-label={t('common.state.goHome')}
      className={cx('inline-flex shrink-0 items-center justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent', compact ? 'h-9 w-9' : 'w-[156px]')}>
      <CompanyLogo compact={compact} />
    </Link>
  );
}
