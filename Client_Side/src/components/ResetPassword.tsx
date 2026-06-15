import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { api, endpoints } from '../api';
import LanguageSwitcher from './LanguageSwitcher';

const ResetPassword: React.FC = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [token, setToken] = useState('');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation(['resetPassword']);
  const isRtl = i18n.dir() === 'rtl';

  useEffect(() => {
    const urlToken = searchParams.get('token');
    if (!urlToken) {
      setError(t('resetPassword:errors.invalidLink'));
      return;
    }
    setToken(urlToken);
  }, [searchParams, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!token) {
      setError(t('resetPassword:errors.invalidToken'));
      return;
    }

    if (password !== confirmPassword) {
      setError(t('resetPassword:errors.mismatch'));
      return;
    }

    if (password.length < 8) {
      setError(t('resetPassword:errors.tooShort'));
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await api.post(endpoints.portal.auth.resetPassword(), { token, password });

      if (response.success) {
        setSuccess(true);
        setTimeout(() => {
          navigate('/login');
        }, 3000);
      } else {
        setError(response.error || t('resetPassword:errors.failed'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('resetPassword:errors.network'));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <>
        <div className="fixed end-4 top-4 z-50">
          <LanguageSwitcher />
        </div>
        <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light">
          <div className="container">
            <div className="row justify-content-center">
              <div className="col-md-6 col-lg-4">
                <div className="card shadow">
                  <div className="card-body p-5 text-center">
                    <div className="mb-4">
                      <i className="fas fa-check-circle fa-3x mb-3 text-success"></i>
                      <h2 className="mb-3 h4 text-success">{t('resetPassword:successTitle')}</h2>
                      <p className="text-muted">{t('resetPassword:successBody')}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="fixed end-4 top-4 z-50">
        <LanguageSwitcher />
      </div>
      <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-md-6 col-lg-4">
              <div className="card shadow">
                <div className="card-body p-5">
                  <div className="mb-4 text-center">
                    <h2 className="mb-4 h4 text-gray-900">
                      <i className="fas fa-key fa-2x mb-3 d-block text-primary"></i>
                      {t('resetPassword:title')}
                    </h2>
                    <p className="text-muted">{t('resetPassword:subtitle')}</p>
                  </div>

                  <form onSubmit={handleSubmit}>
                    {error && (
                      <div className="alert alert-danger" role="alert">
                        <i className="fas fa-exclamation-triangle me-2"></i>
                        {error}
                      </div>
                    )}

                    <div className="mb-3">
                      <label htmlFor="password" className="form-label">
                        {t('resetPassword:newPasswordLabel')}
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">
                          <i className="fas fa-lock"></i>
                        </span>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          className="form-control"
                          id="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t('resetPassword:newPasswordPlaceholder')}
                          required
                          disabled={loading}
                          minLength={8}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary cursor-pointer w-12"
                          onClick={() => setShowPassword(!showPassword)}
                          disabled={loading}
                          aria-label={showPassword ? t('resetPassword:hidePassword') : t('resetPassword:showPassword')}
                        >
                          <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                        </button>
                      </div>
                      <div className="form-text">{t('resetPassword:passwordHint')}</div>
                    </div>

                    <div className="mb-4">
                      <label htmlFor="confirmPassword" className="form-label">
                        {t('resetPassword:confirmLabel')}
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">
                          <i className="fas fa-lock"></i>
                        </span>
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          className="form-control"
                          id="confirmPassword"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder={t('resetPassword:confirmPlaceholder')}
                          required
                          disabled={loading}
                          minLength={8}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary cursor-pointer w-12"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          disabled={loading}
                          aria-label={
                            showConfirmPassword
                              ? t('resetPassword:hidePassword')
                              : t('resetPassword:showPassword')
                          }
                        >
                          <i className={`fas ${showConfirmPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                        </button>
                      </div>
                    </div>

                    <button type="submit" className="btn btn-primary mb-3 w-100" disabled={loading || !token}>
                      {loading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                          {t('resetPassword:resetting')}
                        </>
                      ) : (
                        <>
                          <i className="fas fa-check me-2"></i>
                          {t('resetPassword:submit')}
                        </>
                      )}
                    </button>

                    <div className="text-center">
                      <button
                        type="button"
                        className="btn btn-link text-decoration-none"
                        onClick={() => navigate('/login')}
                        disabled={loading}
                      >
                        <i className={`fas me-2 ${isRtl ? 'fa-arrow-right' : 'fa-arrow-left'}`}></i>
                        {t('resetPassword:backToLogin')}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ResetPassword;
