import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';
import type { CliqAlias } from '../../utils/cliqAliasService';
import '../../styles/BankAccountForm.css';

export interface CliqAliasDeleteModalProps {
  cliq: CliqAlias;
  onConfirm: (password: string) => Promise<void>;
  onCancel: () => void;
}

const CliqAliasDeleteModal: React.FC<CliqAliasDeleteModalProps> = ({ cliq, onConfirm, onCancel }) => {
  const { t } = useTranslation('deposits');
  const modalDir = i18n.language?.startsWith('ar') ? 'rtl' : 'ltr';
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!password) {
      alert(t('cliqAliasDeleteModal.passwordRequired'));
      return;
    }
    setLoading(true);
    try {
      await onConfirm(password);
      setPassword('');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const label =
    cliq.aliasType === 'mobile'
      ? cliq.aliasValue
      : `${cliq.aliasValue} ${t('cliqAliasDeleteModal.suffixAlias')}`;

  return (
    <div className="bank-account-modal-overlay bg-black bg-opacity-50">
      <div className="bank-account-modal" dir={modalDir}>
        <div className="modal-header">
          <h5 className="modal-title">{t('cliqAliasDeleteModal.title')}</h5>
          <i
            className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600"
            onClick={onCancel}
            role="button"
            aria-label={t('cliqAliasDeleteModal.ariaClose')}
          />
        </div>
        <div className="modal-body">
          <p className="mb-3">
            {t('cliqAliasDeleteModal.body', { label })}
          </p>
          <input
            type="password"
            className="form-control"
            placeholder={t('cliqAliasDeleteModal.placeholder')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !loading && handleSubmit()}
            disabled={loading}
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={loading}>
            {t('cliqAliasDeleteModal.cancel')}
          </button>
          <button type="button" className="btn btn-danger" onClick={handleSubmit} disabled={loading}>
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" />
                {t('cliqAliasDeleteModal.removing')}
              </>
            ) : (
              t('cliqAliasDeleteModal.remove')
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CliqAliasDeleteModal;
