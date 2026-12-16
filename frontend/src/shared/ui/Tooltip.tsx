import * as RTooltip from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';

/** Tooltip dùng Radix (đủ bàn phím + ARIA). Tự bọc Provider nếu chưa có. */
export function Tooltip({
  content,
  children,
  side = 'top',
  delay = 250,
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  delay?: number;
}) {
  if (!content) return <>{children}</>;
  return (
    <RTooltip.Root delayDuration={delay}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="z-[95] max-w-72 rounded-md border border-line bg-surface-3 px-2.5 py-1.5 text-xs leading-snug text-ink shadow-pop"
        >
          {content}
          <RTooltip.Arrow className="fill-[var(--border)]" width={10} height={5} />
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export const TooltipProvider = RTooltip.Provider;
