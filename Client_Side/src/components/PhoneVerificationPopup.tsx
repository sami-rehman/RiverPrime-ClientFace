import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { api, endpoints } from '../api';

/** Parses "Please wait 47s before..." style messages for resend cooldown */
function parseWaitSecondsFromMessage(message: string): number | null {
  const m = message.match(/(\d+)\s*s(?:ec(?:ond)?s?)?\b/i);
  return m ? parseInt(m[1], 10) : null;
}

const DEFAULT_RESEND_COOLDOWN = 60;
const CODE_EXPIRY_SECONDS = 600;

function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function readPhoneFromStoredClient(): string {
  try {
    const raw = localStorage.getItem('client_data');
    if (!raw) return '';
    const c = JSON.parse(raw) as Record<string, unknown>;
    const p = c.phone_number ?? c.phone ?? c.mobile ?? c.phoneNumber;
    return typeof p === 'string' ? p.trim() : '';
  } catch {
    return '';
  }
}

function persistPhoneToClientData(phone: string): void {
  try {
    const raw = localStorage.getItem('client_data');
    const c: Record<string, unknown> = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    c.phone_number = phone;
    localStorage.setItem('client_data', JSON.stringify(c));
  } catch {
    /* ignore */
  }
}

/** E.164-style: leading + then digits only, 7–15 digits total (API constraint). */
function normalizeInternationalPhone(input: string): string {
  let t = input.trim().replace(/\s+/g, '');
  if (!t) return '';
  if (!t.startsWith('+')) {
    const digits = t.replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  const rest = t.slice(1).replace(/\D/g, '');
  return rest ? `+${rest}` : '+';
}

function isValidProfilePhone(normalized: string): boolean {
  if (!normalized.startsWith('+')) return false;
  const digits = normalized.slice(1);
  return /^\d{7,15}$/.test(digits);
}

export interface PhoneVerificationPopupProps {
  open: boolean;
  clientId: string;
  /** Shown in the dialog; falls back to phone fields in localStorage `client_data`. */
  phoneDisplay?: string;
  onVerified: () => void;
  /** Called when the user closes the modal without completing verification. */
  onClose?: () => void;
  /** After a successful profile phone update (sync parent state / UI). */
  onPhoneUpdated?: (phone: string) => void;
}

const PhoneVerificationPopup: React.FC<PhoneVerificationPopupProps> = ({
  open,
  clientId,
  phoneDisplay: phoneDisplayProp,
  onVerified,
  onClose,
  onPhoneUpdated,
}) => {
  const { t } = useTranslation('portal');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedAfterThreeWrong, setLockedAfterThreeWrong] = useState(false);
  const [codeExpiresAt, setCodeExpiresAt] = useState<number | null>(null);
  const [expiryRemainingSeconds, setExpiryRemainingSeconds] = useState(0);
  const [otpRequested, setOtpRequested] = useState(false);
  const lastAttemptedCode = useRef<string>('');
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [isSavingPhone, setIsSavingPhone] = useState(false);
  const [phoneFieldError, setPhoneFieldError] = useState('');
  /** Set after PATCH so the UI updates even if the parent has not refreshed `phoneDisplay` yet. */
  const [committedPhone, setCommittedPhone] = useState<string | null>(null);

  const token = typeof window !== 'undefined' ? localStorage.getItem('client_token') : null;

  const displayPhone =
    committedPhone ??
    ((phoneDisplayProp && phoneDisplayProp) || readPhoneFromStoredClient());

  const codeExpired = codeExpiresAt != null && expiryRemainingSeconds <= 0;

  useEffect(() => {
    if (resendCooldownSeconds <= 0) return;
    const id = window.setTimeout(() => {
      setResendCooldownSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [resendCooldownSeconds]);

  useEffect(() => {
    if (!open || codeExpiresAt == null) {
      setExpiryRemainingSeconds(0);
      return;
    }
    const tick = () => {
      setExpiryRemainingSeconds(Math.max(0, Math.ceil((codeExpiresAt - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [open, codeExpiresAt]);

  const sendPhoneCode = useCallback(
    async (): Promise<boolean> => {
      if (!clientId || !token) {
        setOtpError(t('phoneVerification.errors.sessionExpired'));
        return false;
      }
      try {
        setIsSending(true);
        setOtpError('');
        const response = await api.post(endpoints.verification.sendPhoneOtp(), {
          client_id: clientId,
        });

        let data: { message?: string; error?: string; success?: boolean } = {};
        try {
          data = await response.json();
        } catch {
          /* ignore */
        }
        const msg = (data.message || data.error) ?? '';

        if (response.success) {
          setOtpRequested(true);
          setResendCooldownSeconds(DEFAULT_RESEND_COOLDOWN);
          setCodeExpiresAt(Date.now() + CODE_EXPIRY_SECONDS * 1000);
          setLockedAfterThreeWrong(false);
          setFailedAttempts(0);
          setOtpCode('');
          lastAttemptedCode.current = '';
          setOtpError('');
          return true;
        }

        if (response.status === 429) {
          const seconds = parseWaitSecondsFromMessage(msg);
          if (seconds !== null && seconds > 0) {
            setResendCooldownSeconds(seconds);
          } else {
            setResendCooldownSeconds(DEFAULT_RESEND_COOLDOWN);
          }
          setOtpError(msg || t('phoneVerification.errors.waitBeforeRetry'));
          return false;
        }

        if (response.status === 404) {
          setOtpError(t('phoneVerification.errors.accountNotFound'));
          return false;
        }

        setOtpError(msg || t('phoneVerification.errors.sendFailed'));
        return false;
      } catch (e) {
        setOtpError((e as { message?: string; error?: string }).message ?? (e as { message?: string; error?: string }).error ?? t('phoneVerification.errors.sendFailed'));
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [clientId, token, t]
  );

  useEffect(() => {
    if (!open) {
      setOtpCode('');
      setOtpError('');
      setFailedAttempts(0);
      setLockedAfterThreeWrong(false);
      setResendCooldownSeconds(0);
      setCodeExpiresAt(null);
      setExpiryRemainingSeconds(0);
      setOtpRequested(false);
      lastAttemptedCode.current = '';
      setIsEditingPhone(false);
      setPhoneDraft('');
      setPhoneFieldError('');
      setCommittedPhone(null);
      setIsSavingPhone(false);
    }
  }, [open]);

  const resetOtpFlowAfterPhoneChange = useCallback(() => {
    setOtpRequested(false);
    setOtpCode('');
    setResendCooldownSeconds(0);
    setCodeExpiresAt(null);
    setExpiryRemainingSeconds(0);
    setFailedAttempts(0);
    setLockedAfterThreeWrong(false);
    lastAttemptedCode.current = '';
    setOtpError('');
  }, []);

  const handleSavePhone = useCallback(async () => {
    setPhoneFieldError('');
    const normalized = normalizeInternationalPhone(phoneDraft);
    if (!isValidProfilePhone(normalized)) {
      setPhoneFieldError(t('phoneVerification.errors.phoneInvalid'));
      return;
    }
    const current =
      committedPhone ??
      ((phoneDisplayProp && phoneDisplayProp.trim()) || readPhoneFromStoredClient());
    if (normalized === current) {
      setIsEditingPhone(false);
      return;
    }
    if (!token) {
      setPhoneFieldError(t('phoneVerification.errors.sessionExpired'));
      return;
    }
    try {
      setIsSavingPhone(true);
      const response = await api.patch(endpoints.portal.profile(), {
        phone_number: normalized,
      });

      if (response.success) {
        persistPhoneToClientData(normalized);
        setCommittedPhone(normalized);
        onPhoneUpdated?.(normalized);
        setIsEditingPhone(false);
        setPhoneFieldError('');
        resetOtpFlowAfterPhoneChange();
        return;
      }

      setPhoneFieldError((response as { message?: string; error?: string }).message ?? (response as { message?: string; error?: string }).error ?? t('phoneVerification.errors.updateFailed'));
    } finally {
      setIsSavingPhone(false);
    }
  }, [phoneDraft, token, phoneDisplayProp, committedPhone, onPhoneUpdated, resetOtpFlowAfterPhoneChange, t]);

  const verifyPhone = useCallback(
    async (code: string) => {
      if (!clientId || !token || code.length !== 6) return;
      if (!otpRequested || codeExpiresAt == null) return;
      if (lockedAfterThreeWrong) return;
      if (Date.now() >= codeExpiresAt) return;

      try {
        setIsVerifying(true);
        setOtpError('');
        const response = await api.post(endpoints.verification.verifyPhoneOtp(), {
          client_id: clientId,
          code,
        });

        let data: {
          success?: boolean;
          message?: string;
          error?: string;
          client?: { id?: string; phone_verified?: boolean };
        } = {};
        try {
          data = await response.json();
        } catch {
          /* ignore */
        }

        if (response.success && data.success !== false) {
          if (data.client?.phone_verified) {
            try {
              const raw = localStorage.getItem('client_data');
              if (raw) {
                const c = JSON.parse(raw) as Record<string, unknown>;
                c.phone_verified = true;
                localStorage.setItem('client_data', JSON.stringify(c));
              }
            } catch {
              /* ignore */
            }
          }
          onVerified();
          return;
        }

        const errMsg = (response as { message?: string; error?: string }).message ?? (response as { message?: string; error?: string }).error ?? t('phoneVerification.errors.verifyFailed');
        setOtpError(errMsg);

        setFailedAttempts((n) => {
          const next = n + 1;
          if (next >= 3) {
            setLockedAfterThreeWrong(true);
            setOtpCode('');
            lastAttemptedCode.current = '';
            setOtpError(t('phoneVerification.errors.tooManyAttempts'));
          } else {
            setOtpCode('');
            lastAttemptedCode.current = '';
          }
          return next;
        });
      } catch (e) {
        console.error('Verify phone OTP error:', e);
        setOtpError((e as { message?: string; error?: string }).message ?? (e as { message?: string; error?: string }).error ?? t('phoneVerification.errors.verifyFailed'));
        setFailedAttempts((n) => {
          const next = n + 1;
          if (next >= 3) {
            setLockedAfterThreeWrong(true);
            setOtpCode('');
            lastAttemptedCode.current = '';
          } else {
            setOtpCode('');
            lastAttemptedCode.current = '';
          }
          return next;
        });
      } finally {
        setIsVerifying(false);
      }
    },
    [clientId, token, lockedAfterThreeWrong, codeExpiresAt, otpRequested, onVerified, t]
  );

  useEffect(() => {
    if (!open || !otpRequested || codeExpiresAt == null || lockedAfterThreeWrong) return;
    if (Date.now() >= codeExpiresAt) return;
    const code = otpCode.replace(/\D/g, '');
    if (code.length < 6) {
      lastAttemptedCode.current = '';
      return;
    }
    if (lastAttemptedCode.current === code || isVerifying) return;
    lastAttemptedCode.current = code;
    void verifyPhone(code);
  }, [otpCode, open, otpRequested, codeExpiresAt, lockedAfterThreeWrong, isVerifying, verifyPhone]);

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (lockedAfterThreeWrong || codeExpired) return;
    const v = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtpCode(v);
    setOtpError('');
  };

  const handleRequestOtp = async () => {
    if (resendCooldownSeconds > 0 || isSending || !clientId || !token) return;
    await sendPhoneCode();
  };

  if (!open) return null;

  const inputDisabled = lockedAfterThreeWrong || codeExpired || isVerifying;
  const requestOtpDisabled =
    resendCooldownSeconds > 0 ||
    isSending ||
    !clientId ||
    !token ||
    isEditingPhone ||
    isSavingPhone;

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div
        className="relative w-full max-w-md rounded-xl shadow-2xl bg-white p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="phone-verify-title"
        dir="ltr"
      >
        <div className="mb-2 flex items-start justify-between gap-3">
          <h2
            id="phone-verify-title"
            className="min-w-0 flex-1 text-xl font-bold text-gray-900"
          >
            {t('phoneVerification.title')}
          </h2>
          <button
            type="button"
            className="btn btn-link p-0 ms-2 text-danger lh-1 border-0"
            onClick={() => onClose?.()}
            aria-label={t('phoneVerification.closeAria')}
          >
            <i className="fas fa-times text-lg" aria-hidden />
          </button>
        </div>
        <p className="text-gray-600 text-sm mb-3">
          {isEditingPhone ? t('phoneVerification.introEdit') : t('phoneVerification.introDefault')}
        </p>

        <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
          <div className="flex items-start justify-between gap-2 mb-1">
            <div className="text-xs font-medium uppercase tracking-wide text-gray-500">
              {t('phoneVerification.mobileLabel')}
            </div>
            {!isEditingPhone && token && (
              <button
                type="button"
                className="text-sm font-medium text-blue-600 hover:text-blue-800 shrink-0 border-0 bg-transparent p-0"
                onClick={() => {
                  setPhoneFieldError('');
                  setPhoneDraft(displayPhone || '');
                  setIsEditingPhone(true);
                }}
                disabled={isSavingPhone}
              >
                {t('phoneVerification.changeNumber')}
              </button>
            )}
          </div>
          {isEditingPhone ? (
            <div className="space-y-2">
              <input
                type="tel"
                autoComplete="tel"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={phoneDraft}
                onChange={(e) => {
                  setPhoneDraft(e.target.value);
                  setPhoneFieldError('');
                }}
                placeholder={t('phoneVerification.placeholder')}
                disabled={isSavingPhone}
                aria-invalid={!!phoneFieldError}
                aria-describedby={phoneFieldError ? 'phone-edit-error' : undefined}
              />
              {phoneFieldError && (
                <p id="phone-edit-error" className="text-red-700 text-sm mb-0">
                  {phoneFieldError}
                </p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  className="px-4 py-2 border-0 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => void handleSavePhone()}
                  disabled={isSavingPhone}
                >
                  {isSavingPhone ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      {t('phoneVerification.saving')}
                    </span>
                  ) : (
                    t('phoneVerification.saveNumber')
                  )}
                </button>
                <button
                  type="button"
                  className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                  onClick={() => {
                    setIsEditingPhone(false);
                    setPhoneFieldError('');
                    setPhoneDraft('');
                  }}
                  disabled={isSavingPhone}
                >
                  {t('phoneVerification.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="text-lg font-semibold text-gray-900 font-mono break-all">
                {displayPhone || '—'}
              </div>
              {!displayPhone && (
                <p className="text-amber-800 text-sm mt-2 mb-0">
                  {t('phoneVerification.phoneMissing')}
                </p>
              )}
            </>
          )}
        </div>

        {!otpRequested && (
          <button
            type="button"
            onClick={() => void handleRequestOtp()}
            disabled={requestOtpDisabled}
            className="w-full mb-4 px-4 py-2 border-0 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSending ? (
              <span className="inline-flex items-center justify-center gap-2">
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                {t('phoneVerification.sending')}
              </span>
            ) : (
              t('phoneVerification.requestOtp')
            )}
          </button>
        )}

        {otpRequested && (
          <>
            {codeExpiresAt != null && (
              <p className="text-sm mb-2" aria-live="polite">
                {codeExpired ? (
                  <span className="text-amber-700 font-medium">
                    {t('phoneVerification.codeExpired')}
                  </span>
                ) : (
                  <span className="text-gray-600">
                    {t('phoneVerification.codeExpiresIn')}{' '}
                    <span className="font-mono font-semibold text-gray-900">
                      {formatMmSs(expiryRemainingSeconds)}
                    </span>
                  </span>
                )}
              </p>
            )}

            <div className="mb-3">
              <label
                htmlFor="phone-otp-input"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                {t('phoneVerification.verificationCode')}
              </label>
              <input
                id="phone-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg text-center text-2xl tracking-[0.4em] font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={otpCode}
                onChange={handleOtpChange}
                disabled={inputDisabled}
                aria-invalid={!!otpError}
                placeholder="••••••"
              />
            </div>

            {isVerifying && (
              <p className="text-sm text-blue-600 mb-2 flex items-center gap-2">
                <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                {t('phoneVerification.verifying')}
              </p>
            )}

            {otpError && (
              <div className="bg-red-50 border-l-4 border-red-400 rounded-lg px-3 py-2 mb-3">
                <span className="text-red-800 text-sm">{otpError}</span>
              </div>
            )}

            {failedAttempts > 0 && failedAttempts < 3 && !lockedAfterThreeWrong && (
              <p className="text-sm text-gray-600 mb-3">
                {t('phoneVerification.incorrectAttempts', { current: failedAttempts })}
              </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <button
                type="button"
                onClick={() => void handleRequestOtp()}
                disabled={requestOtpDisabled}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSending ? (
                  t('phoneVerification.sending')
                ) : resendCooldownSeconds > 0 ? (
                  t('phoneVerification.resendIn', { seconds: resendCooldownSeconds })
                ) : (
                  t('phoneVerification.resendCode')
                )}
              </button>
            </div>
          </>
        )}

        {!otpRequested && otpError && (
          <div className="bg-red-50 border-l-4 border-red-400 rounded-lg px-3 py-2 mb-0">
            <span className="text-red-800 text-sm">{otpError}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default PhoneVerificationPopup;
