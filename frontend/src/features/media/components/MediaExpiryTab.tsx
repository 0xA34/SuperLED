import { useEffect, useState } from 'react';
import { t } from '@/shared/i18n';
import { DateTimeField } from '@/shared/ui/DateTimeField';
import { Button } from '@/shared/ui/Button';
import { Banner } from '@/shared/ui/States';
import { InfoNote } from '@/shared/ui/WorkflowBadges';
import { validateExpiryInput } from '@/shared/lib/expiry';
import { useUpdateExpiryMutation } from '../hooks';
import type { MediaDto } from '../types';
import { IconInfo, IconHourglass } from '@/shared/ui/icons/status';
import { ExpiryBadge } from './MediaCard';

/**
 * Tab "Hiệu lực" (VH-04): chỉ hiện khi đơn vị sở hữu bật cờ `contentExpiry`.
 * Nhập thời điểm theo MÚI GIỜ ĐƠN VỊ SỞ HỮU (hiển thị rõ); để trống = dùng lâu dài;
 * validation: hết hiệu lực phải SAU bắt đầu.
 */
export function MediaExpiryTab({
  media,
  timezone,
  featureEnabled,
  canEdit,
}: {
  media: MediaDto;
  timezone: string;
  featureEnabled: boolean;
  canEdit: boolean;
}) {
  const [startAt, setStartAt] = useState(media.expiry?.startAt ?? '');
  const [endAt, setEndAt] = useState(media.expiry?.endAt ?? '');
  const mut = useUpdateExpiryMutation();

  useEffect(() => {
    setStartAt(media.expiry?.startAt ?? '');
    setEndAt(media.expiry?.endAt ?? '');
  }, [media.id, media.expiry?.startAt, media.expiry?.endAt]);

  if (!featureEnabled) {
    return (
      <InfoNote tone="idle" icon={<IconInfo width={13} height={13} />}>
        {t('media.detail.expiry.featureOff')}
      </InfoNote>
    );
  }

  const validation = validateExpiryInput(startAt || null, endAt || null);
  const dirty = (startAt || '') !== (media.expiry?.startAt ?? '') || (endAt || '') !== (media.expiry?.endAt ?? '');
  const errorMsg = validation.ok ? null : t(validation.errorKey);

  const save = (): void => {
    if (!validation.ok) return;
    mut.mutate({ mediaId: media.id, startAt: validation.startAt, endAt: validation.endAt });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <ExpiryBadge expiry={media.expiry} size="md" />
        {!media.expiry ? <span className="text-xs text-ink-3">{t('media.detail.expiry.noExpirySet')}</span> : null}
      </div>

      <Banner tone="info" icon={<IconHourglass width={15} height={15} />}>
        {t('media.detail.expiry.timezoneNote', { tz: timezone })}
      </Banner>

      <DateTimeField
        id="expiry-start"
        label={t('media.detail.expiry.startLabel')}
        value={startAt}
        onChange={setStartAt}
        timezone={timezone}
        clearable
        disabled={!canEdit || mut.isPending}
      />
      <DateTimeField
        id="expiry-end"
        label={t('media.detail.expiry.endLabel')}
        value={endAt}
        onChange={setEndAt}
        timezone={timezone}
        placeholder={t('media.detail.expiry.endPlaceholder')}
        hint={t('media.detail.expiry.endPlaceholder')}
        error={dirty ? errorMsg : null}
        clearable
        disabled={!canEdit || mut.isPending}
      />

      <InfoNote tone="warn" icon={<IconInfo width={13} height={13} />}>
        {t('media.detail.expiry.note')}
      </InfoNote>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" loading={mut.isPending} disabled={!canEdit || !dirty || !validation.ok} onClick={save}>
          {t('media.detail.expiry.save')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={!canEdit || mut.isPending || (!startAt && !endAt)}
          onClick={() => {
            setStartAt('');
            setEndAt('');
          }}
        >
          {t('media.detail.expiry.clear')}
        </Button>
        {dirty ? <span className="text-2xs text-ink-3">{t('media.detail.expiry.unchanged')}</span> : null}
      </div>
    </div>
  );
}
