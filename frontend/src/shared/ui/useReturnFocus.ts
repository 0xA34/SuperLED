import { useRef } from 'react';

/** Modal được điều khiển bằng state không có Radix Trigger: lưu nút mở để trả focus khi đóng. */
export function useReturnFocus() {
  const origin = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => { origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; },
    onCloseAutoFocus: (event: Event) => {
      if (origin.current?.isConnected) { event.preventDefault(); origin.current.focus(); }
      origin.current = null;
    },
  };
}
