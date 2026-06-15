import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { applyDocumentLanguageDirection } from '../i18n/bootstrapTheme';

/**
 * Keeps <html lang/dir> and Bootstrap LTR/RTL stylesheet in sync with i18n
 * (react-i18next already updates on changeLanguage; this covers StrictMode remounts).
 */
export default function DocumentDirection(): null {
  const { i18n } = useTranslation();

  useEffect(() => {
    applyDocumentLanguageDirection(i18n.language);
  }, [i18n, i18n.language]);

  return null;
}
