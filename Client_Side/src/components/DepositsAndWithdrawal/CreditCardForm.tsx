import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import '../../styles/CreditCardForm.css';
import { COUNTRIES } from '../../common/constants';

export interface CreditCard {
  id?: string;
  cardNumber: string;
  cardHolderName: string;
  cardType: string;
  expirationMonth: string;
  expirationYear: string;
  cardPhotoFront?: File | string; // Front side photo of the card
  // Billing Information
  email: string;
  address: string;
  city: string;
  country: string;
  zipCode: string;
  phone: string;
  // Internal fields
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  approvalReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type AccountBillingDefaults = Partial<
  Pick<CreditCard, 'email' | 'phone' | 'address' | 'city' | 'country' | 'zipCode'>
>;

interface CreditCardFormProps {
  onSave: (creditCard: Omit<CreditCard, 'id' | 'createdAt' | 'updatedAt'>, password: string) => Promise<void>;
  onCancel: () => void;
  /** When set, stacks above high-z UI (e.g. sidebar action center at 10050). */
  stackZIndex?: number;
  /** Filled when the user checks "Same as Account Information" (known fields only). */
  accountBillingDefaults?: AccountBillingDefaults;
}

const CreditCardForm: React.FC<CreditCardFormProps> = ({
  onSave,
  onCancel,
  stackZIndex,
  accountBillingDefaults,
}) => {
  const { t } = useTranslation('deposits');
  const [formData, setFormData] = useState<Omit<CreditCard, 'id' | 'createdAt' | 'updatedAt'>>({
    cardNumber: '',
    cardHolderName: '',
    cardType: '',
    expirationMonth: '',
    expirationYear: '',
    cardPhotoFront: undefined,
    email: '',
    address: '',
    city: '',
    country: '',
    zipCode: '',
    phone: '',
    approvalStatus: 'pending'
  });

  const [password, setPassword] = useState('');
  const [sameAsAccount, setSameAsAccount] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{[key: string]: string}>({});

  // Get current year and next 20 years for expiration
  const currentYear = new Date().getFullYear();
  const years = Array.from({length: 20}, (_, i) => currentYear + i);
  const months = [
    '01', '02', '03', '04', '05', '06',
    '07', '08', '09', '10', '11', '12'
  ];

  const countries = COUNTRIES.map(c => c.country);

  const cardTypes = [
    'Visa', 
    'Mastercard', 
    // 'Gate To Pay', // We don't support Gate To Pay yet Because we required gate2pay customerID/uniqueId to make transactions.
  ];

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const formatCardNumber = (value: string) => {
    // Remove all non-digits
    const cleaned = value.replace(/\D/g, '');
    // Add spaces every 4 digits
    const formatted = cleaned.replace(/(\d{4})(?=\d)/g, '$1 ');
    return formatted;
  };

  const handleCardNumberChange = (value: string) => {
    const formatted = formatCardNumber(value);
    if (formatted.replace(/\s/g, '').length <= 16) {
      handleInputChange('cardNumber', formatted);
    }
  };

  const handleFileUpload = (file: File | null) => {
    setFormData(prev => ({ ...prev, cardPhotoFront: file || undefined }));
    // Clear error when user uploads a file
    if (errors.cardPhotoFront) {
      setErrors(prev => ({ ...prev, cardPhotoFront: '' }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: {[key: string]: string} = {};

    // Card Number validation
    const cardNumberDigits = formData.cardNumber.replace(/\s/g, '');
    if (!cardNumberDigits) {
      newErrors.cardNumber = t('creditCardForm.validation.cardNumberRequired');
    } else if (cardNumberDigits.length < 13 || cardNumberDigits.length > 19) {
      newErrors.cardNumber = t('creditCardForm.validation.cardNumberInvalid');
    }

    // Card Holder Name
    if (!formData.cardHolderName.trim()) {
      newErrors.cardHolderName = t('creditCardForm.validation.holderRequired');
    }

    // Card Type
    if (!formData.cardType) {
      newErrors.cardType = t('creditCardForm.validation.typeRequired');
    }

    // Card Photo Front
    if (!formData.cardPhotoFront) {
      newErrors.cardPhotoFront = t('creditCardForm.validation.photoRequired');
    } else if (formData.cardPhotoFront instanceof File) {
      const maxSize = 5 * 1024 * 1024; // 5MB
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
      
      if (formData.cardPhotoFront.size > maxSize) {
        newErrors.cardPhotoFront = t('creditCardForm.validation.photoSize');
      } else if (!allowedTypes.includes(formData.cardPhotoFront.type)) {
        newErrors.cardPhotoFront = t('creditCardForm.validation.photoTypes');
      }
    }

    // Expiration
    if (!formData.expirationMonth) {
      newErrors.expirationMonth = t('creditCardForm.validation.monthRequired');
    }
    if (!formData.expirationYear) {
      newErrors.expirationYear = t('creditCardForm.validation.yearRequired');
    }

    // Check if card is expired
    if (formData.expirationMonth && formData.expirationYear) {
      const expDate = new Date(parseInt(formData.expirationYear), parseInt(formData.expirationMonth) - 1);
      const now = new Date();
      if (expDate < now) {
        newErrors.expirationDate = t('creditCardForm.validation.expired');
      }
    }

    // Billing Information
    if (!formData.email.trim()) {
      newErrors.email = t('creditCardForm.validation.emailRequired');
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = t('creditCardForm.validation.emailInvalid');
    }

    if (!formData.address.trim()) {
      newErrors.address = t('creditCardForm.validation.addressRequired');
    }

    if (!formData.city.trim()) {
      newErrors.city = t('creditCardForm.validation.cityRequired');
    }

    if (!formData.country) {
      newErrors.country = t('creditCardForm.validation.countryRequired');
    }

    if (!formData.zipCode.trim()) {
      newErrors.zipCode = t('creditCardForm.validation.zipRequired');
    }

    if (!formData.phone.trim()) {
      newErrors.phone = t('creditCardForm.validation.phoneRequired');
    }

    // Password
    if (!password.trim()) {
      newErrors.password = t('creditCardForm.validation.passwordRequired');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      await onSave(formData, password);
    } catch (error) {
      console.error('Error saving credit card:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSameAsAccountChange = (checked: boolean) => {
    setSameAsAccount(checked);
    if (checked && accountBillingDefaults) {
      setFormData((prev) => ({
        ...prev,
        email: accountBillingDefaults.email ?? prev.email,
        phone: accountBillingDefaults.phone ?? prev.phone,
        address: accountBillingDefaults.address ?? prev.address,
        city: accountBillingDefaults.city ?? prev.city,
        country: accountBillingDefaults.country ?? prev.country,
        zipCode: accountBillingDefaults.zipCode ?? prev.zipCode,
      }));
    }
  };

  return (
    <div
      className="modal fade show bg-black bg-opacity-50"
      style={{
        display: 'block',
        ...(stackZIndex != null ? { zIndex: stackZIndex } : {}),
      }}
    >
      <div className="modal-dialog modal-lg modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">
              <i className="fas fa-credit-card me-2"></i>
              {t('creditCardForm.modalTitle')}
            </h5>
            <i className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600" onClick={onCancel}></i>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="modal-body text-xs">
              {/* Card Information */}
              <div className="row mb-2">
                <div className="col-md-4">
                  <label className="form-label">{t('creditCardForm.cardNumber')}</label>
                  <input
                    type="text"
                    className={`form-control ${errors.cardNumber ? 'is-invalid' : ''}`}
                    placeholder={t('creditCardForm.cardNumberPlaceholder')}
                    value={formData.cardNumber}
                    onChange={(e) => handleCardNumberChange(e.target.value)}
                  />
                  {errors.cardNumber && <div className="invalid-feedback">{errors.cardNumber}</div>}
                </div>

                <div className="col-md-4">
                  <label className="form-label">{t('creditCardForm.cardHolder')}</label>
                  <input
                    type="text"
                    className={`form-control ${errors.cardHolderName ? 'is-invalid' : ''}`}
                    value={formData.cardHolderName}
                    onChange={(e) => handleInputChange('cardHolderName', e.target.value)}
                  />
                  {errors.cardHolderName && <div className="invalid-feedback">{errors.cardHolderName}</div>}
                </div>

                <div className="col-md-4">
                  <label className="form-label">{t('creditCardForm.cardType')}</label>
                  <select
                    className={`form-select ${errors.cardType ? 'is-invalid' : ''}`}
                    value={formData.cardType}
                    onChange={(e) => handleInputChange('cardType', e.target.value)}
                  >
                    <option value="">{t('creditCardForm.cardTypePlaceholder')}</option>
                    {cardTypes.map(type => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                  {errors.cardType && <div className="invalid-feedback">{errors.cardType}</div>}
                </div>
              </div>

              <div className="row mb-2">
                <div className="col-md-12">
                  <label className="form-label">{t('creditCardForm.photoLabel')}</label>
                  <input
                    type="file"
                    className={`form-control ${errors.cardPhotoFront ? 'is-invalid' : ''}`}
                    accept="image/jpeg,image/jpg,image/png,image/gif"
                    onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
                  />
                  <div className="form-text">{t('creditCardForm.photoHint')}</div>
                  {errors.cardPhotoFront && <div className="invalid-feedback">{errors.cardPhotoFront}</div>}
                  {formData.cardPhotoFront && (
                    <div className="mt-2">
                      <small className="text-success">
                        {formData.cardPhotoFront instanceof File
                          ? t('creditCardForm.photoUploaded', { name: formData.cardPhotoFront.name })
                          : t('creditCardForm.photoUploaded', { name: t('creditCardForm.photoUploadedGeneric') })}
                      </small>
                    </div>
                  )}
                </div>
              </div>

              <div className="row mb-2">
                <div className="col-md-6">
                  <label className="form-label">{t('creditCardForm.expiration')}</label>
                  <div className="row">
                    <div className="col-6">
                      <select
                        className={`form-select ${errors.expirationMonth ? 'is-invalid' : ''}`}
                        value={formData.expirationMonth}
                        onChange={(e) => handleInputChange('expirationMonth', e.target.value)}
                      >
                        <option value="">{t('creditCardForm.monthPlaceholder')}</option>
                        {months.map(month => (
                          <option key={month} value={month}>{month}</option>
                        ))}
                      </select>
                      {errors.expirationMonth && <div className="invalid-feedback">{errors.expirationMonth}</div>}
                    </div>
                    <div className="col-6">
                      <select
                        className={`form-select ${errors.expirationYear ? 'is-invalid' : ''}`}
                        value={formData.expirationYear}
                        onChange={(e) => handleInputChange('expirationYear', e.target.value)}
                      >
                        <option value="">{t('creditCardForm.yearPlaceholder')}</option>
                        {years.map(year => (
                          <option key={year} value={year.toString()}>{year}</option>
                        ))}
                      </select>
                      {errors.expirationYear && <div className="invalid-feedback">{errors.expirationYear}</div>}
                    </div>
                  </div>
                  {errors.expirationDate && <div className="text-danger small mt-1">{errors.expirationDate}</div>}
                </div>
              </div>

              {/* Billing Information */}
              <h6 className="mt-2 mb-2">{t('creditCardForm.billingTitle')}</h6>
              
              <div className="form-check mb-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="sameAsAccount"
                  checked={sameAsAccount}
                  onChange={(e) => handleSameAsAccountChange(e.target.checked)}
                />
                <label className="form-check-label" htmlFor="sameAsAccount">
                  {t('creditCardForm.sameAsAccount')}
                </label>
              </div>

              <div className="row mb-2">
                <div className="col-md-6">
                  <label className="form-label">{t('creditCardForm.email')}</label>
                  <input
                    type="email"
                    className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                    value={formData.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                  />
                  {errors.email && <div className="invalid-feedback">{errors.email}</div>}
                </div>

                <div className="col-md-6">
                  <label className="form-label">{t('creditCardForm.address')}</label>
                  <input
                    type="text"
                    className={`form-control ${errors.address ? 'is-invalid' : ''}`}
                    value={formData.address}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                  />
                  {errors.address && <div className="invalid-feedback">{errors.address}</div>}
                </div>
              </div>

              <div className="row mb-2">
                <div className="col-md-4">
                  <label className="form-label">{t('creditCardForm.city')}</label>
                  <input
                    type="text"
                    className={`form-control ${errors.city ? 'is-invalid' : ''}`}
                    value={formData.city}
                    onChange={(e) => handleInputChange('city', e.target.value)}
                  />
                  {errors.city && <div className="invalid-feedback">{errors.city}</div>}
                </div>

                <div className="col-md-4">
                  <label className="form-label">{t('creditCardForm.country')}</label>
                  <select
                    className={`form-select ${errors.country ? 'is-invalid' : ''}`}
                    value={formData.country}
                    onChange={(e) => handleInputChange('country', e.target.value)}
                  >
                    <option value="">{t('creditCardForm.countrySelect')}</option>
                    {countries.map(country => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>
                  {errors.country && <div className="invalid-feedback">{errors.country}</div>}
                </div>

                <div className="col-md-4">
                  <label className="form-label">{t('creditCardForm.zip')}</label>
                  <input
                    type="text"
                    className={`form-control ${errors.zipCode ? 'is-invalid' : ''}`}
                    value={formData.zipCode}
                    onChange={(e) => handleInputChange('zipCode', e.target.value)}
                  />
                  {errors.zipCode && <div className="invalid-feedback">{errors.zipCode}</div>}
                </div>
              </div>

              <div className="row mb-2">
                <div className="col-md-6">
                  <label className="form-label">{t('creditCardForm.phone')}</label>
                  <input
                    type="tel"
                    className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
                    placeholder={t('creditCardForm.phonePlaceholder')}
                    value={formData.phone}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                  />
                  {errors.phone && <div className="invalid-feedback">{errors.phone}</div>}
                </div>
              </div>

              {/* Password Confirmation */}
              <div className="bg-light p-3 rounded">
                <p className="mb-2 text-center">
                  <strong>{t('creditCardForm.passwordPrompt')}</strong>
                </p>
                <div className="row justify-content-center">
                  <div className="col-md-6">
                    <input
                      type="password"
                      className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                      placeholder={t('creditCardForm.passwordPlaceholder')}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    {errors.password && <div className="invalid-feedback">{errors.password}</div>}
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onCancel}
                disabled={loading}
              >
                {t('creditCardForm.close')}
              </button>
              <button
                type="submit"
                className="btn btn-warning text-white"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                    {t('creditCardForm.processing')}
                  </>
                ) : (
                  t('creditCardForm.submit')
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default CreditCardForm;