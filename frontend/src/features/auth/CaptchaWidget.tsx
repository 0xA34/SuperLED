import { useEffect, useState } from 'react';
import { fetchCaptcha } from './api';
import { t } from '@/shared/i18n';
import { Skeleton } from '@/shared/ui/States';
import { IconRefreshCw } from '@/shared/ui/icons/actions';

export interface CaptchaHandle {
  id: string | null;
  reload: () => void;
}

/**
 * Component CAPTCHA trừu tượng (BE-02): hiện dùng CAPTCHA ảnh tự sinh từ mock.
 * Khi tích hợp reCAPTCHA/Turnstile thật chỉ thay phần render bên trong, giữ nguyên props.
 */
export function CaptchaWidget({
  onToken,
  error,
  onReloadRef,
}: {
  /** Trả về captchaId (hoặc token của nhà cung cấp thật) cho form. */
  onToken: (captchaId: string | null) => void;
  error?: string | null;
  onReloadRef?: (reload: () => void) => void;
}) {
  const [svg, setSvg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = async (): Promise<void> => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetchCaptcha();
      setSvg(res.svg);
      onToken(res.id);
    } catch {
      setLoadError(true);
      onToken(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    onReloadRef?.(() => void load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex items-center gap-2">
      <div className="relative h-14 w-[180px] shrink-0 overflow-hidden rounded-md border border-line bg-surface-2">
        {loading ? (
          <Skeleton className="h-full w-full" />
        ) : loadError ? (
          <button
            type="button"
            onClick={() => void load()}
            className="flex h-full w-full flex-col items-center justify-center gap-1 text-2xs text-danger-fg"
          >
            Lỗi tải mã
            <span className="underline">Thử lại</span>
          </button>
        ) : (
          <div
            className="h-full w-full [&_svg]:h-full [&_svg]:w-full"
            role="img"
            aria-label={t('auth.captchaAlt')}
            // SVG do máy chủ mock sinh từ chuỗi số học nội bộ (không có dữ liệu người dùng) → an toàn để render.
            dangerouslySetInnerHTML={{ __html: svg ?? '' }}
          />
        )}
      </div>
      <button
        type="button"
        onClick={() => void load()}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2.5 text-xs text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
        aria-label={t('auth.captchaRefresh')}
      >
        <IconRefreshCw width={13} height={13} />
        {t('auth.captchaRefresh')}
      </button>
      {error ? (
        <span role="alert" className="sr-only">
          {error}
        </span>
      ) : null}
    </div>
  );
}
