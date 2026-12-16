import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { t } from '@/shared/i18n';
import { IconCheck, IconCircleAlert, IconCircleCheck, IconCirclePause, IconHourglass, IconX, IconClock, IconTriangleAlert, IconInfo } from './icons/status';
import { IconPlay, IconStop, IconTrash, IconLock, IconPause } from './icons/actions';
import { IconSend } from './icons/nav';
import { StatusBadge, type Tone } from './StatusBadge';

const TONE_CLASS: Record<Tone, string> = {
  ok: 'bg-ok-bg text-ok-fg border-ok-line',
  warn: 'bg-warn-bg text-warn-fg border-warn-line',
  danger: 'bg-danger-bg text-danger-fg border-danger-line',
  info: 'bg-info-bg text-info-fg border-info-line',
  idle: 'bg-idle-bg text-idle-fg border-idle-line',
  accent: 'bg-accent-soft text-accent-text border-accent-line',
};
const IconReceived = IconCircleCheck;

/** Trạng thái giao phiên bản cho từng Box (VH-06): đã giao / đã nhận / đang hoạt động. */
export function DeliveryStageBadge({
  stage,
  size = 'sm',
}: {
  stage: 'DELIVERED' | 'RECEIVED' | 'ACTIVE' | 'WAITING';
  size?: 'sm' | 'md';
}) {
  switch (stage) {
    case 'WAITING':
      return (
        <StatusBadge tone="idle" size={size} icon={<IconHourglass width={13} height={13} />}>
          {t('status.waitingDevice')}
        </StatusBadge>
      );
    case 'DELIVERED':
      return (
        <StatusBadge tone="info" size={size} icon={<IconSend width={13} height={13} />}>
          {t('status.delivered')}
        </StatusBadge>
      );
    case 'RECEIVED':
      return (
        <StatusBadge tone="accent" size={size} icon={<IconReceived width={13} height={13} />}>
          {t('status.received')}
        </StatusBadge>
      );
    case 'ACTIVE':
      return (
        <StatusBadge tone="ok" size={size} icon={<IconCircleCheck width={13} height={13} />}>
          {t('status.active')}
        </StatusBadge>
      );
  }
}

/** Trạng thái thông báo tức thời theo từng Box (VH-05). */
export function AnnouncementStateBadge({
  state,
  size = 'sm',
}: {
  state: 'WAITING' | 'RECEIVED' | 'PLAYING' | 'ENDED' | 'EXPIRED' | 'CANCEL_PENDING';
  size?: 'sm' | 'md';
}) {
  switch (state) {
    case 'WAITING':
      return (
        <StatusBadge tone="idle" size={size} icon={<IconHourglass width={13} height={13} />}>
          {t('status.waitingDevice')}
        </StatusBadge>
      );
    case 'CANCEL_PENDING':
      return (
        <StatusBadge tone="warn" size={size} icon={<IconHourglass width={13} height={13} />}>
          Chờ thiết bị xác nhận
        </StatusBadge>
      );
    case 'RECEIVED':
      return (
        <StatusBadge tone="info" size={size} icon={<IconReceived width={13} height={13} />}>
          {t('status.received')}
        </StatusBadge>
      );
    case 'PLAYING':
      return (
        <StatusBadge tone="ok" size={size} icon={<IconPlay width={13} height={13} />}>
          {t('status.playing')}
        </StatusBadge>
      );
    case 'ENDED':
      return (
        <StatusBadge tone="idle" size={size} icon={<IconStop width={13} height={13} />}>
          {t('status.ended')}
        </StatusBadge>
      );
    case 'EXPIRED':
      return (
        <StatusBadge tone="warn" size={size} icon={<IconCircleAlert width={13} height={13} />}>
          {t('status.expired')}
        </StatusBadge>
      );
  }
}

/** Trạng thái sự cố (VH-01). */
export function IncidentStateBadge({ open, size = 'md' }: { open: boolean; size?: 'sm' | 'md' }) {
  return open ? (
    <StatusBadge tone="danger" size={size} icon={<IconTriangleAlert width={13} height={13} />}>
      {t('status.open')}
    </StatusBadge>
  ) : (
    <StatusBadge tone="ok" size={size} icon={<IconCircleCheck width={13} height={13} />}>
      {t('status.resolved')}
    </StatusBadge>
  );
}

/** Trạng thái phiên ghép (FE-02). */
export function PairingStateBadge({ status, size = 'sm' }: { status: 'PENDING' | 'USED' | 'EXPIRED' | 'REVOKED'; size?: 'sm' | 'md' }) {
  switch (status) {
    case 'PENDING':
      return (
        <StatusBadge tone="info" size={size} icon={<IconClock width={13} height={13} />}>
          Chờ ghép
        </StatusBadge>
      );
    case 'USED':
      return (
        <StatusBadge tone="ok" size={size} icon={<IconCheck width={13} height={13} />}>
          Đã ghép
        </StatusBadge>
      );
    case 'EXPIRED':
      return (
        <StatusBadge tone="idle" size={size} icon={<IconCirclePause width={13} height={13} />}>
          Hết hạn
        </StatusBadge>
      );
    case 'REVOKED':
      return (
        <StatusBadge tone="warn" size={size} icon={<IconTrash width={13} height={13} />}>
          Đã thu hồi
        </StatusBadge>
      );
  }
}

/** Nhãn trạng thái "chờ theo chính sách tải" (VH-07) — tách khỏi lỗi kết nối/dung lượng. */
export function DownloadWaitBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  return (
    <StatusBadge tone="info" size={size} icon={<IconHourglass width={13} height={13} />}>
      {t('status.waitingWindow')}
    </StatusBadge>
  );
}

/** Trạng thái tài khoản (khóa/mở). */
export function AccountStateBadge({ active, size = 'sm' }: { active: boolean; size?: 'sm' | 'md' }) {
  return active ? (
    <StatusBadge tone="ok" size={size} icon={<IconCircleCheck width={13} height={13} />}>
      {t('status.active')}
    </StatusBadge>
  ) : (
    <StatusBadge tone="danger" size={size} icon={<IconLock width={13} height={13} />}>
      {t('status.locked')}
    </StatusBadge>
  );
}

/** Trạng thái kết quả kiểm tra / nhật ký. */
export function ResultBadge({ result, size = 'sm' }: { result: 'SUCCESS' | 'FAILURE' | 'DENIED'; size?: 'sm' | 'md' }) {
  if (result === 'SUCCESS')
    return (
      <StatusBadge tone="ok" size={size} icon={<IconCheck width={13} height={13} />}>
        {t('status.success')}
      </StatusBadge>
    );
  if (result === 'DENIED')
    return (
      <StatusBadge tone="warn" size={size} icon={<IconLock width={13} height={13} />}>
        {t('status.denied')}
      </StatusBadge>
    );
  return (
    <StatusBadge tone="danger" size={size} icon={<IconX width={13} height={13} />}>
      {t('status.failure')}
    </StatusBadge>
  );
}

/** Nhãn tính năng theo đơn vị đang bật/tắt. */
export function FeatureStateBadge({ enabled }: { enabled: boolean }) {
  return enabled ? (
    <StatusBadge tone="ok" size="sm" icon={<IconCheck width={12} height={12} />}>
      {t('status.enabled')}
    </StatusBadge>
  ) : (
    <StatusBadge tone="idle" size="sm" icon={<IconPause width={12} height={12} />}>
      {t('status.disabled')}
    </StatusBadge>
  );
}

export function InfoNote({ children, tone = 'info', icon }: { children: ReactNode; tone?: Tone; icon?: ReactNode }) {
  return (
    <div className={cx('flex items-start gap-2 rounded-md border px-3 py-2 text-xs leading-relaxed', TONE_CLASS[tone])}>
      <span className="mt-0.5 shrink-0">{icon ?? <IconInfo width={14} height={14} />}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
