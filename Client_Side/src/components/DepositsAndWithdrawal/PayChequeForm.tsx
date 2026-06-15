import React from 'react';
import { useTranslation } from 'react-i18next';
import type { CurrencyOption } from './types';

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

export interface PayChequeFormProps {
  currency: CurrencyOption;
  onCurrencyChange: (v: CurrencyOption) => void;
  amount: string;
  onAmountChange: (v: string) => void;
  description: string;
  onDescriptionChange: (v: string) => void;
  address: string;
  onAddressChange: (v: string) => void;
  city: string;
  onCityChange: (v: string) => void;
  postalCode: string;
  onPostalCodeChange: (v: string) => void;
  country: string;
  onCountryChange: (v: string) => void;
  loading: boolean;
  error: string | null;
  onSubmit: () => void;
}

const MIN_AMOUNT = 100;

export function PayChequeForm({
  currency,
  onCurrencyChange,
  amount,
  onAmountChange,
  description,
  onDescriptionChange,
  address,
  onAddressChange,
  city,
  onCityChange,
  postalCode,
  onPostalCodeChange,
  country,
  onCountryChange,
  loading,
  error,
  onSubmit,
}: PayChequeFormProps) {
  const { t } = useTranslation('deposits');
  const amountNum = parseFloat(amount);
  const amountValid = amount.trim() !== '' && !Number.isNaN(amountNum) && amountNum >= MIN_AMOUNT;
  const addressValid =
    (address ?? '').trim() !== '' &&
    (city ?? '').trim() !== '' &&
    (postalCode ?? '').trim() !== '' &&
    (country ?? '').trim() !== '';
  const submitDisabled = loading || !amountValid || !addressValid;

  const minDisplay = currency === 'JOD' ? t('payChequeForm.minJod') : t('payChequeForm.minUsd');

  return (
    <div className="mb-2 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-2">
        <h5 className="mb-1 flex items-center gap-2 text-lg font-semibold text-gray-900">
          <i className="fas fa-money-check-alt text-gray-500" aria-hidden />
          {t('payChequeForm.title')}
        </h5>
        <span className="text-sm text-gray-500">
          {t('payChequeForm.subtitle')}
        </span>
      </div>
      <div className="mb-2 flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-800">
        <i className="fas fa-id-card mt-0.5 shrink-0 text-sky-600" aria-hidden />
        <span>
          {t('payChequeForm.kycBanner')}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-semibold text-gray-700">{t('payChequeForm.currency')}</label>
          <select
            className={inputClass}
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value as CurrencyOption)}
            aria-label={t('payChequeForm.currencyAria')}
          >
            <option value="USD">USD</option>
            <option value="JOD">JOD</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold text-gray-700">{t('payChequeForm.amount')}</label>
          <div className="flex rounded-lg border border-gray-300 bg-white shadow-sm focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
            <span className="inline-flex items-center rounded-s-md border-e border-gray-300 bg-gray-50 px-3 text-sm text-gray-600">
              {currency === 'JOD' ? 'JOD' : 'USD'}
            </span>
            <input
              type="number"
              className="min-w-0 flex-1 rounded-e-lg border-0 bg-transparent px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none"
              dir="ltr"
              placeholder={t('payChequeForm.placeholderAmount')}
              value={amount}
              onChange={(e) => onAmountChange(e.target.value)}
              min={currency === 'JOD' ? '100' : '100.00'}
              step="10"
              aria-label={t('payChequeForm.amountAria')}
            />
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {t('payChequeForm.minHint', { amount: minDisplay })}
          </p>
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold text-gray-700">{t('payChequeForm.description')}</label>
          <input
            type="text"
            className={inputClass}
            placeholder={t('payChequeForm.descriptionPlaceholder')}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            maxLength={200}
            aria-label={t('payChequeForm.descriptionAria')}
          />
        </div>
      </div>
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-1">
          <i className="fas fa-envelope text-gray-400" aria-hidden />
          {t('payChequeForm.mailAddress')}
        </div>
        <span className="text-xs text-gray-500">{t('payChequeForm.mailHint')}</span>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="min-w-0">
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              {t('payChequeForm.address')} <span className="text-red-600">{t('payChequeForm.requiredStar')}</span>
            </label>
            <input
              type="text"
              className={inputClass}
              placeholder={t('payChequeForm.addressPlaceholder')}
              value={address}
              onChange={(e) => onAddressChange(e.target.value)}
              aria-label={t('payChequeForm.address')}
            />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              {t('payChequeForm.city')} <span className="text-red-600">{t('payChequeForm.requiredStar')}</span>
            </label>
            <input
              type="text"
              className={inputClass}
              placeholder={t('payChequeForm.cityPlaceholder')}
              value={city}
              onChange={(e) => onCityChange(e.target.value)}
              aria-label={t('payChequeForm.city')}
            />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              {t('payChequeForm.postalCode')} <span className="text-red-600">{t('payChequeForm.requiredStar')}</span>
            </label>
            <input
              type="text"
              className={inputClass}
              placeholder={t('payChequeForm.postalPlaceholder')}
              value={postalCode}
              onChange={(e) => onPostalCodeChange(e.target.value)}
              aria-label={t('payChequeForm.postalCode')}
            />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              {t('payChequeForm.country')} <span className="text-red-600">{t('payChequeForm.requiredStar')}</span>
            </label>
            <input
              type="text"
              className={inputClass}
              placeholder={t('payChequeForm.countryPlaceholder')}
              value={country}
              onChange={(e) => onCountryChange(e.target.value)}
              aria-label={t('payChequeForm.country')}
            />
          </div>
          <div className="min-w-0">
            <button
              type="button"
              className="w-full rounded-lg border-0 bg-green-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:opacity-60 disabled:pointer-events-none"
              onClick={onSubmit}
              disabled={submitDisabled}
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
                  {t('payChequeForm.processing')}
                </>
              ) : (
                <>
                  <i className="fas fa-money-check-alt me-2" aria-hidden />
                  {t('payChequeForm.submit')}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      {error && (
        <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
