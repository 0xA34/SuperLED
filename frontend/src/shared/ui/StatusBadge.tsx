import type { ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { t } from '@/shared/i18n';
import {
  IconCheck,
  IconCircleCheck,
  IconCircleDot,
  IconCircleX,
  IconClock,
  IconHourglass,
  IconLoader,
  IconWifi,
  IconWifiOff,
} from './icons/status';
import { IconCheckCheck } from './icons/extra';

/**
 * Màu trạng thái cố định ngữ nghĩa trên toàn hệ thống (tokens ok/warn/danger/info/idle).
 * KHÔNG BAO GIỜ chỉ dùng màu: mỗi badge luôn có icon + nhãn chữ (WCAG: không truyền đạt bằng màu đơn thuần).
 */
export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'idle' | 'accent';

const TONE_CLASS: Record<Tone, string> = {
  ok: 'bg-ok-bg text-ok-fg border-ok-line',
  warn: 'bg-warn-bg text-warn-fg border-warn-line',
  danger: 'bg-danger-bg text-danger-fg border-danger-line',
  info: 'bg-info-bg text-info-fg border-info-line',
  idle: 'bg-idle-bg text-idle-fg border-idle-line',
  accent: 'bg-accent-soft text-accent-text border-accent-line',
};

const DOT_CLASS: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  info: 'bg-info',
  idle: 'bg-idle',
  accent: 'bg-accent',
};

export function StatusBadge({
  tone,
  icon,
  children,
  size = 'md',
  dotOnly = false,
  pulse = false,
  className,
  title,
}: {
  tone: Tone;
  icon?: ReactNode;
  children: ReactNode;
  size?: 'sm' | 'md';
  /** Chỉ hiện chấm màu (vẫn cần children làm nhãn cho trình đọc màn hình). */
  dotOnly?: boolean;
  pulse?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-sm border font-medium whitespace-nowrap',
        size === 'sm' ? 'h-5 px-1.5 text-2xs' : 'h-6 px-2 text-xs',
        TONE_CLASS[tone],
        className,
      )}
    >
      {dotOnly ? (
        <>
          <span className={cx('h-2 w-2 rounded-full', DOT_CLASS[tone], pulse && 'animate-pulse')} aria-hidden="true" />
          <span className="sr-only">{children}</span>
        </>
      ) : (
        <>
          {icon ?? <span className={cx('h-1.5 w-1.5 rounded-full', DOT_CLASS[tone])} aria-hidden="true" />}
          {children}
        </>
      )}
    </span>
  );
}

/** Trạng thái thiết bị: Online/Offline với icon wifi/wifi-off rõ ràng. */
export function DeviceStatusBadge({ online, size = 'md' }: { online: boolean; size?: 'sm' | 'md' }) {
  return online ? (
    <StatusBadge tone="ok" size={size} icon={<IconWifi width={13} height={13} />}>
      {t('status.online')}
    </StatusBadge>
  ) : (
    <StatusBadge tone="idle" size={size} icon={<IconWifiOff width={13} height={13} />}>
      {t('status.offline')}
    </StatusBadge>
  );
}

/** Trạng thái tiến trình xử lý media (FE-03). */
export function MediaStatusBadge({ status, size = 'md' }: { status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'; size?: 'sm' | 'md' }) {
  switch (status) {
    case 'PENDING':
      return (
        <StatusBadge tone="idle" size={size} icon={<IconHourglass width={13} height={13} />}>
          {t('status.pending')}
        </StatusBadge>
      );
    case 'PROCESSING':
      return (
        <StatusBadge tone="info" size={size} icon={<IconLoader width={13} height={13} />}>
          {t('status.processing')}
        </StatusBadge>
      );
    case 'READY':
      return (
        <StatusBadge tone="ok" size={size} icon={<IconCircleCheck width={13} height={13} />}>
          {t('status.ready')}
        </StatusBadge>
      );
    case 'FAILED':
      return (
        <StatusBadge tone="danger" size={size} icon={<IconCircleX width={13} height={13} />}>
          {t('status.failed')}
        </StatusBadge>
      );
  }
}

/** Trạng thái bản phát hành / bản nháp (VH-06). */
export type ReleaseState = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'PUBLISHED' | 'SUPERSEDED';

export function ReleaseStateBadge({ state, size = 'md' }: { state: ReleaseState; size?: 'sm' | 'md' }) {
  switch (state) {
    case 'DRAFT':
      return (
        <StatusBadge tone="idle" size={size} icon={<IconCircleDot width={13} height={13} />}>
          {t('status.draft')}
        </StatusBadge>
      );
    case 'PENDING_APPROVAL':
      return (
        <StatusBadge tone="warn" size={size} icon={<IconClock width={13} height={13} />}>
          {t('status.pendingApproval')}
        </StatusBadge>
      );
    case 'APPROVED':
      return (
        <StatusBadge tone="info" size={size} icon={<IconCheck width={13} height={13} />}>
          {t('status.approved')}
        </StatusBadge>
      );
    case 'REJECTED':
      return (
        <StatusBadge tone="danger" size={size} icon={<IconCircleX width={13} height={13} />}>
          {t('status.rejected')}
        </StatusBadge>
      );
    case 'PUBLISHED':
      return (
        <StatusBadge tone="ok" size={size} icon={<IconCheckCheck width={13} height={13} />}>
          {t('status.published')}
        </StatusBadge>
      );
    case 'SUPERSEDED':
      return (
        <StatusBadge tone="idle" size={size} icon={<IconCircleDot width={13} height={13} />}>
          Đã thay thế
        </StatusBadge>
      );
  }
}
