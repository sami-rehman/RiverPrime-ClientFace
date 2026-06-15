import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, endpoints } from '../api';
import { getCompanyName, getCompanyLogo, clearForcePasswordChangeFromStorage, FORCE_PASSWORD_CHANGE_KEY } from '../common/constants';
import useSettings from '../hooks/useSettings';
import '../styles/login.css';

interface ChangePasswordModalProps {
  open?: boolean;
  onClose?: () => void;
  mandatory?: boolean;
  onLogout?: () => void;
  fullPageMandatory?: boolean;
}

const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  open = false,
  onClose,
  mandatory = false,
  onLogout,
  fullPageMandatory = false,
}) => {
  const navigate = useNavigate();
  const { t } = useTranslation(['changePassword', 'layout']);
  const { settings } = useSettings();
  const [pageReady, setPageReady] = useState(!fullPageMandatory);

  const effectiveMandatory = fullPageMandatory || mandatory;

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  useEffect(() => {
    if (!fullPageMandatory) return;
    const token = localStorage.getItem('client_token');
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }
    if (localStorage.getItem(FORCE_PASSWORD_CHANGE_KEY) !== '1') {
      navigate('/dashboard', { replace: true });
      return;
    }
    setPageReady(true);
  }, [fullPageMandatory, navigate]);

  useEffect(() => {
    if (open || fullPageMandatory) {
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordError('');
      setPasswordSuccess(false);
      setShowPasswords({ current: false, new: false, confirm: false });
    }
  }, [open, fullPageMandatory]);

  const handleDone = () => {
    if (onClose) onClose();
    else navigate('/dashboard', { replace: true });
  };

  const handleLogout = async () => {
    if (onLogout) {
      onLogout();
      return;
    }
    await api.clearAuth();
    localStorage.removeItem('account_manager');
    navigate('/login', { replace: true });
  };

  const passwordVisibilityLabel = (visible: boolean) =>
    visible ? t('changePassword:hidePassword') : t('changePassword:showPassword');

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError(t('changePassword:errors.mismatch'));
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      setPasswordError(t('changePassword:errors.tooShort'));
      return;
    }

    setPasswordLoading(true);
    setPasswordError('');

    try {
      const token = localStorage.getItem('client_token');
      if (!token) {
        navigate('/login', { replace: true });
        return;
      }

      const data = await api.post<{
        success?: boolean;
        error?: string;
      }>(endpoints.portal.auth.changePassword(), {
        current_password: passwordForm.currentPassword,
        new_password: passwordForm.newPassword,
      });

      if (data.success) {
        setPasswordSuccess(true);
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        if (effectiveMandatory) {
          clearForcePasswordChangeFromStorage();
        }
        setTimeout(() => {
          handleDone();
          setPasswordSuccess(false);
        }, 2000);
      } else {
        setPasswordError(data.error || t('changePassword:errors.failed'));
      }
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : t('changePassword:errors.network'));
    } finally {
      setPasswordLoading(false);
    }
  };

  const passwordFieldsBlock = (
    <>
      {passwordError && (
        <div className="alert alert-danger" role="alert">
          <i className="fas fa-exclamation-triangle me-2"></i>
          {passwordError}
        </div>
      )}

      {passwordSuccess && (
        <div className="alert alert-success" role="alert">
          <i className="fas fa-check-circle me-2"></i>
          {t('changePassword:success')}
        </div>
      )}

      {effectiveMandatory && (
        <p className="text-muted small mb-3">{t('changePassword:mandatoryNotice')}</p>
      )}

      <div className="mb-3">
        <label htmlFor="currentPassword" className="form-label">
          {t('changePassword:currentPasswordLabel')}
        </label>
        <div className="input-group">
          <span className="input-group-text">
            <i className="fas fa-lock"></i>
          </span>
          <input
            type={showPasswords.current ? 'text' : 'password'}
            className="form-control"
            id="currentPassword"
            value={passwordForm.currentPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
            placeholder={t('changePassword:currentPasswordPlaceholder')}
            required
            disabled={passwordLoading}
            autoComplete="current-password"
          />
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => setShowPasswords((p) => ({ ...p, current: !p.current }))}
            disabled={passwordLoading}
            aria-label={passwordVisibilityLabel(showPasswords.current)}
            title={passwordVisibilityLabel(showPasswords.current)}
          >
            <i className={`fas ${showPasswords.current ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <div className="mb-3">
        <label htmlFor="newPassword" className="form-label">
          {t('changePassword:newPasswordLabel')}
        </label>
        <div className="input-group">
          <span className="input-group-text">
            <i className="fas fa-key"></i>
          </span>
          <input
            type={showPasswords.new ? 'text' : 'password'}
            className="form-control"
            id="newPassword"
            value={passwordForm.newPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
            placeholder={t('changePassword:newPasswordPlaceholder')}
            required
            disabled={passwordLoading}
            minLength={8}
            autoComplete="new-password"
          />
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => setShowPasswords((p) => ({ ...p, new: !p.new }))}
            disabled={passwordLoading}
            aria-label={passwordVisibilityLabel(showPasswords.new)}
            title={passwordVisibilityLabel(showPasswords.new)}
          >
            <i className={`fas ${showPasswords.new ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true"></i>
          </button>
        </div>
        <div className="form-text">{t('changePassword:passwordHint')}</div>
      </div>

      <div className="mb-3">
        <label htmlFor="confirmPassword" className="form-label">
          {t('changePassword:confirmLabel')}
        </label>
        <div className="input-group">
          <span className="input-group-text">
            <i className="fas fa-key"></i>
          </span>
          <input
            type={showPasswords.confirm ? 'text' : 'password'}
            className="form-control"
            id="confirmPassword"
            value={passwordForm.confirmPassword}
            onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
            placeholder={t('changePassword:confirmPlaceholder')}
            required
            disabled={passwordLoading}
            minLength={8}
            autoComplete="new-password"
          />
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => setShowPasswords((p) => ({ ...p, confirm: !p.confirm }))}
            disabled={passwordLoading}
            aria-label={passwordVisibilityLabel(showPasswords.confirm)}
            title={passwordVisibilityLabel(showPasswords.confirm)}
          >
            <i className={`fas ${showPasswords.confirm ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </>
  );

  if (fullPageMandatory) {
    if (!pageReady) {
      return (
        <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">{t('changePassword:loading')}</span>
          </div>
        </div>
      );
    }

    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light position-relative">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-md-6 col-lg-4">
              <div className="card shadow">
                <div className="card-body p-5">
                  <div className="text-center mb-4">
                    {getCompanyLogo(settings) ? (
                      <div className="mb-3">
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
                    ) : (
                      <i className="fas fa-user-circle fa-2x text-primary mb-3 d-block"></i>
                    )}
                    <h2 className="h4 text-gray-900 mb-2">{t('changePassword:setNewPasswordTitle')}</h2>
                    <p className="text-muted small mb-0">
                      {t('layout:navbar.portalTitle', { company: getCompanyName(settings) })}
                    </p>
                  </div>

                  <form onSubmit={handlePasswordChange}>
                    {passwordFieldsBlock}
                    <button
                      type="submit"
                      className="btn btn-primary w-100 mb-3 py-2.5"
                      disabled={passwordLoading}
                    >
                      {passwordLoading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                          {t('changePassword:updating')}
                        </>
                      ) : (
                        <>
                          <i className="fas fa-check me-2"></i>
                          {t('changePassword:saveNewPassword')}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary w-100 py-2.5"
                      onClick={() => handleLogout()}
                      disabled={passwordLoading}
                    >
                      <i className="fas fa-sign-out-alt me-2"></i>
                      {t('changePassword:signOut')}
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!open) return null;

  return (
    <div className="modal show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <div className="modal-dialog">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">
              <i className="fas fa-key me-2"></i>
              {effectiveMandatory ? t('changePassword:setNewPasswordTitle') : t('changePassword:title')}
            </h5>
            {!effectiveMandatory && (
              <i
                className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600"
                onClick={() => !passwordLoading && handleDone()}
                role="button"
                aria-label={t('changePassword:close')}
              ></i>
            )}
          </div>
          <form onSubmit={handlePasswordChange}>
            <div className="modal-body">{passwordFieldsBlock}</div>
            <div className="modal-footer d-flex flex-wrap align-items-center gap-2">
              {effectiveMandatory && (
                <button
                  type="button"
                  className="btn btn-outline-secondary me-auto"
                  onClick={() => handleLogout()}
                  disabled={passwordLoading}
                >
                  <i className="fas fa-sign-out-alt me-2"></i>
                  {t('changePassword:signOut')}
                </button>
              )}
              {!effectiveMandatory && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleDone()}
                  disabled={passwordLoading}
                >
                  {t('changePassword:cancel')}
                </button>
              )}
              <button type="submit" className="btn btn-primary ms-auto" disabled={passwordLoading}>
                {passwordLoading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                    {t('changePassword:changing')}
                  </>
                ) : (
                  <>
                    <i className="fas fa-check me-2"></i>
                    {t('changePassword:submit')}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ChangePasswordModal;
