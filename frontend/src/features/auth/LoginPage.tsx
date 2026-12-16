import { MOCK_ENABLED } from '@/shared/config/mock';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { login, toLoginError } from './api';
import { loginFormSchema, type LoginFormValues } from './types';
import { writeStoredSession } from '@/shared/lib/api';
import { useSessionStore } from '@/shared/auth/session-store';
import { t } from '@/shared/i18n';
import { Field, Input } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Banner, Spinner } from '@/shared/ui/States';
import { CaptchaWidget } from './CaptchaWidget';
import { DemoAccounts } from './DemoAccounts';
import { IconEye, IconEyeOff, IconLock, IconLock as IconLockStatus } from '@/shared/ui/icons/actions';
import { IconCircleAlert, IconTriangleAlert } from '@/shared/ui/icons/status';
import { ThemeSync } from '@/app/layout/ThemeToggle';

interface LockState {
  retryAfterSec: number;
  message: string;
  kind: 'rate' | 'tooMany';
}

/** BE-01/02/03 — Đăng nhập: tài khoản + mật khẩu, CAPTCHA ảnh, khóa tài khoản, 429 đếm ngược. */
export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const setUser = useSessionStore((s) => s.setUser);
  const [showPassword, setShowPassword] = useState(false);
  const [captchaId, setCaptchaId] = useState<string | null>(null);
  const [needCaptcha, setNeedCaptcha] = useState(false);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [locked, setLocked] = useState<LockState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const captchaReloadRef = useRef<(() => void) | null>(null);
  const countdownRef = useRef<number | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    getValues,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { username: '', password: '', captchaAnswer: '' },
  });

  // Đếm ngược khi bị 429 / khóa tạm
  useEffect(() => {
    if (!locked) return;
    if (locked.retryAfterSec <= 0) return;
    countdownRef.current = window.setTimeout(() => {
      setLocked((prev) => (prev ? { ...prev, retryAfterSec: prev.retryAfterSec - 1 } : prev));
    }, 1000);
    return () => {
      if (countdownRef.current) window.clearTimeout(countdownRef.current);
    };
  }, [locked]);

  const lockedActive = locked !== null && locked.retryAfterSec > 0;
  const fromPath = (location.state as { from?: string } | null)?.from;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await login({
        username: values.username.trim(),
        password: values.password,
        captchaId: needCaptcha ? (captchaId ?? undefined) : undefined,
        captchaAnswer: needCaptcha ? (values.captchaAnswer ?? '').trim() : undefined,
      });
      writeStoredSession({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      qc.clear();
      setUser(res.user);
      navigate(fromPath && fromPath !== '/login' ? fromPath : '/', { replace: true });
    } catch (err) {
      const loginErr = toLoginError(err);
      const payload = loginErr.payload;
      if (loginErr.status === 429) {
        const sec = loginErr.retryAfterSec ?? payload?.retryAfterSec ?? 30;
        setLocked({
          retryAfterSec: sec,
          message: loginErr.message,
          kind: loginErr.code === 'TOO_MANY_ATTEMPTS' ? 'tooMany' : 'rate',
        });
      } else if (loginErr.status === 403 && loginErr.code === 'ACCOUNT_LOCKED') {
        setFormError(t('auth.errors.locked'));
      } else if (loginErr.code === 'CAPTCHA_INVALID') {
        setNeedCaptcha(true);
        setCaptchaKey((k) => k + 1);
        setError('captchaAnswer', { message: t('auth.captchaWrong') });
      } else if (loginErr.status === 401) {
        setFormError(t('auth.errors.invalid'));
        if (payload?.requireCaptcha) {
          setNeedCaptcha(true);
          setCaptchaKey((k) => k + 1);
        }
      } else if (loginErr.status === 0) {
        setFormError(t('auth.errors.network'));
      } else {
        setFormError(t('auth.errors.generic'));
      }
    } finally {
      setSubmitting(false);
    }
  });

  const demoHint = useMemo(() => MOCK_ENABLED ? <DemoAccounts
    onPick={(username) => {
      setValue('username', username, { shouldValidate: true });
      setValue('password', '', { shouldValidate: false });
    }}
    currentUsername={getValues('username')}
  /> : null, [getValues, setValue]);

  return (
    <div className="flex min-h-screen items-stretch">
      <ThemeSync />
      {/* Cột trái: nhận diện hệ thống — chỉ hiện từ lg trở lên */}
      <aside className="relative hidden w-[44%] max-w-[560px] flex-col justify-between overflow-hidden border-r border-line bg-surface p-10 lg:flex">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <svg className="absolute right-[-80px] top-1/2 h-[520px] w-[520px] -translate-y-1/2 opacity-[0.16]" viewBox="0 0 200 200" fill="none">
            {Array.from({ length: 9 }).map((_, r) =>
              Array.from({ length: 9 }).map((__, c) => (
                <rect
                  key={`${r}-${c}`}
                  x={c * 22 + 2}
                  y={r * 22 + 2}
                  width="18"
                  height="18"
                  rx="3"
                  fill="var(--accent)"
                  opacity={0.25 + 0.75 * Math.max(0, 1 - Math.hypot(r - 4, c - 4) / 6)}
                />
              )),
            )}
          </svg>
        </div>
        <div className="relative">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-ink">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <rect x="3" y="3" width="5" height="5" rx="1" />
                <rect x="9.5" y="3" width="5" height="5" rx="1" opacity="0.8" />
                <rect x="16" y="3" width="5" height="5" rx="1" opacity="0.55" />
                <rect x="3" y="9.5" width="5" height="5" rx="1" opacity="0.8" />
                <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
                <rect x="16" y="9.5" width="5" height="5" rx="1" opacity="0.8" />
                <rect x="3" y="16" width="5" height="5" rx="1" opacity="0.55" />
                <rect x="9.5" y="16" width="5" height="5" rx="1" opacity="0.8" />
                <rect x="16" y="16" width="5" height="5" rx="1" />
              </svg>
            </span>
            <div>
              <p className="text-md font-semibold tracking-tight text-ink">{t('app.name')}</p>
              <p className="text-2xs text-ink-3">{t('app.version')}</p>
            </div>
          </div>
          <h1 className="mt-12 max-w-[420px] text-2xl font-semibold leading-tight tracking-tight text-ink">
            {t('auth.subtitle')}
          </h1>
          <p className="mt-3 max-w-[400px] text-sm leading-relaxed text-ink-3">
            Tải nội dung, lập lịch và giao lịch qua Internet cho Android Box tại nhiều địa điểm. Box tự phát ngoại tuyến — Web hiển thị rõ{' '}
            <span className="text-ink-2">lịch dự kiến</span> khác với <span className="text-ink-2">nội dung thực phát</span>.
          </p>
        </div>
        <div className="relative flex flex-wrap gap-x-6 gap-y-2 text-2xs text-ink-3">
          <span>● 3 vai trò: Super Admin · Unit Admin · Operator</span>
          {MOCK_ENABLED && <span>● {t('app.demoBadge')}</span>}
        </div>
      </aside>

      {/* Cột phải: form đăng nhập */}
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-6 lg:hidden">
            <p className="text-lg font-semibold text-ink">{t('app.name')}</p>
            <p className="text-xs text-ink-3">{t('auth.subtitle')}</p>
          </div>
          <div className="panel panel-accent p-6">
            <h2 className="text-lg font-semibold text-ink">{t('auth.title')}</h2>
            <p className="mt-1 text-xs text-ink-3">Dùng tài khoản được cấp bởi quản trị đơn vị.</p>

            <form className="mt-5 flex flex-col gap-4" onSubmit={(e) => void onSubmit(e)} noValidate>
              {formError ? (
                <Banner tone="danger" icon={<IconCircleAlert width={15} height={15} />}>
                  {formError}
                </Banner>
              ) : null}

              {locked ? (
                <Banner tone="warn" icon={<IconLockStatus width={15} height={15} />} title={t('auth.errors.tooManyTitle')}>
                  {locked.retryAfterSec > 0
                    ? t('auth.errors.tooMany', { seconds: locked.retryAfterSec })
                    : 'Bạn có thể thử đăng nhập lại.'}
                  <span className="mt-1 block text-2xs opacity-80">
                    {locked.kind === 'tooMany'
                      ? 'Sai quá số lần cho phép — tài khoản tạm khóa trong ít phút.'
                      : 'Giới hạn tần suất: tối đa 5 yêu cầu mỗi giây (BE-03).'}
                  </span>
                </Banner>
              ) : null}

              <Field label={t('auth.username')} htmlFor="username" error={errors.username?.message} required>
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder={t('auth.usernamePlaceholder')}
                  invalid={Boolean(errors.username)}
                  {...register('username')}
                />
              </Field>

              <Field label={t('auth.password')} htmlFor="password" error={errors.password?.message} required>
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder={t('auth.passwordPlaceholder')}
                  invalid={Boolean(errors.password)}
                  {...register('password')}
                  suffix={
                    <button
                      type="button"
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-ink-3 transition-colors hover:text-ink"
                    >
                      {showPassword ? <IconEyeOff width={15} height={15} /> : <IconEye width={15} height={15} />}
                    </button>
                  }
                />
              </Field>

              {needCaptcha ? (
                <Field label={t('auth.captcha')} htmlFor="captchaAnswer" error={errors.captchaAnswer?.message} required>
                  <div className="flex flex-col gap-2">
                    <CaptchaWidget
                      key={captchaKey}
                      onToken={setCaptchaId}
                      onReloadRef={(fn) => {
                        captchaReloadRef.current = fn;
                      }}
                    />
                    <Input
                      id="captchaAnswer"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder={t('auth.captchaPlaceholder')}
                      invalid={Boolean(errors.captchaAnswer)}
                      {...register('captchaAnswer')}
                    />
                    <button
                      type="button"
                      className="self-start text-2xs text-ink-3 underline-offset-2 hover:text-ink hover:underline"
                      onClick={() => captchaReloadRef.current?.()}
                    >
                      {t('auth.captchaRefresh')}
                    </button>
                  </div>
                </Field>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                loading={submitting}
                disabled={lockedActive || submitting}
                iconLeft={<IconLock width={15} height={15} />}
              >
                {submitting ? t('auth.submitting') : lockedActive ? `${t('auth.errors.tooMany', { seconds: locked.retryAfterSec })}` : t('auth.submit')}
              </Button>
              {submitting ? <span className="sr-only"><Spinner /></span> : null}
            </form>

            {MOCK_ENABLED && <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wider text-ink-3">{t('auth.demoAccounts')}</p>
              {demoHint}
            </div>}
          </div>
          {MOCK_ENABLED && <p className="mt-3 text-center text-2xs text-ink-3">
            <IconTriangleAlert width={11} height={11} className="mr-1 inline-block align-[-1px]" />
            Môi trường mô phỏng — không nhập thông tin xác thực thật.
          </p>}
        </div>
      </main>
    </div>
  );
}
