import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useSettings from '../hooks/useSettings';
import { api } from '../api';

export default function EmailVerification() {
  const { t } = useTranslation('portal');
  const [searchParams] = useSearchParams();
  const { settings } = useSettings();
  const [verificationState, setVerificationState] = useState<'loading' | 'success' | 'error' | 'expired'>('loading');
  const [message, setMessage] = useState('');

  const token = searchParams.get('token');

  useEffect(() => {
    if (!token) {
      setVerificationState('error');
      setMessage(t('emailVerification.errors.noToken'));
      return;
    }

    verifyEmail();
  }, [token]);

  const verifyEmail = async () => {
    try {
      setVerificationState('loading');
      
      const response = await api.post(`verify-email`, {
        token,
      });

      if (response.success) {
        setVerificationState('success');
        setMessage(response.message || t('emailVerification.errors.successDefault'));
      } else {
        if (response.error?.includes('expired')) {
          setVerificationState('expired');
          setMessage(response.error || t('emailVerification.errors.expiredDefault'));
        } else {
          setVerificationState('error');
          setMessage(response.error || t('emailVerification.errors.verifyFailed'));
        }
      }
    } catch (error) {
      console.error('Email verification error:', error);
      setVerificationState('error');
      setMessage(t('emailVerification.errors.network'));
    }
  };

  const handleResendVerification = async () => {
    try {
      alert(t('emailVerification.errors.contactResend'));
    } catch (error) {
      console.error('Failed to resend verification:', error);
    }
  };

  const renderContent = () => {
    switch (verificationState) {
      case 'loading':
        return (
          <div className="text-center">
            <div className="inline-block w-12 h-12 mb-3 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" role="status">
              <span className="sr-only">{t('emailVerification.loadingAria')}</span>
            </div>
            <h3 className="mb-3 text-xl font-semibold">{t('emailVerification.verifyingTitle')}</h3>
            <p className="text-gray-500">{t('emailVerification.verifyingBody')}</p>
          </div>
        );

      case 'success':
        return (
          <div className="text-center">
            <div className="mb-4">
              <div className="rounded-full bg-green-500 inline-flex items-center justify-center w-20 h-20">
                <i className="fas fa-check text-white text-3xl"></i>
              </div>
            </div>
            <h3 className="text-green-600 mb-3 text-xl font-semibold">{t('emailVerification.successTitle')}</h3>
            <p className="text-gray-500 mb-4">{message}</p>
            <p className="mb-4 text-gray-600">{t('emailVerification.successFollowUp')}</p>
            <button
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-lg font-medium"
              onClick={() => {
                // Redirect to client portal login
                const clientPortalUrl = settings?.general?.clientPortalUrl || `${window.location.protocol}//${window.location.hostname}:8081`;
                window.location.href = `${clientPortalUrl}/login`;
              }}
            >
              <i className="fas fa-sign-in-alt mr-2"></i>
              {t('emailVerification.continueToLogin')}
            </button>
          </div>
        );

      case 'expired':
        return (
          <div className="text-center">
            <div className="mb-4">
              <div className="rounded-full bg-yellow-500 inline-flex items-center justify-center w-20 h-20">
                <i className="fas fa-clock text-white text-3xl"></i>
              </div>
            </div>
            <h3 className="text-yellow-600 mb-3 text-xl font-semibold">{t('emailVerification.expiredTitle')}</h3>
            <p className="text-gray-500 mb-4">{message}</p>
            <p className="mb-4 text-gray-600">{t('emailVerification.expiredBody')}</p>
            <div className="flex gap-3 justify-center">
              <button
                className="px-4 py-2 border-2 border-blue-600 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors font-medium"
                onClick={handleResendVerification}
              >
                <i className="fas fa-envelope mr-2"></i>
                {t('emailVerification.requestNewLink')}
              </button>
              <button
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors font-medium"
                onClick={() => {
                  // Redirect to client portal login
                  const clientPortalUrl = settings?.general?.clientPortalUrl || `${window.location.protocol}//${window.location.hostname}:8081`;
                  window.location.href = `${clientPortalUrl}/login`;
                }}
              >
                <i className="fas fa-sign-in-alt mr-2"></i>
                {t('emailVerification.backToLogin')}
              </button>
            </div>
          </div>
        );

      case 'error':
      default:
        return (
          <div className="text-center">
            <div className="mb-4">
              <div className="rounded-full bg-red-500 inline-flex items-center justify-center w-20 h-20">
                <i className="fas fa-times text-white text-3xl"></i>
              </div>
            </div>
            <h3 className="text-red-600 mb-3 text-xl font-semibold">{t('emailVerification.failedTitle')}</h3>
            <p className="text-gray-500 mb-4">{message}</p>
            <p className="mb-4 text-gray-600">{t('emailVerification.failedBody')}</p>
            <div className="flex gap-3 justify-center">
              <button
                className="px-4 py-2 border-2 border-blue-600 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors font-medium"
                onClick={handleResendVerification}
              >
                <i className="fas fa-envelope mr-2"></i>
                {t('emailVerification.requestNewLink')}
              </button>
              <button
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors font-medium"
                onClick={() => {
                  const clientPortalUrl = settings?.general?.clientPortalUrl || `${window.location.protocol}//${window.location.hostname}:8081`;
                  window.location.href = `${clientPortalUrl}/login`;
                }}
              >
                <i className="fas fa-sign-in-alt mr-2"></i>
                {t('emailVerification.backToLogin')}
              </button>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="container mx-auto px-4">
        <div className="flex justify-center">
          <div className="w-full max-w-md lg:max-w-lg">
            <div className="bg-white shadow-xl rounded-lg border-0">
              <div className="p-8">
                <div className="text-center mb-6">
                  <img 
                    src={settings?.general?.logoUrl || "/static/img/logo_blue.svg"} 
                    alt={settings?.general?.companyName || "Forex CRM"} 
                    className="h-[60px] w-auto mx-auto"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "/static/img/logo_blue.svg";
                    }}
                  />
                  <h2 className="mt-3 mb-0 text-2xl font-bold">{t('emailVerification.pageTitle')}</h2>
                </div>
                {renderContent()}
              </div>
              <div className="text-center pb-1">
              <p className="text-gray-500 text-sm">
                {t('emailVerification.needHelp')}{' '}
                <a href={`mailto:${settings?.notifications?.supportTeamEmail || 'support@riverprime.eu'}`} className="text-blue-600 hover:underline">
                  {settings?.notifications?.supportTeamEmail || 'support@riverprime.eu'}
                </a>
              </p>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};