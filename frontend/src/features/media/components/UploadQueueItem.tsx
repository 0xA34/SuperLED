import { t } from '@/shared/i18n';
import { formatBytes } from '@/shared/lib/format';
import { ProgressBar } from '@/shared/ui/ProgressBar';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { Button } from '@/shared/ui/Button';
import { IconRefreshCw } from '@/shared/ui/icons/actions';
import { IconCircleCheck, IconCircleX, IconClock, IconLoader, IconX } from '@/shared/ui/icons/status';
import type { UploadRow } from '../use-upload-queue';

/** Một dòng trong hàng đợi tải lên: tiến trình riêng: Chờ xử lý → Đang xử lý → Sẵn sàng / Lỗi. */
export function UploadQueueItem({
  row,
  onRetry,
  onRemove,
}: {
  row: UploadRow;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const { stage, percent, file, reason, errorMessage, waitingToUpload } = row;
  const busy = !waitingToUpload && (stage === 'UPLOADING' || stage === 'PROCESSING' || stage === 'PENDING');
  const failed = stage === 'FAILED';

  return (
    <li className="rounded-md border border-line bg-surface-2 p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-ink">{file.name}</p>
          <p className="text-2xs text-ink-3 tnum">{formatBytes(file.size)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {waitingToUpload ? <StatusBadge tone="idle" size="sm">Chờ tải lên</StatusBadge> : stage === 'PENDING' ? (
            <StatusBadge tone="idle" size="sm" icon={<IconClock width={11} height={11} />}>
              {t('media.upload.stage.PENDING')}
            </StatusBadge>
          ) : stage === 'PROCESSING' || stage === 'UPLOADING' ? (
            <StatusBadge tone="info" size="sm" icon={<IconLoader width={11} height={11} />}>
              {stage === 'UPLOADING'
                ? t('media.upload.stage.UPLOADING', { percent })
                : t('media.upload.stage.PROCESSING', { percent })}
            </StatusBadge>
          ) : stage === 'READY' ? (
            <StatusBadge tone="ok" size="sm" icon={<IconCircleCheck width={11} height={11} />}>
              {t('media.upload.stage.READY')}
            </StatusBadge>
          ) : (
            <StatusBadge tone="danger" size="sm" icon={<IconCircleX width={11} height={11} />}>
              {t('media.upload.stage.FAILED')}
            </StatusBadge>
          )}
        </div>
      </div>

      {!waitingToUpload && (stage === 'UPLOADING' || stage === 'PROCESSING') && (
        <ProgressBar value={percent} size="sm" tone={stage === 'UPLOADING' ? 'accent' : 'info'} label={file.name} className="mt-2" />
      )}

      {failed ? (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-2xs text-danger-fg">
            {errorMessage ?? (reason ? t(`media.upload.reason.${reason}` as 'media.upload.reason.NETWORK') : '')}
          </p>
          <div className="flex gap-1">
            <Button size="xs" variant="ghost" iconLeft={<IconRefreshCw width={11} height={11} />} onClick={onRetry}>
              {t('common.actions.retry')}
            </Button>
            <Button size="xs" variant="ghost" iconLeft={<IconX width={11} height={11} />} onClick={onRemove}>
              {t('common.actions.remove')}
            </Button>
          </div>
        </div>
      ) : waitingToUpload ? <div className="mt-1 flex justify-end"><Button size="xs" variant="ghost" onClick={onRemove}>{t('common.actions.remove')}</Button></div> : busy ? (
        <div className="mt-1 flex justify-end">
          {stage !== 'PENDING' ? null : (
            <Button size="xs" variant="ghost" onClick={onRemove}>
              {t('common.actions.remove')}
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}
