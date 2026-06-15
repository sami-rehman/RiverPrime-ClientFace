import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useSettings from '../hooks/useSettings';
import { getCompanyName, getCompanyLogo } from '../common/constants';

const CorporateRegistrationSuccess: React.FC = () => {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [searchParams] = useSearchParams();
  const email = searchParams.get('email');

  useEffect(() => {
    // Redirect to login after 10 seconds if user doesn't click
    const timer = setTimeout(() => {
      navigate('/');
    }, 10000);

    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-6 col-lg-5">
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
                  ) : null}
                  
                  <div className="mb-4">
                    <div className="display-1 text-success">
                      <i className="fas fa-check-circle"></i>
                    </div>
                  </div>
                  
                  <h2 className="h3 text-gray-900 mb-2">
                    Corporate Registration Successful!
                  </h2>
                  
                  <p className="text-muted mb-4">
                    Your corporate account registration has been submitted successfully.
                  </p>
                </div>

                <div className="alert alert-info" role="alert">
                  <i className="fas fa-info-circle me-2"></i>
                  <strong>Next Steps:</strong>
                  <p className="mb-0 mt-2">
                    A confirmation email has been sent to <strong>{email}</strong>. 
                    Please check your inbox and follow the verification link.
                  </p>
                </div>

                <div className="bg-light p-3 rounded-lg mb-4">
                  <p className="mb-2">
                    <i className="fas fa-clock text-warning me-2"></i>
                    <strong>Account Status:</strong> Pending Verification
                  </p>
                  <p className="mb-0">
                    <i className="fas fa-user-check text-info me-2"></i>
                    <strong>Verification:</strong> Our team will review your corporate documents
                  </p>
                </div>

                <div className="alert alert-warning" role="alert">
                  <i className="fas fa-exclamation-triangle me-2"></i>
                  <small>
                    Please note that corporate accounts require additional verification 
                    and may take up to 48 hours to be fully activated.
                  </small>
                </div>

                <button
                  onClick={() => navigate('/')}
                  className="btn btn-primary w-100"
                >
                  <i className="fas fa-arrow-left me-2"></i>
                  Return to Login
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CorporateRegistrationSuccess;

