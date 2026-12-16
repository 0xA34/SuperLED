import { useMemo, useState } from 'react';
import { Dialog } from '@/shared/ui/Dialog';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select } from '@/shared/ui/Field';
import { FileDropzone } from '@/shared/ui/FileDropzone';
import { Banner } from '@/shared/ui/States';
import { InfoNote } from '@/shared/ui/WorkflowBadges';
import { t } from '@/shared/i18n';
import { ACCEPTED_EXTENSIONS, parseTags } from '@/shared/lib/upload';
import { FFMPEG_WORKERS } from '@/shared/config/realtime';
import { useScope } from '@/shared/hooks/useUnits';
import { useSessionStore } from '@/shared/auth/session-store';
import { buildUnitOptions } from '@/shared/lib/pairing-units';
import { useUploadQueue } from '../use-upload-queue';
import { UploadQueueItem } from './UploadQueueItem';
import { IconInfo, IconCircleAlert, IconCircleCheck } from '@/shared/ui/icons/status';

const ACCEPT_ATTR = ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(',');

/**
 * Dialog tải lên kho media (FE-03 · BE-07/08):
 * - Kéo thả / chọn nhiều tệp; tệp sai định dạng báo lỗi NÊU TÊN.
 * - Chọn đơn vị sở hữu (mặc định theo phạm vi; Super Admin xem "Toàn hệ thống" bắt buộc chọn).
 * - Mỗi tệp một dòng tiến trình: Đang tải lên → Chờ xử lý → Đang xử lý → Sẵn sàng / Lỗi (lý do rõ ràng).
 */
export function UploadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const q = useUploadQueue();
  const [unitId, setUnitId] = useState('');
  const [folder, setFolder] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [touched, setTouched] = useState(false);

  const unitOptions = useMemo(() => buildUnitOptions(user, scope.units), [user, scope.units]);
  const effectiveUnit = unitId || (scope.currentUnitId && unitOptions.some((u) => u.id === scope.currentUnitId) ? scope.currentUnitId : '');
  const mustChooseUnit = !effectiveUnit;

  const reset = (): void => {
    q.clearAll();
    setUnitId('');
    setFolder('');
    setTagsText('');
    setTouched(false);
  };

  const close = (next: boolean): void => {
    if (!next && q.busy) return; // chặn đóng khi còn tệp đang xử lý
    if (!next) reset();
    onOpenChange(next);
  };

  const start = (): void => {
    setTouched(true);
    if (mustChooseUnit) return;
    q.startAll(effectiveUnit, folder, parseTags(tagsText));
  };

  const allDone = q.counts.total > 0 && !q.busy && q.rows.every((r) => r.stage === 'READY' || r.stage === 'FAILED');

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      title={t('media.upload.title')}
      description={t('media.upload.ownerUnitHint')}
      size="lg"
      footer={
        <>
          {q.busy ? <span className="mr-auto text-2xs text-ink-3">{t('media.upload.closeBlocked')}</span> : null}
          <Button variant="ghost" onClick={() => close(false)} disabled={q.busy}>
            {t('common.actions.close')}
          </Button>
          <Button variant="primary" onClick={start} disabled={q.busy || q.rows.every((r) => r.stage === 'READY' || r.stage === 'FAILED')}>
            {t('media.upload.start', { count: q.rows.filter((r) => r.stage === 'UPLOADING').length })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <FileDropzone onFiles={q.addFiles} accept={ACCEPT_ATTR} disabled={q.busy} />

        {q.invalid.length > 0 ? (
          <Banner tone="danger" icon={<IconCircleAlert width={15} height={15} />} title={t('media.upload.invalidList', { count: q.invalid.length })}>
            <ul className="list-disc pl-4 text-xs">
              {q.invalid.map((iv) => (
                <li key={iv.name}>{t(iv.reasonKey, { name: iv.name })}</li>
              ))}
            </ul>
          </Banner>
        ) : null}

        <Field
          label={t('media.upload.ownerUnit')}
          htmlFor="upload-unit"
          required
          error={touched && mustChooseUnit ? t('media.upload.ownerUnitRequired') : null}
          hint={t('media.upload.ownerUnitHint')}
        >
          <Select id="upload-unit" value={effectiveUnit} onChange={(e) => setUnitId(e.target.value)} disabled={q.busy} aria-label={t('media.upload.ownerUnit')}>
            <option value="">{t('media.upload.ownerUnitPlaceholder')}</option>
            {unitOptions.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('media.upload.folderLabel')} htmlFor="upload-folder">
            <Input id="upload-folder" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder={t('media.upload.folderPlaceholder')} disabled={q.busy} />
          </Field>
          <Field label={t('media.upload.tagsLabel')} htmlFor="upload-tags">
            <Input id="upload-tags" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder={t('media.upload.tagsPlaceholder')} disabled={q.busy} />
          </Field>
        </div>

        {q.rows.length > 0 ? (
          <section aria-label={t('media.upload.queueTitle')}>
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-3">{t('media.upload.queueTitle')}</h3>
              <span className="text-2xs text-ink-3 tnum">
                {t('media.upload.queueNote', { workers: FFMPEG_WORKERS })}
              </span>
            </div>
            <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-0.5">
              {q.rows.map((row) => (
                <UploadQueueItem key={row.id} row={row} onRetry={() => q.retry(row.id, effectiveUnit, folder, parseTags(tagsText))} onRemove={() => q.remove(row.id)} />
              ))}
            </ul>
          </section>
        ) : null}

        {allDone ? (
          <Banner tone={q.counts.failed > 0 ? 'warn' : 'ok'} icon={q.counts.failed > 0 ? <IconInfo width={15} height={15} /> : <IconCircleCheck width={15} height={15} />} title={t('media.upload.doneTitle')}>
            {t('media.upload.doneMessage', { ready: q.counts.ready, failed: q.counts.failed })}
          </Banner>
        ) : null}

        <InfoNote tone="info" icon={<IconInfo width={13} height={13} />}>
          {t('media.simulate.corruptHint')}
        </InfoNote>
      </div>
    </Dialog>
  );
}
