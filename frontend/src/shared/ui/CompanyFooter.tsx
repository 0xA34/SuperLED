import { company } from '@/shared/config/company';
import { t } from '@/shared/i18n';

export function CompanyFooter() {
  return (
    <footer className="border-t border-line bg-surface px-4 py-4 text-xs leading-relaxed text-ink-3 sm:px-6">
      <div className="mx-auto flex max-w-[var(--content-max)] flex-col gap-2">
        <p className="font-semibold text-ink-2">{company.legalName}</p>
        <address className="not-italic">{company.address}</address>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <a className="hover:text-ink hover:underline" href={company.website} target="_blank" rel="noopener noreferrer">{company.websiteLabel}</a>
          <a className="hover:text-ink hover:underline" href={`mailto:${company.email}`}>{company.email}</a>
          <a className="hover:text-ink hover:underline" href={company.technicalSupportHref}>{t('app.technicalSupport')}: {company.technicalSupport}</a>
          <a className="hover:text-ink hover:underline" href={company.customerServiceHref}>{t('app.customerService')}: {company.customerService}</a>
          <span>{t('app.registrationNumber')}: {company.registrationNumber}</span>
        </div>
        <p>{t('app.sales')}: {company.sales.map((phone, index) => (
          <span key={phone}>{index > 0 ? ' · ' : ''}<a className="hover:text-ink hover:underline" href={`tel:${phone.replaceAll('.', '')}`}>{phone}</a></span>
        ))}</p>
      </div>
    </footer>
  );
}
