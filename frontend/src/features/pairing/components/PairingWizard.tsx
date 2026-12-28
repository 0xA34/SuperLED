import { useEffect, useState } from 'react';
import { ZodError } from 'zod';
import { OtpInput } from '@/shared/ui/OtpInput';
import { Button } from '@/shared/ui/Button';
import { Banner, SkeletonText } from '@/shared/ui/States';
import { Field, Select } from '@/shared/ui/Field';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { t } from '@/shared/i18n';
import { ApiError } from '@/shared/lib/api';
import { isOtpComplete } from '@/shared/lib/otp';
import { formatBytes } from '@/shared/lib/format';
import { formatDateTime } from '@/shared/lib/datetime';
import { useScope } from '@/shared/hooks/useUnits';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePairingConfirmMutation, usePairingLookupMutation } from '../hooks';
import type { PendingPairing, PairingErrorCode } from '../types';
import { IconCircleCheck, IconCircleAlert, IconInfo } from '@/shared/ui/icons/status';
import { buildUnitOptions } from '@/shared/lib/pairing-units';

type Step = 'code' | 'verify' | 'unit' | 'done';

function errorKeyFor(code: string): string {
  const map: Partial<Record<PairingErrorCode, string>> = {
    PAIR_CODE_NOT_FOUND: 'pairing.errors.notFound',
    PAIR_CODE_EXPIRED: 'pairing.errors.expired',
    PAIR_CODE_USED: 'pairing.errors.used',
    PAIR_SESSION_REVOKED: 'pairing.errors.revoked',
    PAIR_ALREADY_CONFIRMED: 'pairing.errors.conflict',
    DEVICE_TOKEN_ISSUE_FAILED: 'pairing.errors.tokenFailed',
  };
  return map[code as PairingErrorCode] ?? 'pairing.errors.generic';
}

function errorMessageFor(error: unknown): string {
  if (error instanceof ApiError) {
    const messageKey = errorKeyFor(error.code);
    return messageKey === 'pairing.errors.generic' ? error.message : t(messageKey);
  }
  if (error instanceof ZodError) return t('pairing.errors.invalidResponse');
  if (error instanceof TypeError) return t('pairing.errors.network');
  return t('pairing.errors.generic');
}

/**
 * Luồng ghép 3 bước (mục 2.1): nhập mã OTP → đối chiếu thông số → chọn đơn vị → xác nhận.
 * Xử lý đủ: mã sai, hết hạn, đã dùng, trùng tên Box, 409 khi hai lần duyệt đồng thời, lỗi cấp token.
 */
export function PairingWizard({ onPaired }: { onPaired: () => void }) {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const [step, setStep] = useState<Step>('code');
  const [code, setCode] = useState('');
  const [session, setSession] = useState<PendingPairing | null>(null);
  const [unitId, setUnitId] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [doneInfo, setDoneInfo] = useState<{ deviceName: string; unitName: string } | null>(null);

  const lookupMut = usePairingLookupMutation();
  const confirmMut = usePairingConfirmMutation();
  const unitOptions = buildUnitOptions(user, scope.units);

  // Đếm ngược hiệu lực của mã ở bước đối chiếu
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (step !== 'verify') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  const expiresAt = session ? Date.parse(session.expiresAt) : NaN;
  const remainingMs = Number.isFinite(expiresAt) ? expiresAt - now : null;
  const expired = remainingMs !== null && remainingMs <= 0;
  const remainingText = remainingMs === null ? t('pairing.verify.expiresOnServer') : expired ? t('pairing.verify.expiresInExpired') : t('pairing.verify.expiresIn', { time: `${Math.floor(remainingMs / 60000)}:${String(Math.floor((remainingMs % 60000) / 1000)).padStart(2, '0')}` });

  const submitCode = (): void => {
    if (!isOtpComplete(code)) {
      setErrorMsg(t('pairing.codeInvalidShort'));
      setErrorCode(null);
      return;
    }
    setErrorMsg(null);
    setErrorCode(null);
    lookupMut.mutate(code, {
      onSuccess: (s) => {
        setNow(Date.now());
        setSession(s);
        setStep('verify');
        setUnitId('');
      },
      onError: (err) => {
        const code2 = err instanceof ApiError ? err.code : 'UNKNOWN';
        setErrorCode(code2);
        setErrorMsg(errorMessageFor(err));
      },
    });
  };

  const submitConfirm = (): void => {
    if (!session) return;
    if (!unitId) {
      setErrorMsg(t('pairing.unitStep.required'));
      return;
    }
    setErrorMsg(null);
    setErrorCode(null);
    confirmMut.mutate(
      { sessionId: session.id, unitId },
      {
        onSuccess: (res) => {
          setDoneInfo({ deviceName: res.device.name, unitName: res.unitName });
          setStep('done');
          onPaired();
        },
        onError: (err) => {
          const code2 = err instanceof ApiError ? err.code : 'UNKNOWN';
          setErrorCode(code2);
          setErrorMsg(errorMessageFor(err));
          if (code2 === 'PAIR_ALREADY_CONFIRMED' || code2 === 'PAIR_CODE_EXPIRED' || code2 === 'PAIR_SESSION_REVOKED' || code2 === 'PAIR_CODE_USED') {
            // Mã không còn dùng được → quay lại bước nhập mã
            setStep('code');
            setSession(null);
            setCode('');
          }
        },
      },
    );
  };

  const reset = (): void => {
    setStep('code');
    setCode('');
    setSession(null);
    setUnitId('');
    setErrorMsg(null);
    setErrorCode(null);
  };

  if (step === 'done' && doneInfo) {
    return (
      <div className="panel panel-accent p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-ok-bg text-ok-fg">
            <IconCircleCheck width={20} height={20} />
          </span>
          <div>
            <h2 className="text-md font-semibold text-ink">{t('pairing.success.title')}</h2>
            <p className="mt-1 text-sm text-ink-2">{t('pairing.success.message', { name: doneInfo.deviceName, unit: doneInfo.unitName })}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={onPaired}>
            {t('pairing.success.goDevices')}
          </Button>
          <Button size="sm" variant="primary" onClick={reset}>
            {t('pairing.success.pairAnother')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <section aria-label={t('pairing.title')} className="panel panel-accent flex flex-col gap-4 p-5">
      {/* Bước 1: nhập mã */}
      <div>
        <p className="label-caps">{t('pairing.stepCode')}</p>
        <h2 className="mt-1 text-sm font-semibold text-ink">{t('pairing.codeLabel')}</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <OtpInput
            value={code}
            onChange={(v) => {
              setCode(v);
              if (errorMsg) setErrorMsg(null);
            }}
            onSubmit={submitCode}
            invalid={Boolean(errorMsg) && step === 'code'}
            disabled={lookupMut.isPending || step !== 'code'}
            label={t('pairing.codeLabel')}
          />
          <Button
            variant="primary"
            size="md"
            loading={lookupMut.isPending}
            disabled={!isOtpComplete(code) || step !== 'code'}
            onClick={submitCode}
            iconLeft={<IconCircleCheck width={15} height={15} />}
          >
            {lookupMut.isPending ? t('pairing.finding') : t('pairing.findButton')}
          </Button>
        </div>
        <p className="mt-2 text-xs text-ink-3">{t('pairing.codeHint')}</p>
        {errorMsg && step === 'code' ? (
          <Banner tone="danger" icon={<IconCircleAlert width={15} height={15} />} title={errorCode === 'PAIR_ALREADY_CONFIRMED' ? undefined : errorMsg}>
            {errorCode === 'PAIR_ALREADY_CONFIRMED' ? errorMsg : null}
          </Banner>
        ) : null}
      </div>

      {/* Bước 2: đối chiếu */}
      {step === 'verify' && session ? (
        <div className="min-w-0 rounded-md border border-info-line bg-info-bg/40 p-4">
          <p className="label-caps">{t('pairing.stepVerify')}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            <div className="col-span-2 min-w-0 sm:col-span-3">
              <dt className="text-2xs text-ink-3">{t('pairing.verify.deviceName')}</dt>
              <dd className="break-words text-md font-semibold text-ink">{session.deviceName}</dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">{t('pairing.verify.ip')}</dt>
              <dd className="font-mono text-ink">{session.ipAddress}</dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">{t('pairing.verify.sdk')}</dt>
              <dd className="text-ink">{session.androidSdk}</dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">{t('pairing.verify.resolution')}</dt>
              <dd className="text-ink">{session.screenResolution}</dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">{t('pairing.verify.freeSpace')}</dt>
              <dd className="text-ink tnum">{formatBytes(session.freeBytes)}</dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">{t('pairing.verify.requestedAt')}</dt>
              <dd className="text-ink tnum">{session.createdAt ? formatDateTime(session.createdAt, scope.timezone) : '—'}</dd>
            </div>
            <div className="col-span-2 min-w-0 sm:col-span-3">
              <dt className="text-2xs text-ink-3">{t('pairing.verify.expiryLabel')}</dt>
              <dd className="mt-1">
                {remainingMs === null ? <p className="flex items-start gap-1.5 text-xs leading-relaxed text-info-fg">
                  <IconInfo width={14} height={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{remainingText}</span>
                </p> : <StatusBadge tone={expired ? 'danger' : remainingMs < 60_000 ? 'warn' : 'info'} size="sm">
                  {remainingText}
                </StatusBadge>}
              </dd>
            </div>
          </dl>
          <div className="mt-3"><Banner tone="warn" icon={<IconInfo width={15} height={15} />}>
            {t('pairing.verify.sameNameWarning')}
          </Banner></div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={reset}>
              {t('pairing.verify.recheck')}
            </Button>
            <Button size="sm" variant="primary" disabled={expired} onClick={() => setStep('unit')}>
              {t('pairing.verify.continue')}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Bước 3: chọn đơn vị + xác nhận */}
      {step === 'unit' && session ? (
        <div className="rounded-md border border-accent-line bg-accent-soft/30 p-4">
          <p className="label-caps">{t('pairing.stepUnit')}</p>
          <div className="mt-2 flex flex-col gap-1">
            <p className="text-sm text-ink">
              {session.deviceName} <span className="text-ink-3">· {session.ipAddress}</span>
            </p>
          </div>
          <Field label={t('pairing.unitStep.label')} htmlFor="pairing-unit" hint={t('pairing.unitStep.hint')} required className="mt-3">
            <Select id="pairing-unit" value={unitId} onChange={(e) => setUnitId(e.target.value)} aria-label={t('pairing.unitStep.label')}>
              <option value="">{t('pairing.unitStep.placeholder')}</option>
              {unitOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </Select>
          </Field>
          {errorMsg ? (
            <Banner tone="danger" icon={<IconCircleAlert width={15} height={15} />}>
              {errorMsg}
            </Banner>
          ) : null}
          <p className="mt-2 text-xs text-ink-3">{t('pairing.unitStep.note')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => setStep('verify')} disabled={confirmMut.isPending}>
              {t('pairing.unitStep.back')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={confirmMut.isPending}
              disabled={!unitId}
              onClick={submitConfirm}
              iconLeft={<IconCircleCheck width={15} height={15} />}
            >
              {confirmMut.isPending ? t('pairing.unitStep.confirming') : t('pairing.unitStep.confirm')}
            </Button>
          </div>
        </div>
      ) : null}

      {confirmMut.isPending ? <SkeletonText lines={2} /> : null}
    </section>
  );
}
