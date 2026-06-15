import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import useSettings from '../hooks/useSettings';
import { getCompanyName, getCompanyLogo, COUNTRIES } from '../common/constants';
import { api, endpoints } from '../api';
import LanguageSwitcher from './LanguageSwitcher';

interface CorporateFormData {
  companyName: string;
  businessRegistrationNumber: string;
  email: string;
  countryCode: string;
  phone: string;
  dateOfIncorporation: string;
  countryOfIncorporation: string;
  registeredAddress: string;
  marketingConsent: boolean;
  referralCode: string;
}

/** Parses "Please wait 47s before..." style messages for resend cooldown */
function parseWaitSecondsFromMessage(message: string): number | null {
  const m = message.match(/(\d+)\s*s(?:ec(?:ond)?s?)?\b/i);
  return m ? parseInt(m[1], 10) : null;
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

const CorporateRegistration: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation('corporateRegistration');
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

  const [formData, setFormData] = useState<CorporateFormData>({
    companyName: '',
    businessRegistrationNumber: '',
    email: '',
    countryCode: '962',
    phone: '',
    dateOfIncorporation: '',
    countryOfIncorporation: 'Jordan',
    registeredAddress: '',
    marketingConsent: false,
    referralCode: '',
  });

  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [countryOfIncorporationSearch, setCountryOfIncorporationSearch] = useState('');
  const [countryOfIncorporationDropdownOpen, setCountryOfIncorporationDropdownOpen] = useState(false);
  const countryOfIncorporationDropdownRef = useRef<HTMLDivElement>(null);

  const [countryCodeSearch, setCountryCodeSearch] = useState('');
  const [countryCodeDropdownOpen, setCountryCodeDropdownOpen] = useState(false);
  const countryCodeDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (countryOfIncorporationDropdownRef.current && !countryOfIncorporationDropdownRef.current.contains(event.target as Node)) {
        setCountryOfIncorporationDropdownOpen(false);
      }
      if (countryCodeDropdownRef.current && !countryCodeDropdownRef.current.contains(event.target as Node)) {
        setCountryCodeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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


  const validateForm = useCallback((): boolean => {
    const newErrors: { [key: string]: string } = {};
    if (!formData.companyName) newErrors.companyName = t('errors.companyName');
    if (!formData.businessRegistrationNumber)
      newErrors.businessRegistrationNumber = t('errors.businessRegistrationNumber');
    if (!formData.dateOfIncorporation) newErrors.dateOfIncorporation = t('errors.dateOfIncorporation');
    if (!formData.countryOfIncorporation) newErrors.countryOfIncorporation = t('errors.countryOfIncorporation');
    if (!formData.registeredAddress) newErrors.registeredAddress = t('errors.registeredAddress');
    if (!formData.email) newErrors.email = t('errors.email');
    if (formData.email && !isValidEmail(formData.email)) newErrors.email = t('errors.emailInvalid');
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
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [formData, t]);

  const handleSubmit = async () => {
    if (validateForm()) {
      try {
        setIsSubmitting(true);

        // Map frontend field names to API field names
        const fullPhone = `+${formData.countryCode.replace('+', '')}${formData.phone}`;
        const trimmedReferral = formData.referralCode.trim();

        // Prepare submission data with all agreements marked as accepted
        const apiPayload = {
          companyName: formData.companyName,
          businessRegistrationNumber: formData.businessRegistrationNumber,
          email: formData.email,
          phone: fullPhone,
          dateOfIncorporation: formData.dateOfIncorporation,
          countryOfIncorporation: formData.countryOfIncorporation,
          registeredAddress: formData.registeredAddress,
          client_type: 'corporate',
          registration_type: 'Live Registration',
          status: 'new',
          marketingConsent: formData.marketingConsent,
          ...(trimmedReferral ? { referralCode: trimmedReferral } : {}),
        };

        const response = await api.post(endpoints.register.corporate(), apiPayload);
        // `api.post` returns parsed JSON only (not a fetch Response). Register API returns [payload, status].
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
        console.error('Corporate registration error:', error);
        const msg =
          error instanceof Error && error.message.trim()
            ? error.message.trim()
            : (error as { message?: string; error?: string }).message ??
              (error as { message?: string; error?: string }).error ??
              t('errors.submitFailed');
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

  const mapVerifyEmailError = async (response: Response | unknown): Promise<string> => {
    let parsed: unknown;
    if (response instanceof Response) {
      try {
        parsed = await response.json();
      } catch {
        parsed = undefined;
      }
    } else {
      parsed = response;
    }
    const msg = (
      (parsed as { message?: string; error?: string }).message ??
      (parsed as { message?: string; error?: string }).error ??
      ''
    ).trim();
    return msg || t('errors.verifyGeneric');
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
        navigate(`/corporate-registration-success?email=${encodeURIComponent(email)}`);
        return;
      }

      setOtpFailedAttempts((n) => n + 1);
      setOtpError(await mapVerifyEmailError(response));
    } catch (error) {
      console.error('Verify email OTP error:', error);
      setOtpFailedAttempts((n) => n + 1);
      setOtpError(
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : (error as { message?: string; error?: string }).message ??
              (error as { message?: string; error?: string }).error ??
              t('errors.verifyGeneric'),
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

      const msg =
        (response as { message?: string; error?: string }).message ??
        (response as { message?: string; error?: string }).error ??
        '';
      if ((response as { success?: boolean }).success) {
        setOtpError('');
        setOtpFailedAttempts(0);
        return;
      }

      if (response.status === 429) {
        const seconds = parseWaitSecondsFromMessage(msg);
        if (seconds !== null && seconds > 0) {
          setResendCooldownSeconds(seconds);
        }
        setOtpError(msg || t('errors.resendWait'));
        return;
      }

      setOtpError(msg || t('errors.resendFailed'));
    } catch (error) {
      console.error('Resend email OTP error:', error);
      setOtpError(
        error instanceof Error && error.message.trim()
          ? error.message.trim()
          : (error as { message?: string; error?: string }).message ??
              (error as { message?: string; error?: string }).error ??
              t('errors.resendFailed'),
      );
    } finally {
      setIsResending(false);
    }
  };

  useEffect(() => {
    if (settings?.general?.siteTitle) {
      document.title = t('documentTitle', { site: settings.general.siteTitle });
    }
  }, [settings, t]);

  const renderFormContent = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <label className="mb-1 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-building shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.companyName')} <span className="text-red-500">*</span>
            </span>
          </label>
          <input
            type="text"
            className={`w-full rounded-lg border px-4 py-2 transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
              errors.companyName ? 'border-red-500' : 'border-gray-300'
            }`}
            name="companyName"
            value={formData.companyName}
            onChange={handleInputChange}
            placeholder={t('placeholders.companyName')}
          />
          {errors.companyName && <div className="mt-1 text-sm text-red-600">{errors.companyName}</div>}
        </div>
        <div>
          <label className="mb-1 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-id-card shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.businessRegistrationNumber')} <span className="text-red-500">*</span>
            </span>
          </label>
          <input
            type="text"
            dir="ltr"
            className={`w-full rounded-lg border px-4 py-2 text-start transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
              errors.businessRegistrationNumber ? 'border-red-500' : 'border-gray-300'
            }`}
            name="businessRegistrationNumber"
            value={formData.businessRegistrationNumber}
            onChange={handleInputChange}
            placeholder={t('placeholders.businessReg')}
          />
          {errors.businessRegistrationNumber && (
            <div className="mt-1 text-sm text-red-600">{errors.businessRegistrationNumber}</div>
          )}
        </div>
        <div>
          <label className="mb-1 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-calendar-alt shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.dateOfIncorporation')} <span className="text-red-500">*</span>
            </span>
          </label>
          <input
            type="date"
            dir="ltr"
            className={`w-full rounded-lg border px-4 py-2 text-start transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
              errors.dateOfIncorporation ? 'border-red-500' : 'border-gray-300'
            }`}
            name="dateOfIncorporation"
            value={formData.dateOfIncorporation}
            onChange={handleInputChange}
          />
          {errors.dateOfIncorporation && (
            <div className="mt-1 text-sm text-red-600">{errors.dateOfIncorporation}</div>
          )}
        </div>
        <div ref={countryOfIncorporationDropdownRef} className="relative">
          <label className="mb-1 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-globe shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.countryOfIncorporation')} <span className="text-red-500">*</span>
            </span>
          </label>
          <div className="relative">
            <div
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-1.5 py-2 transition-colors ${
                errors.countryOfIncorporation ? 'border-red-500' : 'border-gray-300'
              } ${formData.countryOfIncorporation ? 'bg-white' : 'bg-gray-50'}`}
              onClick={() => setCountryOfIncorporationDropdownOpen(!countryOfIncorporationDropdownOpen)}
            >
              <div className="min-w-0 flex-1">
                <span
                  dir={formData.countryOfIncorporation ? 'ltr' : 'rtl'}
                  className={`block w-full truncate ${formData.countryOfIncorporation ? 'text-start text-gray-900' : 'text-start text-gray-500'}`}
                >
                  {formData.countryOfIncorporation || t('placeholders.selectCountry')}
                </span>
              </div>
              <i
                className={`fas fa-chevron-down transition-transform ${countryOfIncorporationDropdownOpen ? 'rotate-180' : ''}`}
              ></i>
            </div>

            {countryOfIncorporationDropdownOpen && (
              <div className="absolute bottom-full start-0 z-50 mb-1 w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl">
                <div className="border-b border-gray-100 bg-gray-50 p-2">
                  <div className="relative">
                    <i className="fas fa-search absolute start-3 top-1/2 -translate-y-1/2 text-sm text-gray-400"></i>
                    <input
                      type="text"
                      className="w-full rounded-md border border-gray-300 py-1.5 ps-9 pe-4 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      placeholder={t('placeholders.searchCountry')}
                      value={countryOfIncorporationSearch}
                      onChange={(e) => setCountryOfIncorporationSearch(e.target.value)}
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto">
                  {COUNTRIES.filter((c) =>
                    c.country.toLowerCase().includes(countryOfIncorporationSearch.toLowerCase()),
                  ).length > 0 ? (
                    COUNTRIES.filter((c) =>
                      c.country.toLowerCase().includes(countryOfIncorporationSearch.toLowerCase()),
                    ).map((country) => (
                      <div
                        key={country.country}
                        className={`cursor-pointer px-4 py-2 text-sm transition-colors hover:bg-blue-50 ${
                          formData.countryOfIncorporation === country.country
                            ? 'bg-blue-100 font-medium text-blue-700'
                            : 'text-gray-700'
                        }`}
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, countryOfIncorporation: country.country }));
                          setCountryOfIncorporationDropdownOpen(false);
                          setCountryOfIncorporationSearch('');
                        }}
                      >
                        {country.country}
                      </div>
                    ))
                  ) : (
                    <div className="px-4 py-3 text-center text-sm italic text-gray-500">{t('searchNoResults')}</div>
                  )}
                </div>
              </div>
            )}

            {errors.countryOfIncorporation && (
              <div className="mt-1 flex items-center text-sm text-red-600">
                <i className="fas fa-exclamation-circle me-1"></i>
                {errors.countryOfIncorporation}
              </div>
            )}
          </div>
        </div>
        <div>
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-envelope shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.email')} <span className="text-red-500">*</span>
            </span>
          </label>
          <input
            type="email"
            dir="ltr"
            autoComplete="email"
            className={`w-full rounded-lg border px-4 py-2 text-start transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
              errors.email ? 'border-red-500' : 'border-gray-300'
            }`}
            name="email"
            value={formData.email}
            onChange={handleInputChange}
            placeholder={t('placeholders.email')}
          />
          {errors.email && <div className="mt-1 text-sm text-red-600">{errors.email}</div>}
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
              <div ref={countryCodeDropdownRef} className="relative flex-1">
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
                    {formData.countryCode
                      ? `+${formData.countryCode.replace('+', '')}`
                      : t('placeholders.selectCode')}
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
                      {COUNTRIES.filter(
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
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <label className="mb-1 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-map-marker-alt shrink-0 text-blue-600" aria-hidden></i>
            <span>
              {t('labels.registeredAddress')} <span className="text-red-500">*</span>
            </span>
          </label>
          <input
            type="text"
            className={`w-full rounded-lg border px-4 py-2 transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
              errors.registeredAddress ? 'border-red-500' : 'border-gray-300'
            }`}
            name="registeredAddress"
            value={formData.registeredAddress}
            onChange={handleInputChange}
            placeholder={t('placeholders.registeredAddress')}
          />
          {errors.registeredAddress && (
            <div className="mt-1 text-sm text-red-600">{errors.registeredAddress}</div>
          )}
        </div>
        <div className="md:col-span-1">
          <label className="mb-2 flex flex-row items-center gap-2 text-sm font-medium text-gray-700 rtl:flex-row-reverse">
            <i className="fas fa-tag shrink-0 text-blue-600" aria-hidden></i>
            <span>{t('labels.referralCode')}</span>
          </label>
          <input
            type="text"
            dir="ltr"
            className="w-full rounded-lg border border-gray-300 px-4 py-2 text-start transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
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

  if (settingsLoading) {
    return (
      <div className="relative min-h-screen w-full bg-gray-50 py-1 flex items-center justify-center px-4">
        <div className="fixed end-4 top-4 z-50">
          <LanguageSwitcher />
        </div>
        <div className="w-full max-w-4xl">
          <div className="rounded-lg bg-white p-8 shadow-lg">
            <div className="py-16 text-center">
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
                          <i className="fas fa-building text-2xl text-blue-600"></i>
                          <h3 className="text-xl font-bold text-gray-900">{t('companyInfoTitle')}</h3>
                          <p className="text-gray-600">
                            {t('companyInfoSubtitle', { company: getCompanyName(settings) })}
                          </p>
                        </div>
                        <div>
                          {renderFormContent()}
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

export default CorporateRegistration;

