import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import '../../styles/BankAccountForm.css';
import { COUNTRIES } from '../../common/constants';

interface BankAccount {
  iban: string;
  swiftCode: string;
  bankName: string;
  bankAddress: string;
  stateProvince: string;
  zipCode: string;
  beneficiaryFirstName: string;
  beneficiaryLastName: string;
  beneficiaryAddress: string;
  beneficiaryCountry: string;
  beneficiaryStateProvince: string;
  beneficiaryZipCode: string;
  country: string;
}

interface BankAccountFormProps {
  onSave: (account: BankAccount, password: string, file?: File | null) => void;
  onCancel: () => void;
}

const BankAccountForm: React.FC<BankAccountFormProps> = ({ onSave, onCancel }) => {
  const { t } = useTranslation('deposits');
  const [formData, setFormData] = useState<BankAccount>({
    iban: '',
    swiftCode: '',
    bankName: '',
    bankAddress: '',
    stateProvince: '',
    zipCode: '',
    beneficiaryFirstName: 'Salam', // Default from attachment
    beneficiaryLastName: 'Test', // Default from attachment
    beneficiaryAddress: '',
    beneficiaryCountry: '',
    beneficiaryStateProvince: '',
    beneficiaryZipCode: '',
    country: 'Jordan' // Default from attachment
  });

  const [sameAsAccountInfo, setSameAsAccountInfo] = useState(false);
  const [password, setPassword] = useState('');
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(false);

  const countries = COUNTRIES.map(c => c.country);

  const handleInputChange = (field: keyof BankAccount, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSameAsAccountInfoChange = (checked: boolean) => {
    setSameAsAccountInfo(checked);
    if (checked) {
      // In a real app, you would get this from user profile/context
      setFormData(prev => ({
        ...prev,
        beneficiaryFirstName: 'Salam',
        beneficiaryLastName: 'Test',
        beneficiaryAddress: prev.bankAddress,
        beneficiaryCountry: prev.country,
        beneficiaryStateProvince: prev.stateProvince,
        beneficiaryZipCode: prev.zipCode
      }));
    }
  };

  const handleSubmit = () => {
    // Validate required fields
    if (!formData.iban || !formData.swiftCode || !formData.bankName || !formData.country) {
      alert(t('bankAccountForm.alerts.requiredFields'));
      return;
    }

    if (!formData.beneficiaryFirstName || !formData.beneficiaryLastName) {
      alert(t('bankAccountForm.alerts.beneficiaryRequired'));
      return;
    }

    setShowPasswordPrompt(true);
  };

  const handlePasswordSubmit = () => {
    if (!password) {
      alert(t('bankAccountForm.alerts.passwordRequired'));
      return;
    }

    // Call the onSave callback with form data, password, and optional file
    onSave(formData, password, selectedFile);
    setShowPasswordPrompt(false);
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Check file type
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 
                           'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      
      if (!allowedTypes.includes(file.type)) {
        alert(t('bankAccountForm.alerts.invalidFileType'));
        return;
      }
      
      // Check file size (10MB max)
      if (file.size > 10 * 1024 * 1024) {
        alert(t('bankAccountForm.alerts.fileTooLarge'));
        return;
      }
      
      setSelectedFile(file);
    }
  };

  const handleUploadClick = () => {
    document.getElementById('document-upload')?.click();
  };

  return (
    <div className="bank-account-modal-overlay bg-black bg-opacity-50">
      <div className="bank-account-modal">
        <div className="modal-header">
          <h5 className="modal-title">{t('bankAccountForm.modalTitle')}</h5>
          <i className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600" onClick={onCancel}></i>
        </div>

        <div className="modal-body">
          {!showPasswordPrompt ? (
            <>
              {/* Bank Information Section */}
              <div className="form-section">
                <h6 className="section-title">{t('bankAccountForm.sectionBank')}</h6>
                
                <div className="row mb-3">
                  <div className="col-12">
                    <label className="form-label">{t('bankAccountForm.country')}</label>
                    <select 
                      className="form-select"
                      value={formData.country}
                      onChange={(e) => handleInputChange('country', e.target.value)}
                    >
                      {countries.map(country => (
                        <option key={country} value={country}>{country}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="row mb-3">
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.iban')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.iban}
                      onChange={(e) => handleInputChange('iban', e.target.value)}
                      placeholder={t('bankAccountForm.ibanPlaceholder')}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.swift')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.swiftCode}
                      onChange={(e) => handleInputChange('swiftCode', e.target.value)}
                      placeholder={t('bankAccountForm.swiftPlaceholder')}
                    />
                  </div>
                </div>

                <div className="row mb-3">
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.bankName')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.bankName}
                      onChange={(e) => handleInputChange('bankName', e.target.value)}
                      placeholder={t('bankAccountForm.bankNamePlaceholder')}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.bankAddress')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.bankAddress}
                      onChange={(e) => handleInputChange('bankAddress', e.target.value)}
                      placeholder={t('bankAccountForm.bankAddressPlaceholder')}
                    />
                  </div>
                </div>

                <div className="row mb-3">
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.stateProvince')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.stateProvince}
                      onChange={(e) => handleInputChange('stateProvince', e.target.value)}
                      placeholder={t('bankAccountForm.statePlaceholder')}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.zipCode')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.zipCode}
                      onChange={(e) => handleInputChange('zipCode', e.target.value)}
                      placeholder={t('bankAccountForm.zipPlaceholder')}
                    />
                  </div>
                </div>
              </div>

              {/* Beneficiary Information Section */}
              <div className="form-section">
                <h6 className="section-title">{t('bankAccountForm.sectionBeneficiary')}</h6>
                
                <div className="form-check mb-3">
                  <input 
                    className="form-check-input" 
                    type="checkbox" 
                    id="sameAsAccountInfo"
                    checked={sameAsAccountInfo}
                    onChange={(e) => handleSameAsAccountInfoChange(e.target.checked)}
                  />
                  <label className="form-check-label" htmlFor="sameAsAccountInfo">
                    {t('bankAccountForm.sameAsAccount')}
                  </label>
                </div>

                <div className="row mb-3">
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.beneficiaryFirstName')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.beneficiaryFirstName}
                      onChange={(e) => handleInputChange('beneficiaryFirstName', e.target.value)}
                      placeholder={t('bankAccountForm.firstNamePlaceholder')}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">{t('bankAccountForm.beneficiaryLastName')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.beneficiaryLastName}
                      onChange={(e) => handleInputChange('beneficiaryLastName', e.target.value)}
                      placeholder={t('bankAccountForm.lastNamePlaceholder')}
                    />
                  </div>
                </div>

                <div className="row mb-3">
                  <div className="col-12">
                    <label className="form-label">{t('bankAccountForm.address')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.beneficiaryAddress}
                      onChange={(e) => handleInputChange('beneficiaryAddress', e.target.value)}
                      placeholder={t('bankAccountForm.addressPlaceholder')}
                    />
                  </div>
                </div>

                <div className="row mb-3">
                  <div className="col-md-4">
                    <label className="form-label">{t('bankAccountForm.country')}</label>
                    <select 
                      className="form-select"
                      value={formData.beneficiaryCountry}
                      onChange={(e) => handleInputChange('beneficiaryCountry', e.target.value)}
                    >
                      <option value="">{t('creditCardForm.countrySelect')}</option>
                      {countries.map(country => (
                        <option key={country} value={country}>{country}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label">{t('bankAccountForm.stateProvince')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.beneficiaryStateProvince}
                      onChange={(e) => handleInputChange('beneficiaryStateProvince', e.target.value)}
                      placeholder={t('bankAccountForm.statePlaceholder')}
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label">{t('bankAccountForm.zipCode')}</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.beneficiaryZipCode}
                      onChange={(e) => handleInputChange('beneficiaryZipCode', e.target.value)}
                      placeholder={t('bankAccountForm.zipPlaceholder')}
                    />
                  </div>
                </div>

                <div className="upload-section mb-3">
                  <input
                    type="file"
                    id="document-upload"
                    style={{ display: 'none' }}
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={handleFileSelect}
                  />
                  <button 
                    type="button" 
                    className="btn btn-outline-primary"
                    onClick={handleUploadClick}
                    disabled={uploadProgress}
                  >
                    <i className="fas fa-upload me-2"></i>
                    {selectedFile ? t('bankAccountForm.uploadChange') : t('bankAccountForm.upload')}
                  </button>
                  {selectedFile && (
                    <div className="mt-2">
                      <small className="text-success">
                        <i className="fas fa-check me-1"></i>
                        {t('bankAccountForm.selectedFile', {
                          name: selectedFile.name,
                          size: (selectedFile.size / 1024 / 1024).toFixed(2),
                        })}
                      </small>
                    </div>
                  )}
                  <small className="form-text text-muted d-block mt-1">
                    {t('bankAccountForm.uploadHint')}
                  </small>
                </div>
              </div>
            </>
          ) : (
            /* Password Prompt */
            <div className="password-prompt text-center">
              <div className="alert alert-info">
                <p className="mb-3">{t('bankAccountForm.passwordPrompt')}</p>
                <div className="password-input-container">
                  <input
                    type="password"
                    className="form-control"
                    placeholder={t('bankAccountForm.passwordPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handlePasswordSubmit()}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {!showPasswordPrompt ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onCancel}>
                {t('bankAccountForm.close')}
              </button>
              <button type="button" className="btn btn-warning" onClick={handleSubmit}>
                {t('bankAccountForm.submit')}
              </button>
            </>
          ) : (
            <>
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={() => setShowPasswordPrompt(false)}
              >
                {t('bankAccountForm.back')}
              </button>
              <button type="button" className="btn btn-warning" onClick={handlePasswordSubmit}>
                {t('bankAccountForm.submit')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default BankAccountForm;