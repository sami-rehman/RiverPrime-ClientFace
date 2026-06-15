import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import useSettings from '../hooks/useSettings';
import { getCompanyName, getCompanyLogo, COUNTRIES } from '../common/constants';
import { api, endpoints } from '../api';
import LanguageSwitcher from './LanguageSwitcher';
interface FormData {
  // Personal Information
  firstName: string;
  lastName: string;
  email: string;
  countryCode: string;
  phone: string;
  nationality: string;

  // Marketing
  marketingConsent: boolean;
  
  // Referral
  referralCode: string;
}


const Registration: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation('registration');
  const { settings, loading: settingsLoading } = useSettings();
  const [registrationPhase, setRegistrationPhase] = useState<'form' | 'otp'>('form');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
  /** Failed verify-email-OTP API calls; resend unlocks after 3 */
  const [otpFailedAttempts, setOtpFailedAttempts] = useState(0);
  const RESEND_AFTER_FAILED_ATTEMPTS = 3;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    firstName: '',
    lastName: '',
    email: '',
    countryCode: '962',
    phone: '',
    nationality: 'Jordan',
    marketingConsent: false,
    referralCode: '',
  });

  const [errors, setErrors] = useState<{[key: string]: string}>({});
  const [nationalitySearch, setNationalitySearch] = useState('');
  const [nationalityDropdownOpen, setNationalityDropdownOpen] = useState(false);
  const [nationalityHelpOpen, setNationalityHelpOpen] = useState(false);
  const nationalityDropdownRef = useRef<HTMLDivElement>(null);

  const [countryCodeSearch, setCountryCodeSearch] = useState('');
  const [countryCodeDropdownOpen, setCountryCodeDropdownOpen] = useState(false);
  const countryCodeDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns and help when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (nationalityDropdownRef.current && !nationalityDropdownRef.current.contains(event.target as Node)) {
        setNationalityDropdownOpen(false);
        setNationalityHelpOpen(false);
      }
      if (countryCodeDropdownRef.current && !countryCodeDropdownRef.current.contains(event.target as Node)) {
        setCountryCodeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Check for referral code in URL parameters
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const refCode = urlParams.get('ref');
    if (refCode) {
      setFormData(prev => ({ ...prev, referralCode: refCode }));
    }
  }, []);

  useEffect(() => {
    if (resendCooldownSeconds <= 0) return;
    const id = window.setTimeout(() => {
      setResendCooldownSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [resendCooldownSeconds]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };


  const validateStep = useCallback(
    (step: number): boolean => {
      const newErrors: { [key: string]: string } = {};

      if (step === 1) {
        if (!formData.firstName) newErrors.firstName = t('errors.firstName');
        if (!formData.lastName) newErrors.lastName = t('errors.lastName');
        if (!formData.email) newErrors.email = t('errors.email');
        if (!formData.countryCode) {
          newErrors.countryCode = t('errors.countryCode');
        } else {
          const cleanCode = formData.countryCode.replace('+', '');
          const isValidCode = COUNTRIES.some((c) => c.phoneCode.replace('+', '') === cleanCode);
          if (!isValidCode) {
            newErrors.countryCode = t('errors.countryCodeInvalid');
          }
        }
        if (!formData.phone) {
          newErrors.phone = t('errors.phone');
        } else {
          const digitsOnly = formData.phone.replace(/\D/g, '');
          if (digitsOnly.length < 6) {
            newErrors.phone = t('errors.phoneShort');
          } else if (digitsOnly.length > 15) {
            newErrors.phone = t('errors.phoneLong');
          }
        }
        if (!formData.nationality) newErrors.nationality = t('errors.nationality');
      }

      setErrors(newErrors);
      return Object.keys(newErrors).length === 0;
    },
    [formData, t],
  );

  const handleSubmit = async () => {
    if (validateStep(1)) {
      try {
        setIsSubmitting(true);

        const trimmedReferral = formData.referralCode.trim();
        const submissionData = {
          ...formData,
          phone: `+${formData.countryCode.replace('+', '')}${formData.phone}`,
          referralCode: trimmedReferral || undefined,
        };

        const response = await api.post(endpoints.register.individual(), submissionData);
        const payload = Array.isArray(response) ? response[0] : response;
        const succeeded =
          payload &&
          typeof payload === 'object' &&
          (payload as { success?: boolean }).success === true;

        if (succeeded) {
          setOtpCode('');
          setOtpError('');
          setResendCooldownSeconds(0);
          setOtpFailedAttempts(0);
          setRegistrationPhase('otp');
        } else {
          const err = payload as { error?: string; message?: string } | undefined;
          setErrors({
            submit: err?.error || err?.message || t('errors.submitFailed'),
          });
        }
      } catch (error) {
        console.error('Registration error:', error);
        const msg =
          error instanceof Error && error.message.trim()
            ? error.message.trim()
            : t('errors.network');
        setErrors({ submit: msg });
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtpCode(v);
    setOtpError('');
  };

  const mapVerifyEmailError = async (
    response: Response | unknown,
    translate: TFunction<'registration', undefined>,
  ): Promise<string> => {
    let parsed: unknown;
    let status: number;
    if (response instanceof Response) {
      status = response.status;
      try {
        parsed = await response.json();
      } catch {
        parsed = undefined;
      }
    } else {
      parsed = response;
      status =
        Array.isArray(parsed) && typeof parsed[1] === 'number' ? (parsed[1] as number) : 0;
    }
    const msg = (
      (parsed as { message?: string; error?: string }).message ??
      (parsed as { message?: string; error?: string }).error ??
      ''
    ).trim();

    if (status === 404) {
      return translate('errors.verifyNotFound');
    }
    if (status === 429) {
      return msg || translate('errors.verifyTooMany');
    }
    if (status === 400) {
      return msg || translate('errors.verifyFailed');
    }
    return msg || translate('errors.verifyFailed');
  };

  const handleVerifyOtp = async () => {
    const code = otpCode.replace(/\D/g, '');
    if (code.length !== 6) {
      setOtpError(t('errors.otpSixDigits'));
      return;
    }
    const email = formData.email.trim();
    if (!email) {
      setOtpError(t('errors.otpEmailMissing'));
      return;
    }

    try {
      setIsVerifyingOtp(true);
      setOtpError('');
      const response = await api.post(endpoints.verification.verifyEmailOtp(), { email, code });

      if (response.success) {
        navigate(`/registration-success?email=${encodeURIComponent(email)}`);
        return;
      }

      setOtpFailedAttempts((n) => n + 1);
      setOtpError(await mapVerifyEmailError(response, t));
    } catch (error) {
      console.error('Verify email OTP error:', error);
      setOtpFailedAttempts((n) => n + 1);
      setOtpError(
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : t('errors.network'),
      );
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    const email = formData.email.trim();
    if (
      !email ||
      resendCooldownSeconds > 0 ||
      isResending ||
      otpFailedAttempts < RESEND_AFTER_FAILED_ATTEMPTS
    ) {
      return;
    }

    try {
      setIsResending(true);
      setOtpError('');
      const response = await api.post(endpoints.verification.sendEmailOtp(), { email });

      if (response.success) {
        setOtpError('');
        setOtpFailedAttempts(0);
        return;
      }

      const apiMsg = (response as { message?: string; error?: string }).message ?? (response as { message?: string; error?: string }).error ?? '';
      if (response.status === 429) {
        setResendCooldownSeconds(3);
        setOtpError(t('errors.resendTooMany'));
        return;
      }
      setOtpError(apiMsg || t('errors.resendFailed'));
    } catch (error) {
      console.error('Resend email OTP error:', error);
      setOtpError(
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : t('errors.network'),
      );
    } finally {
      setIsResending(false);
    }
  };

  const renderPersonalInfo = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
        <div>
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-user shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.firstName')} <span className="text-red-500">*</span>
            </span>
          </label>
          <div>
            <input
              type="text"
              className={`w-full rounded-lg border px-4 py-2 transition-colors focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                errors.firstName ? 'border-red-500' : 'border-gray-300'
              } ${formData.firstName ? 'bg-white' : ''}`}
              name="firstName"
              value={formData.firstName}
              onChange={handleInputChange}
              placeholder={t('placeholders.firstName')}
            />
            {errors.firstName && (
              <div className="mt-1 flex items-center text-sm text-red-600">
                <i className="fas fa-exclamation-circle me-1"></i>
                {errors.firstName}
              </div>
            )}
          </div>
        </div>
        <div>
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-user shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.lastName')} <span className="text-red-500">*</span>
            </span>
          </label>
          <div>
            <input
              type="text"
              className={`w-full rounded-lg border px-4 py-2 transition-colors focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                errors.lastName ? 'border-red-500' : 'border-gray-300'
              } ${formData.lastName ? 'bg-white' : ''}`}
              name="lastName"
              value={formData.lastName}
              onChange={handleInputChange}
              placeholder={t('placeholders.lastName')}
            />
            {errors.lastName && (
              <div className="mt-1 flex items-center text-sm text-red-600">
                <i className="fas fa-exclamation-circle me-1"></i>
                {errors.lastName}
              </div>
            )}
          </div>
        </div>
        <div ref={nationalityDropdownRef} className="relative">
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-flag shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.nationality')} <span className="text-red-500">*</span>
            </span>
          </label>
          <div className="relative flex items-stretch gap-0">
            <div
              className={`flex min-w-0 flex-1 cursor-pointer items-center justify-between rounded-s-lg border border-e-0 px-3 py-2 transition-colors ${
                errors.nationality ? 'border-red-500' : 'border-gray-300'
              } ${formData.nationality ? 'bg-white' : 'bg-gray-50'}`}
              onClick={() => setNationalityDropdownOpen(!nationalityDropdownOpen)}
            >
              <span
                dir={formData.nationality ? 'ltr' : 'rtl'}
                className={`block min-w-0 flex-1 truncate ${formData.nationality ? 'text-start text-gray-900' : 'text-start text-gray-500'}`}
              >
                {formData.nationality || t('placeholders.selectNationality')}
              </span>
              <i
                className={`fas fa-chevron-down ms-2 flex-shrink-0 text-gray-600 transition-transform ${nationalityDropdownOpen ? 'rotate-180' : ''}`}
              ></i>
            </div>
            <div className="relative flex-shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setNationalityHelpOpen(!nationalityHelpOpen);
                }}
                className={`flex h-full min-h-[42px] items-center justify-center rounded-e-lg border bg-gray-100 px-3 text-blue-600 transition-colors hover:bg-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:ring-offset-1 ${errors.nationality ? 'border-red-500' : 'border-gray-300'}`}
                title={t('nationalityHelpText')}
                aria-label={t('nationalityHelpTitle')}
              >
                <span className="text-lg font-semibold">?</span>
              </button>
              {nationalityHelpOpen && (
                <div className="absolute end-0 top-full z-[60] mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700 shadow-lg">
                  <span>{t('nationalityHelpText')}</span>
                </div>
              )}
            </div>
          </div>

          {nationalityDropdownOpen && (
            <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl">
              <div className="border-b border-gray-100 bg-gray-50 p-2">
                <div className="relative">
                  <i className="fas fa-search absolute start-3 top-1/2 -translate-y-1/2 text-sm text-gray-400"></i>
                  <input
                    type="text"
                    className="w-full rounded-md border border-gray-300 py-1.5 ps-9 pe-4 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    placeholder={t('placeholders.searchNationality')}
                    value={nationalitySearch}
                    onChange={(e) => setNationalitySearch(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>
              <div className="max-h-60 overflow-y-auto">
                {COUNTRIES.filter((c) => c.country.toLowerCase().includes(nationalitySearch.toLowerCase())).length >
                0 ? (
                  COUNTRIES.filter((c) => c.country.toLowerCase().includes(nationalitySearch.toLowerCase())).map(
                    (country) => (
                      <div
                        key={country.country}
                        className={`cursor-pointer px-4 py-2 text-sm transition-colors hover:bg-blue-50 ${
                          formData.nationality === country.country
                            ? 'bg-blue-100 font-medium text-blue-700'
                            : 'text-gray-700'
                        }`}
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, nationality: country.country }));
                          setNationalityDropdownOpen(false);
                          setNationalitySearch('');
                        }}
                      >
                        {country.country}
                      </div>
                    ),
                  )
                ) : (
                  <div className="px-4 py-3 text-center text-sm italic text-gray-500">{t('searchNoResults')}</div>
                )}
              </div>
            </div>
          )}
          {errors.nationality && (
            <div className="mt-1 flex items-center text-sm text-red-600">
              <i className="fas fa-exclamation-circle me-1"></i>
              {errors.nationality}
            </div>
          )}
        </div>
        <div>
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-envelope shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.email')} <span className="text-red-500">*</span>
            </span>
          </label>
          <div>
            <input
              type="email"
              dir="ltr"
              autoComplete="email"
              className={`w-full rounded-lg border px-4 py-2 text-start transition-colors focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                errors.email ? 'border-red-500' : 'border-gray-300'
              } ${formData.email ? 'bg-white' : ''}`}
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder={t('placeholders.email')}
            />
            {errors.email && (
              <div className="mt-1 flex items-center text-sm text-red-600">
                <i className="fas fa-exclamation-circle me-1"></i>
                {errors.email}
              </div>
            )}
          </div>
        </div>
        <div>
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i
              className="fas fa-phone shrink-0 text-blue-600 rtl:-scale-x-100"
              aria-hidden
            ></i>
            <span>
              {t('labels.phone')} <span className="text-red-500">*</span>
            </span>
          </label>
          <div className="flex flex-col gap-2">
            <div dir="ltr" className="flex flex-row gap-2">
              <div ref={countryCodeDropdownRef} className="relative">
                <div
                  className={`flex min-w-[75px] cursor-pointer items-center justify-between rounded-lg border px-1.5 py-2 transition-colors ${
                    errors.countryCode ? 'border-red-500' : 'border-gray-300'
                  } ${formData.countryCode ? 'bg-white' : 'bg-gray-50'}`}
                  onClick={() => setCountryCodeDropdownOpen(!countryCodeDropdownOpen)}
                >
                  <span
                    dir="ltr"
                    className={`text-start ${formData.countryCode ? 'text-gray-900' : 'text-gray-500'}`}
                  >
                    {formData.countryCode ? `+${formData.countryCode.replace('+', '')}` : t('placeholders.selectCode')}
                  </span>
                  <i
                    className={`fas fa-chevron-down text-xs transition-transform ${countryCodeDropdownOpen ? 'rotate-180' : ''}`}
                  ></i>
                </div>

                {countryCodeDropdownOpen && (
                  <div className="absolute bottom-full z-50 mb-1 min-w-[200px] overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl">
                    <div className="border-b border-gray-100 bg-gray-50 p-2">
                      <div className="relative">
                        <i className="fas fa-search absolute start-3 top-1/2 -translate-y-1/2 text-sm text-gray-400"></i>
                        <input
                          type="text"
                          className="w-full rounded-md border border-gray-300 py-1.5 ps-9 pe-4 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          placeholder={t('placeholders.searchCountryCode')}
                          value={countryCodeSearch}
                          onChange={(e) => setCountryCodeSearch(e.target.value)}
                          autoFocus
                        />
                      </div>
                    </div>
                    <div className="max-h-60 overflow-y-auto">
                      {[...COUNTRIES.filter((c) => c.phoneCode === '+962'), ...COUNTRIES.filter((c) => c.phoneCode !== '+962')]
                        .filter(
                          (c) =>
                            c.country.toLowerCase().includes(countryCodeSearch.toLowerCase()) ||
                            c.phoneCode.includes(countryCodeSearch),
                        ).length > 0 ? (
                        [...COUNTRIES.filter((c) => c.phoneCode === '+962'), ...COUNTRIES.filter((c) => c.phoneCode !== '+962')]
                          .filter(
                            (c) =>
                              c.country.toLowerCase().includes(countryCodeSearch.toLowerCase()) ||
                              c.phoneCode.includes(countryCodeSearch),
                          )
                          .map((country) => (
                            <div
                              key={`${country.country}-${country.phoneCode}`}
                              className={`cursor-pointer px-4 py-2 text-sm transition-colors hover:bg-blue-50 ${
                                formData.countryCode.replace('+', '') === country.phoneCode.replace('+', '')
                                  ? 'bg-blue-100 font-medium text-blue-700'
                                  : 'text-gray-700'
                              }`}
                              onClick={() => {
                                setFormData((prev) => ({
                                  ...prev,
                                  countryCode: country.phoneCode.replace('+', ''),
                                  nationality: country.country,
                                }));
                                setCountryCodeDropdownOpen(false);
                                setCountryCodeSearch('');
                              }}
                            >
                              {country.country} ({country.phoneCode})
                            </div>
                          ))
                      ) : (
                        <div className="px-4 py-3 text-center text-sm italic text-gray-500">{t('searchNoResults')}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <input
                type="tel"
                dir="ltr"
                autoComplete="tel-national"
                className={`flex-1 rounded-lg border px-4 py-2 text-start transition-colors focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                  errors.phone ? 'border-red-500' : 'border-gray-300'
                } ${formData.phone ? 'bg-white' : ''}`}
                name="phone"
                value={formData.phone}
                onChange={handleInputChange}
                placeholder={t('placeholders.phone')}
              />
            </div>
            {(errors.phone || errors.countryCode) && (
              <div className="mt-1 flex items-center text-sm text-red-600">
                <i className="fas fa-exclamation-circle me-1"></i>
                {errors.phone || errors.countryCode}
              </div>
            )}
          </div>
        </div>
        <div>
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-tag shrink-0 text-blue-600" aria-hidden></i>
            <span>{t('labels.referralCode')}</span>
          </label>
          <input
            type="text"
            dir="ltr"
            className={`w-full rounded-lg border border-gray-300 px-4 py-2 text-start transition-colors focus:outline-none focus:ring-1 focus:ring-blue-500 ${formData.referralCode ? 'bg-white' : ''}`}
            name="referralCode"
            value={formData.referralCode}
            onChange={handleInputChange}
            placeholder={t('placeholders.referralCode')}
            autoComplete="off"
          />
        </div>
      </div>
    </div>
  );

  // Update document title and favicon
  useEffect(() => {
    if (settings) {
      if (settings.general?.siteTitle) {
        document.title = t('documentTitle', { site: settings.general.siteTitle });
      }

      if (settings.general?.faviconUrl) {
        updateFavicon(settings.general.faviconUrl);
      }
    }
  }, [settings, t]);

  const updateFavicon = (faviconUrl: string) => {
    try {
      // Convert relative URL to absolute if needed
      let fullFaviconUrl = faviconUrl;
      if (faviconUrl && !faviconUrl.startsWith('http')) {
        const backendUrl = settings?.general?.backendUrl || `${window.location.protocol}//${window.location.hostname}:5000`;
        if (faviconUrl.startsWith('/')) {
          fullFaviconUrl = `${backendUrl}${faviconUrl}`;
        } else {
          fullFaviconUrl = `${backendUrl}/${faviconUrl}`;
        }
      }

      // Remove existing favicon
      const existingFavicon = document.querySelector('link[rel="icon"]') || 
                              document.querySelector('link[rel="shortcut icon"]');
      if (existingFavicon) {
        existingFavicon.remove();
      }

      // Add new favicon
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/x-icon';
      link.href = fullFaviconUrl;
      document.head.appendChild(link);
    } catch (err) {
      console.error('Error updating favicon:', err);
    }
  };


  if (settingsLoading) {
    return (
      <div className="relative min-h-screen w-full bg-gray-50 py-1 flex items-center justify-center px-4">
        <div className="fixed end-4 top-4 z-50">
          <LanguageSwitcher />
        </div>
        <div className="w-full max-w-4xl">
          <div className="rounded-lg bg-white px-6 py-3 shadow-lg">
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <i className="fas fa-spinner fa-spin fa-3x fa-fw text-blue-600"></i>
              <p className="mt-4 text-gray-600">{t('loading')}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-gray-50 py-1 flex items-center justify-center px-4">
      <div className="fixed end-4 top-4 z-50">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-4xl">
        <div className="bg-white rounded-lg shadow-lg px-6 py-3">
              <div className="text-center mb-0">
                {settings?.general?.logoUrl && (
                  <div className="mb-4">
                    <img
                          src={getCompanyLogo(settings)}
                          alt={getCompanyName(settings)}
                          className="max-h-14 max-w-xs mx-auto object-contain"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.src = '/static/img/logo.png';
                          }}
                        />
                  </div>
                )}
                <h2 className="mb-0 text-2xl font-bold text-gray-900">
                  {registrationPhase === 'otp' ? t('pageTitleOtp') : t('pageTitle')}
                </h2>
                <p className="text-gray-600">
                  {registrationPhase === 'otp'
                    ? t('subtitleOtp')
                    : t('subtitle', { company: getCompanyName(settings) })}
                </p>
              </div>

              {/* Referral Banner */}
              {registrationPhase === 'form' && formData.referralCode.trim() && (
                <div className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4">
                  <div className="flex items-center gap-4">
                    <i className="fas fa-user-friends flex-shrink-0 text-2xl text-green-600"></i>
                    <div className="flex-1">
                      <h6 className="mb-1 font-semibold text-green-900">
                        <i className="fas fa-gift me-2"></i>
                        {t('referral.bannerTitle')}
                      </h6>
                      <p className="mb-1 text-green-800">
                        {formData.referralCode.trim().startsWith('IB')
                          ? t('referral.referredByIb')
                          : t('referral.referredBySales')}{' '}
                        <strong>{formData.referralCode.trim()}</strong>
                      </p>
                      <small className="text-green-700">
                        {formData.referralCode.trim().startsWith('IB')
                          ? t('referral.assignedIb')
                          : t('referral.assignedRep')}
                      </small>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-lg border border-gray-200 px-6 py-3 mt-0">
                <div className="transition-opacity duration-150 opacity-100">
                  {registrationPhase === 'otp' ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleVerifyOtp();
                      }}
                      className="max-w-md mx-auto py-4"
                    >
                      <div className="mb-6 text-center">
                        <i className="fas fa-envelope-open-text mb-3 text-3xl text-blue-600"></i>
                        <p className="text-sm text-gray-700 sm:text-base">
                          {t('otp.sentLine1')}{' '}
                          <span className="break-all font-medium text-gray-900">{formData.email.trim()}</span>.{' '}
                          {t('otp.sentLine2')}
                        </p>
                      </div>

                      <label className="mb-2 block text-center text-sm font-medium text-gray-700">
                        {t('otp.codeLabel')}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otpCode}
                        onChange={handleOtpChange}
                        placeholder={t('otp.placeholder')}
                        dir="ltr"
                        className="w-full rounded-lg border border-gray-300 px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] focus:outline-none focus:ring-2 focus:ring-blue-500"
                        aria-invalid={!!otpError}
                      />

                      {otpError && (
                        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
                          <i className="fas fa-exclamation-circle me-2"></i>
                          {otpError}
                        </div>
                      )}

                      {otpFailedAttempts < RESEND_AFTER_FAILED_ATTEMPTS && (
                        <p className="mt-4 text-center text-xs text-gray-500">
                          {t('otp.resendUnlock', {
                            count: RESEND_AFTER_FAILED_ATTEMPTS,
                            current: otpFailedAttempts,
                          })}
                        </p>
                      )}

                      <div className="mt-6 flex w-full flex-col gap-3 sm:flex-row sm:flex-row-reverse sm:items-center sm:justify-between">
                        <button
                          type="submit"
                          disabled={isVerifyingOtp || otpCode.replace(/\D/g, '').length !== 6}
                          className="inline-flex w-full items-center justify-center rounded-lg border-2 border-green-600 bg-green-600 px-6 py-2.5 font-medium text-white transition-colors duration-200 hover:border-green-700 hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                        >
                          {isVerifyingOtp ? (
                            <>
                              <i className="fas fa-spinner fa-spin me-2"></i>
                              {t('otp.verifying')}
                            </>
                          ) : (
                            <>
                              <i className="fas fa-check me-2"></i>
                              {t('otp.verify')}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={
                            otpFailedAttempts < RESEND_AFTER_FAILED_ATTEMPTS ||
                            resendCooldownSeconds > 0 ||
                            isResending
                          }
                          title={
                            otpFailedAttempts < RESEND_AFTER_FAILED_ATTEMPTS
                              ? t('otp.resendTitle', { count: RESEND_AFTER_FAILED_ATTEMPTS })
                              : undefined
                          }
                          className="inline-flex w-full items-center justify-center rounded-lg border-2 border-gray-300 bg-white px-6 py-2.5 font-medium text-gray-800 transition-colors duration-200 hover:border-gray-400 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-gray-300 disabled:hover:bg-white sm:w-auto"
                        >
                          {isResending ? (
                            <>
                              <i className="fas fa-spinner fa-spin me-2"></i>
                              {t('otp.sending')}
                            </>
                          ) : resendCooldownSeconds > 0 ? (
                            t('otp.resendIn', { seconds: resendCooldownSeconds })
                          ) : (
                            <>
                              <i className="fas fa-redo me-2"></i>
                              {t('otp.resend')}
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>
                      <div data-step="1">
                        <div className="text-center">
                          <i className="fas fa-user text-2xl text-blue-600"></i>
                          <h3 className="text-xl font-bold text-gray-900">{t('personalInfoTitle')}</h3>
                          <p className="text-gray-600">
                            {t('personalInfoSubtitle', { company: getCompanyName(settings) })}
                          </p>
                        </div>
                        <div>
                          {renderPersonalInfo()}
                        </div>
                      </div>

                      {errors.submit && (
                        <div className="mb-2 flex-shrink-0 rounded-lg border border-red-200 bg-red-50 p-2" role="alert">
                          <i className="fas fa-exclamation-triangle me-2 text-red-600"></i>
                          <span className="text-sm text-red-800">{errors.submit}</span>
                        </div>
                      )}

                      <div className="mt-2 flex-shrink-0 border-t border-gray-200 pt-2">
                        <div className="flex justify-end rtl:justify-start">
                          <button
                            type="submit"
                            className="rounded-lg border-0 bg-green-600 px-6 py-2 font-medium text-white transition-colors duration-200 hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={isSubmitting}
                          >
                            {isSubmitting ? (
                              <>
                                <i className="fas fa-spinner fa-spin me-2"></i>
                                {t('creatingAccount')}
                              </>
                            ) : (
                              <>
                                <i className="fas fa-check me-2"></i>
                                {t('completeRegistration')}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
      </div>
    </div>
  );
};

export default Registration;
