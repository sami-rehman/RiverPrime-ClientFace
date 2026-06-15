import React from 'react';
import { useTranslation } from 'react-i18next';

import { isRtlLocale } from '../i18n/constants';

type LanguageSwitcherProps = {
  className?: string;
};

const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ className = '' }) => {
  const { i18n, t } = useTranslation('common');
  const isAr = isRtlLocale(i18n.language);

  const setLocale = (next: 'en' | 'ar') => {
    if (i18n.language.split('-')[0] === next) return;
    void i18n.changeLanguage(next);
  };

  return (
    <div
      className={`inline-flex rounded-lg border border-gray-300/80 bg-white/90 p-0.5 shadow-sm backdrop-blur-sm ${className}`}
      role="group"
      aria-label={t('language.toggle')}
    >
      <button
        type="button"
        onClick={() => setLocale('en')}
        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
          !isAr ? 'bg-blue-600 text-white shadow' : 'text-gray-600 hover:bg-gray-100'
        }`}
      >
        {t('language.english')}
      </button>
      <button
        type="button"
        onClick={() => setLocale('ar')}
        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
          isAr ? 'bg-blue-600 text-white shadow' : 'text-gray-600 hover:bg-gray-100'
        }`}
      >
        {t('language.arabic')}
      </button>
    </div>
  );
};

export default LanguageSwitcher;
