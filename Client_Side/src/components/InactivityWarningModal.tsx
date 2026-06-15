import React from 'react';
import { useTranslation } from 'react-i18next';
import '../styles/InactivityModal.css';

interface InactivityWarningModalProps {
  /** Whether to show the modal */
  show: boolean;
  /** Seconds remaining before session expires */
  secondsRemaining: number;
  /** Callback when user wants to continue session */
  onContinue: () => void;
  /** Callback when user wants to logout */
  onLogout: () => void;
}

const InactivityWarningModal: React.FC<InactivityWarningModalProps> = ({
  show,
  secondsRemaining,
  onContinue,
  onLogout,
}) => {
  const { t } = useTranslation('portal');
  if (!show) return null;

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Determine color based on time remaining
  const getProgressColor = (): string => {
    if (secondsRemaining > 30) return 'bg-warning';
    if (secondsRemaining > 10) return 'bg-warning';
    return 'bg-danger';
  };

  // Calculate progress percentage
  const progressPercentage = (secondsRemaining / 60) * 100;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="modal-backdrop fade show inactivity-modal" 
        style={{ zIndex: 9998 }}
      />
      
      {/* Modal */}
      <div
        className="modal fade show inactivity-modal"
        style={{
          display: 'block',
          zIndex: 9999,
        }}
        tabIndex={-1}
        role="dialog"
        aria-labelledby="inactivityWarningModal"
        aria-modal="true"
      >
        <div className="modal-dialog modal-dialog-centered" role="document">
          <div className="modal-content shadow-lg">
            {/* Header */}
            <div className="modal-header bg-warning text-dark border-0">
              <h5 className="modal-title d-flex align-items-center fw-bold">
                <i className="fas fa-exclamation-triangle me-2 warning-icon-shake"></i>
                {t('inactivity.title')}
              </h5>
            </div>

            {/* Body */}
            <div className="modal-body text-center py-4">
              <div className="mb-4">
                <i className={`fas fa-clock fa-4x text-warning mb-3 ${secondsRemaining <= 10 ? 'clock-icon' : ''}`}></i>
                <h4 className="mb-3 fw-semibold">{t('inactivity.sessionExpiring')}</h4>
                <p className="text-muted">
                  {t('inactivity.logoutWarning')}
                </p>
              </div>

              {/* Countdown Display */}
              <div className="mb-4">
                <div 
                  className={`display-3 fw-bold ${
                    secondsRemaining <= 10 
                      ? 'text-danger countdown-critical' 
                      : secondsRemaining <= 30 
                        ? 'text-warning countdown-pulse' 
                        : 'text-warning'
                  }`}
                  style={{
                    fontSize: '4rem',
                    fontFamily: 'monospace',
                    letterSpacing: '0.1em',
                  }}
                >
                  {formatTime(secondsRemaining)}
                </div>
                <small className="text-muted fw-semibold">{t('inactivity.minutesSeconds')}</small>
              </div>

              {/* Progress Bar */}
              <div className="progress mb-4 shadow-sm" style={{ height: '12px', borderRadius: '10px' }}>
                <div
                  className={`progress-bar progress-bar-striped progress-bar-animated ${getProgressColor()} ${
                    secondsRemaining <= 10 ? 'progress-critical' : ''
                  }`}
                  role="progressbar"
                  style={{ 
                    width: `${progressPercentage}%`,
                    borderRadius: '10px',
                  }}
                  aria-valuenow={progressPercentage}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>

              {/* Instructions */}
              <div className="alert alert-info mb-0 border-0 shadow-sm">
                <i className="fas fa-info-circle me-2"></i>
                <strong>{t('inactivity.instructionLead')}</strong>
                <br />
                <small>{t('inactivity.instructionDetail')}</small>
              </div>
            </div>

            {/* Footer */}
            <div className="modal-footer justify-content-between border-0 pt-0">
              <button
                type="button"
                className="btn btn-outline-secondary px-4 py-2"
                onClick={onLogout}
              >
                <i className="fas fa-sign-out-alt me-2"></i>
                {t('inactivity.logoutNow')}
              </button>
              <button
                type="button"
                className="btn btn-primary px-4 py-2 shadow-sm"
                onClick={onContinue}
                autoFocus
              >
                <i className="fas fa-check-circle me-2"></i>
                {t('inactivity.continueSession')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default InactivityWarningModal;

