import React, { useEffect, useId, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ShuftiProVerifyButton } from './ShuftiProVerification';

export interface ShuftiProVerificationPopupProps {
  open: boolean;
  /** Main heading (falls back to translated default). */
  title?: string;
  kycMessage?: string;
  onStartVerification: () => void;
  loading: boolean;
  onClose?: () => void;
  /** Stacking order when multiple overlays exist (e.g. z-[10060] above the onboarding gate). */
  overlayZIndexClass?: string;
}

const PRECAUTION_ICONS = ['fa-id-card', 'fa-camera', 'fa-window-restore'] as const;

const KYC_API_MESSAGE_KEYS = ['shuftiPro.kycApiMessages.uploadDocuments'] as const;

function normalizeKycMessageText(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

const ShuftiProVerificationPopup: React.FC<ShuftiProVerificationPopupProps> = ({
  open,
  title,
  kycMessage,
  onStartVerification,
  loading,
  onClose,
  overlayZIndexClass = 'z-[10000]',
}) => {
  const { t, i18n } = useTranslation('portal');
  const titleId = useId();
  const descId = useId();
  const precautionsId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  const precautions = useMemo(
    () =>
      PRECAUTION_ICONS.map((icon, i) => ({
        icon,
        text: t(`shuftiPro.precaution${i + 1}`),
      })),
    [t]
  );

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const tid = window.setTimeout(() => {
      dialogRef.current
        ?.querySelector<HTMLButtonElement>('button.btn-warning')
        ?.focus();
    }, 0);
    return () => window.clearTimeout(tid);
  }, [open]);

  if (!open) return null;

  const displayTitle = title ?? t('shuftiPro.defaultTitle');
  const defaultBody = t('shuftiPro.defaultBody');

  const displayBody = (() => {
    const raw = kycMessage?.trim();
    if (!raw) return defaultBody;
    const normalized = normalizeKycMessageText(raw);
    const enT = i18n.getFixedT('en', 'portal');
    for (const key of KYC_API_MESSAGE_KEYS) {
      if (normalized === normalizeKycMessageText(enT(key))) {
        return t(key);
      }
    }
    return raw;
  })();

  return (
    <div
      className={`fixed inset-0 ${overlayZIndexClass} flex items-center justify-center p-4 sm:p-6`}
      role="presentation"
    >
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px]"
        aria-hidden
      />
      <div
        ref={dialogRef}
        className="relative z-[1] w-full max-w-3xl max-h-[min(90vh,720px)] flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_25px_50px_-12px_rgba(15,23,42,0.35)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={`${descId} ${precautionsId}`}
      >
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500" />

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="border-b border-slate-100 bg-gradient-to-b from-slate-50/90 to-white px-5 py-3 sm:px-6 sm:py-5">
            <div className="flex items-center gap-3 sm:gap-4">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 shadow-inner ring-1 ring-amber-200/60 sm:h-14 sm:w-14 sm:rounded-2xl"
                aria-hidden
              >
                <i className="fas fa-shield-alt text-xl sm:text-2xl" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex flex-col">
                    <span className="text-[11px] font-semibold uppercase leading-none tracking-wide text-amber-800/90 sm:text-xs">
                      {t('shuftiPro.secureVerification')}
                    </span>
                    <span
                      id={titleId}
                      className="text-lg font-bold leading-snug text-slate-900 sm:text-xl"
                    >
                      {displayTitle}
                    </span>
                    <span id={descId} className="text-sm leading-relaxed text-slate-600">
                      {displayBody}
                    </span>
                  </div>
                  {onClose && (
                    <button
                      type="button"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-0 bg-transparent text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      onClick={() => onClose()}
                      aria-label={t('shuftiPro.closeAria')}
                      disabled={loading}
                    >
                      <i className="fas fa-times text-lg leading-none" aria-hidden />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 pb-3 sm:px-6">
            <div
              id={precautionsId}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5"
              role="region"
              aria-label={t('shuftiPro.beforeYouVerifyAria')}
            >
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <i className="fas fa-info-circle text-amber-600" aria-hidden />
                {t('shuftiPro.beforeYouStart')}
              </h3>
              <ul className="m-0 list-none space-y-2 p-0">
                {precautions.map((item, i) => (
                  <li key={i} className="flex gap-2 text-sm text-slate-700">
                    <span
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-amber-700 shadow-sm ring-1 ring-slate-200/80"
                      aria-hidden
                    >
                      <i className={`fas ${item.icon} text-sm`} />
                    </span>
                    <span className="min-w-0 leading-relaxed pt-0.5">{item.text}</span>
                  </li>
                ))}
              </ul>
              <p className="mb-0 mt-4 border-t border-slate-200/80 pt-3 text-xs leading-relaxed text-slate-500">
                <i className="fas fa-lock me-1.5 text-slate-400" aria-hidden />
                {t('shuftiPro.privacyFooter')}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-0 sm:px-6">
            <div className="flex gap-2 sm:flex-row sm:items-center sm:justify-end">
              <ShuftiProVerifyButton
                onClick={onStartVerification}
                loading={loading}
                className="btn btn-warning text-white shadow-sm w-full sm:w-auto"
                style={{
                  borderRadius: '10px',
                  padding: '12px 22px',
                  fontWeight: 600,
                  minHeight: '44px',
                }}
              >
                <>
                  <i className="fas fa-external-link-alt me-2" aria-hidden />
                  {t('shuftiPro.startVerification')}
                </>
              </ShuftiProVerifyButton>
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-400">
              {t('shuftiPro.footerConsent')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShuftiProVerificationPopup;
