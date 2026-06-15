import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useSettings from '../hooks/useSettings';
import { getCompanyName, getCompanyLogo } from '../common/constants';

const LOGIN_REDIRECT_MS = 60_000;

function redirectToLoginPage() {
  window.location.replace('/login');
}

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export default function RegistrationSuccess() {
  const { t } = useTranslation('portal');
  const [searchParams] = useSearchParams();
  const { settings } = useSettings();
  const [email, setEmail] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(() => Math.ceil(LOGIN_REDIRECT_MS / 1000));
  const countdownIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    // Get email from URL parameters
    const emailParam = searchParams.get('email');
    if (emailParam) {
      setEmail(emailParam);
    }
  }, [searchParams]);

  const goToLogin = () => {
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    redirectToLoginPage();
  };

  useEffect(() => {
    const deadline = Date.now() + LOGIN_REDIRECT_MS;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        if (countdownIntervalRef.current !== null) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        redirectToLoginPage();
      }
    };
    tick();
    countdownIntervalRef.current = window.setInterval(tick, 1000);
    return () => {
      if (countdownIntervalRef.current !== null) {
        window.clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    };
  }, []);

  const handleResendEmail = async () => {
    alert(t('registrationSuccess.resendAlert'));
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-4xl">
        <div className="bg-white rounded-lg shadow-xl border-0">
          <div className="px-4 py-2">

                <div className="mb-4 flex h-16 items-center justify-center">
                  {settings?.general?.logoUrl ? (
                    <img
                      src={getCompanyLogo(settings)}
                      alt={getCompanyName(settings)}
                      className="max-h-14 max-w-xs object-contain"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.src = '/static/img/logo.png';
                      }}
                    />
                  ) : null}
                </div>



                <div className="text-center">
                  <h2 className="text-green-600 mb-2 text-2xl font-bold">{t('registrationSuccess.title')}</h2>

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-left">
                    <div className="flex items-start">
                      <i className="fas fa-envelope text-2xl text-blue-500 mr-3 mt-1"></i>
                      <div>
                        <h5 className="font-semibold mb-2 text-blue-900">
                          <i className="fas fa-exclamation-circle mr-2"></i>
                          {t('registrationSuccess.bannerTitle')}
                        </h5>
                        <span className="mb-2 text-gray-700">
                          {t('registrationSuccess.sentPrefix')}
                        </span>
                        <span className="mb-2 ml-2">
                          <strong className="text-blue-600">{email || t('registrationSuccess.emailFallback')}</strong>
                        </span>
                        <p className="mb-0 text-gray-700">
                          {t('registrationSuccess.inboxHint')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-lg p-4 mb-3">
                    <h5 className="mb-2 font-semibold text-lg">
                      <i className="fas fa-list-check mr-2 text-blue-600"></i>
                      {t('registrationSuccess.whatNextTitle')}
                    </h5>
                    <p className="text-left text-sm text-gray-600 mb-3">
                      {t('registrationSuccess.whatNextLead')}
                    </p>
                    <div className="text-left space-y-2">
                      <div className="flex items-start">
                        <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold mr-3 mt-1 flex-shrink-0">1</span>
                        <div>
                          <strong className="block">{t('registrationSuccess.checkEmailTitle')}</strong>
                          <small className="text-gray-600">{t('registrationSuccess.checkEmailHint')}</small>
                        </div>
                      </div>
                      <div className="flex items-start">
                        <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold mr-3 mt-1 flex-shrink-0">2</span>
                        <div>
                          <strong className="block">{t('registrationSuccess.setupCredentialsTitle')}</strong>
                          <small className="text-gray-600">{t('registrationSuccess.setupCredentialsHint')}</small>
                        </div>
                      </div>
                      <div className="flex items-start">
                        <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold mr-3 mt-1 flex-shrink-0">4</span>
                        <div>
                          <strong className="block">{t('registrationSuccess.completeKycTitle')}</strong>
                          <small className="text-gray-600">{t('registrationSuccess.completeKycHint')}</small>
                        </div>
                      </div>
                      <div className="flex items-start">
                        <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold mr-3 mt-1 flex-shrink-0">3</span>
                        <div>
                          <strong className="block">{t('registrationSuccess.legalAgreementsTitle')}</strong>
                          <small className="text-gray-600">{t('registrationSuccess.legalAgreementsHint')}</small>
                        </div>
                      </div>
                    </div>
                  </div>

                  <p
                    className="text-gray-600 text-sm mb-3"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    {t('registrationSuccess.redirectPrefix')}{' '}
                    <span className="font-mono font-semibold text-blue-700 tabular-nums text-base">
                      {formatCountdown(secondsLeft)}
                    </span>
                    .
                  </p>

                  <div className="grid gap-2 mt-3">
                    <button
                      type="button"
                      className="w-full px-3 py-2 border-0 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors duration-200 font-medium"
                      onClick={goToLogin}
                    >
                      <i className="fas fa-sign-in-alt mr-2"></i>
                      {t('registrationSuccess.navigateLogin')}
                    </button>
                    <button
                      type="button"
                      className="w-full px-4 py-2 border-2 border-blue-600 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition-colors duration-200 font-medium"
                      onClick={handleResendEmail}
                    >
                      <i className="fas fa-envelope mr-2"></i>
                      {t('registrationSuccess.contactSupportEmail')}
                    </button>
                  </div>
                </div>
                <div className="text-center mt-4">
                  <p className="text-gray-600 text-sm">
                    {t('registrationSuccess.needHelp')}{' '}
                    <a href={`mailto:${settings?.notifications?.supportTeamEmail}`} className="text-blue-600 hover:underline">
                      {settings?.notifications?.supportTeamEmail || 'support@riverprime.eu'}
                    </a>
                  </p>
                </div>
          </div>
        </div>
      </div>
    </div>
  );
}
