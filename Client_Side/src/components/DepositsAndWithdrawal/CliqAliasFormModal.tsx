import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';
import type { CliqAlias, CliqAliasType } from '../../utils/cliqAliasService';
import { normalizeCliqMobile } from '../../utils/cliqAliasService';
import '../../styles/BankAccountForm.css';

export type CliqFormMode = 'add' | 'edit';

export type CliqSavePayload =
  | { mode: 'add'; aliasType: CliqAliasType; aliasValue: string }
  | { mode: 'edit'; aliasValue: string };

export interface CliqAliasFormModalProps {
  mode: CliqFormMode;
  initial?: CliqAlias | null;
  onSave: (password: string, payload: CliqSavePayload) => Promise<void>;
  onCancel: () => void;
}

const CliqAliasFormModal: React.FC<CliqAliasFormModalProps> = ({ mode, initial, onSave, onCancel }) => {
  const { t } = useTranslation('deposits');
  const modalDir = i18n.language?.startsWith('ar') ? 'rtl' : 'ltr';
  const [aliasType, setAliasType] = useState<CliqAliasType>('mobile');
  const [aliasValue, setAliasValue] = useState('');
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mode === 'edit' && initial) {
      setAliasType(initial.aliasType === 'alias' ? 'alias' : 'mobile');
      setAliasValue(initial.aliasValue);
    } else {
      setAliasType('mobile');
      setAliasValue('');
    }
    setShowPasswordPrompt(false);
    setPassword('');
  }, [mode, initial]);

  const validateValue = (): boolean => {
    const v = aliasValue.trim();
    if (!v) {
      alert(t('cliqAliasFormModal.alerts.emptyValue'));
      return false;
    }
    if (aliasType === 'mobile') {
      const n = normalizeCliqMobile(v);
      if (!/^962\d{8,9}$/.test(n)) {
        alert(t('cliqAliasFormModal.alerts.mobileFormat'));
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateValue()) return;
    setShowPasswordPrompt(true);
  };

  const handlePasswordSubmit = async () => {
    if (!password) {
      alert(t('cliqAliasFormModal.alerts.passwordRequired'));
      return;
    }
    const v = aliasType === 'mobile' ? normalizeCliqMobile(aliasValue.trim()) : aliasValue.trim();
    setSaving(true);
    try {
      if (mode === 'add') {
        await onSave(password, { mode: 'add', aliasType, aliasValue: v });
      } else {
        await onSave(password, { mode: 'edit', aliasValue: v });
      }
      setPassword('');
      setShowPasswordPrompt(false);
    } catch (e) {
      console.error(e);
      alert(e instanceof Error ? e.message : t('cliqAliasFormModal.alerts.requestFailed'));
    } finally {
      setSaving(false);
    }
  };

  const title = mode === 'add' ? t('cliqAliasFormModal.titleAdd') : t('cliqAliasFormModal.titleEdit');

  return (
    <div className="bank-account-modal-overlay bg-black bg-opacity-50">
      <div className="bank-account-modal" dir={modalDir}>
        <div className="modal-header">
          <h5 className="modal-title">{title}</h5>
          <i
            className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600"
            onClick={onCancel}
            role="button"
            aria-label={t('cliqAliasFormModal.ariaClose')}
          />
        </div>

        <div className="modal-body">
          {!showPasswordPrompt ? (
            <>
              {mode === 'edit' && initial && (
                <p className="text-muted small mb-3">
                  {t('cliqAliasFormModal.editHint', {
                    type: initial.aliasType === 'mobile' ? t('cliqList.mobile') : t('cliqList.alias'),
                  })}
                </p>
              )}
              {mode === 'add' && (
                <div className="row mb-3">
                  <div className="col-12">
                    <label className="form-label">{t('cliqAliasFormModal.typeLabel')}</label>
                    <select
                      className="form-select"
                      value={aliasType}
                      onChange={(e) => setAliasType(e.target.value as CliqAliasType)}
                    >
                      <option value="mobile">{t('cliqAliasFormModal.optionMobile')}</option>
                      <option value="alias">{t('cliqAliasFormModal.optionCustomAlias')}</option>
                    </select>
                  </div>
                </div>
              )}
              <div className="row mb-3">
                <div className="col-12">
                  <label className="form-label" htmlFor="cliq-alias-value">
                    {aliasType === 'mobile'
                      ? t('cliqAliasFormModal.valueLabelMobile')
                      : t('cliqAliasFormModal.valueLabelAlias')}
                  </label>
                  <input
                    id="cliq-alias-value"
                    type="text"
                    className="form-control"
                    dir="ltr"
                    value={aliasValue}
                    onChange={(e) => setAliasValue(e.target.value)}
                    placeholder={
                      aliasType === 'mobile'
                        ? t('cliqAliasFormModal.placeholderMobile')
                        : t('cliqAliasFormModal.placeholderAlias')
                    }
                    disabled={saving}
                  />
                </div>
              </div>
              <p className="text-muted small">{t('cliqAliasFormModal.footerNote')}</p>
            </>
          ) : (
            <div className="password-prompt text-center">
              <div className="alert alert-info">
                <p className="mb-3">{t('cliqAliasFormModal.passwordPrompt')}</p>
                <div className="password-input-container">
                  <input
                    type="password"
                    className="form-control"
                    placeholder={t('cliqAliasFormModal.passwordPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !saving && handlePasswordSubmit()}
                    disabled={saving}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {!showPasswordPrompt ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
                {t('cliqAliasFormModal.close')}
              </button>
              <button type="button" className="btn btn-primary" onClick={handleNext} disabled={saving}>
                {t('cliqAliasFormModal.continue')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowPasswordPrompt(false);
                  setPassword('');
                }}
                disabled={saving}
              >
                {t('cliqAliasFormModal.back')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handlePasswordSubmit}
                disabled={saving}
              >
                {saving ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status" />
                    {t('cliqAliasFormModal.saving')}
                  </>
                ) : mode === 'add' ? (
                  t('cliqAliasFormModal.submit')
                ) : (
                  t('cliqAliasFormModal.save')
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default CliqAliasFormModal;
