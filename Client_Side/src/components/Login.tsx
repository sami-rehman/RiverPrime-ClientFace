import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useSettings from '../hooks/useSettings';
import { api, endpoints } from '../api';
import { getCompanyName, getCompanyLogo, FORCE_PASSWORD_CHANGE_KEY } from '../common/constants';
import QuestionnaireModal from './QuestionnaireModal';
import LanguageSwitcher from './LanguageSwitcher';
import '../styles/login.css';

interface Questionnaire {
  id: string;
  name: string;
  description?: string;
  header?: string;
  footer?: string;
  questions: Array<{
    id: string;
    type: string;
    question: string;
    placeholder?: string;
    options?: string[];
    required: boolean;
    order: number;
  }>;
}

const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [showQuestionnaire, setShowQuestionnaire] = useState(false);
  const [questionnaire, setQuestionnaire] = useState<Questionnaire | null>(null);
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [searchParams] = useSearchParams();
  const { t } = useTranslation(['login']);

  useEffect(() => {
    const verified = searchParams.get('verified');
    const errorParam = searchParams.get('error');
    const emailParam = searchParams.get('email');

    if (verified === 'true') {
      setSuccess(t('login:verifiedSuccess'));
      if (emailParam) {
        setEmail(emailParam);
      }
    } else if (errorParam) {
      switch (errorParam) {
        case 'no_token':
          setError(t('login:errors.noToken'));
          break;
        case 'invalid_token':
          setError(t('login:errors.invalidToken'));
          break;
        case 'expired_token':
          setError(t('login:errors.expiredToken'));
          break;
        case 'verification_failed':
          setError(t('login:errors.verificationFailed'));
          break;
        default:
          setError(t('login:errors.verificationGeneric'));
      }
    }
  }, [searchParams, t]);

  const handleQuestionnaireComplete = () => {
    setShowQuestionnaire(false);
    setQuestionnaire(null);
    // Proceed to dashboard after questionnaire completion
    navigate('/dashboard');
  };

  const handleQuestionnaireClose = () => {
    // Allow user to close questionnaire and continue to dashboard
    // This could be configured to be mandatory if needed
    setShowQuestionnaire(false);
    setQuestionnaire(null);
    navigate('/dashboard');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await api.post(endpoints.portal.auth.login(), { email, password });

      if (response.success) {
        // Store token and client data immediately
        localStorage.setItem('client_token', response.token);
        localStorage.setItem('client_data', JSON.stringify(response.client));
        localStorage.setItem('account_manager', JSON.stringify(response.account_manager ?? {}));

        const forcePasswordChange =
          (response.client && response.client?.force_password_change === true);
        if (forcePasswordChange) {
          localStorage.setItem(FORCE_PASSWORD_CHANGE_KEY, '1');
        } else {
          localStorage.removeItem(FORCE_PASSWORD_CHANGE_KEY);
        }
        
        // Store refresh token if available
        if (response.refresh_token) {
          localStorage.setItem('client_refresh_token', response.refresh_token);
          console.log('✅ Refresh token stored');
        } else {
          console.warn('⚠️ No refresh token received from login');
        }
        
        setSuccess(
          forcePasswordChange
            ? t('login:success.forcePasswordChange')
            : t('login:success.default')
        );
        
        setTimeout(() => {
          navigate(forcePasswordChange ? '/change-password' : '/dashboard');
        }, 500);
      } else {
        setError(response.error || t('login:errors.loginFailed'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login:errors.network'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setError(t('login:errors.enterEmailFirst'));
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await api.post(endpoints.portal.auth.forgotPassword(), { email });

      if (response.success) {
        setResetEmailSent(true);
        setError('');
      } else {
        setError(response.error || t('login:errors.resetEmailFailed'));
      }
    } catch (err) {
      setError(t('login:errors.resetEmailSendFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="fixed end-4 top-4 z-50">
        <LanguageSwitcher />
      </div>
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
                    <h2 className="h4 mb-4 text-gray-900">
                      {t('login:title', { company: getCompanyName(settings) })}
                    </h2>
                    <p className="text-muted">{t('login:subtitle')}</p>
                  </div>

                  <form onSubmit={handleSubmit}>
                    {error && (
                      <div className="alert alert-danger" role="alert">
                        <i className="fas fa-exclamation-triangle me-2"></i>
                        {error}
                      </div>
                    )}

                    {success && (
                      <div className="alert alert-success" role="alert">
                        <i className="fas fa-check-circle me-2"></i>
                        {success}
                      </div>
                    )}

                    {resetEmailSent && (
                      <div className="alert alert-success" role="alert">
                        <i className="fas fa-check-circle me-2"></i>
                        {t('login:resetEmailSent')}
                      </div>
                    )}

                    <div className="mb-3">
                      <label htmlFor="email" className={`form-label d-block text-start`}>
                        {t('login:emailLabel')}
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">
                          <i className="fas fa-envelope"></i>
                        </span>
                        <input
                          type="email"
                          className={`form-control text-start`}
                          id="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={t('login:emailPlaceholder')}
                          required
                          disabled={loading}
                        />
                      </div>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="password" className={`form-label d-block text-start`}>
                        {t('login:passwordLabel')}
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">
                          <i className="fas fa-lock"></i>
                        </span>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          className={`form-control text-start`}
                          id="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t('login:passwordPlaceholder')}
                          required
                          disabled={loading}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary cursor-pointer w-12"
                          onClick={() => setShowPassword(!showPassword)}
                          disabled={loading}
                          aria-label={showPassword ? t('login:hidePassword') : t('login:showPassword')}
                        >
                          <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                        </button>
                      </div>
                    </div>

                    <div className="mb-3 form-check">
                      <input type="checkbox" className="form-check-input" id="remember" />
                      <label className="form-check-label" htmlFor="remember">
                        {t('login:rememberMe')}
                      </label>
                    </div>

                    <button
                    type="submit"
                    className="btn btn-primary w-100 mb-3 py-2.5" 
                    disabled={loading}
                    >
                      {loading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                          {t('login:signingIn')}
                        </>
                      ) : (
                        <>
                          <i className="fas fa-sign-in-alt me-2"></i>
                          {t('login:signIn')}
                        </>
                      )}
                    </button>

                    <button 
                      type="button" 
                      className="btn btn-success w-100 mb-3 py-2.5" 
                      onClick={() => navigate('/registration')}
                      disabled={loading}
                    >
                      <i className="fas fa-user-plus me-2"></i>
                      {t('login:liveRegistration')}
                    </button>

                    <button 
                      type="button" 
                      className="btn btn-success w-100 mb-3 py-2.5" 
                      onClick={() => navigate('/corporate-registration')}
                      disabled={loading}
                    >
                      <i className="fas fa-user-plus me-2"></i>
                      {t('login:corporateOnboarding')}
                    </button>

                  

                    <div className="text-center">
                      <button 
                        type="button" 
                        className="btn btn-link text-decoration-none" 
                        onClick={handleForgotPassword}
                        disabled={loading}
                      >
                        {t('login:forgotPassword')}
                      </button>
                    </div>
                  </form>

                  <hr className="my-4" />

                  <div className="text-center mt-3">
                    <p className="mb-0 text-center text-muted small">
                      {t('login:supportPrefix')}{' '}
                      <a
                        href={`mailto:${settings?.notifications?.supportTeamEmail || 'support@riverprime.eu'}`}
                        className="text-decoration-none"
                      >
                        {settings?.notifications?.supportTeamEmail || 'support@riverprime.eu'}
                      </a>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* First Login Questionnaire Modal */}
      {showQuestionnaire && questionnaire && (
        <QuestionnaireModal
          questionnaire={questionnaire}
          onComplete={handleQuestionnaireComplete}
          onClose={handleQuestionnaireClose}
        />
      )}
    </>
  );
};

export default Login;
