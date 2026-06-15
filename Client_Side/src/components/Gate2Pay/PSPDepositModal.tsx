import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';
import { processDeposit, PSPCard } from './pspApi';
import ReactDOM from 'react-dom';
import {
  clearPaymentIdempotencyKey,
  gate2payDepositIntentScope,
  getOrCreatePaymentIdempotencyKey,
} from '../../utils/paymentIdempotency';

interface PSPDepositModalProps {
  clientId: string;
  cards: PSPCard[];
  currency: string;
  initialAmount?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const PSPDepositModal: React.FC<PSPDepositModalProps> = ({
  clientId,
  cards,
  currency,
  initialAmount = '',
  onClose,
  onSuccess
}) => {
  const { t } = useTranslation('deposits');
  const portalDir = i18n.language?.startsWith('ar') ? 'rtl' : 'ltr';
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedCard, setSelectedCard] = useState(cards[0]?.id || '');
  const [amount, setAmount] = useState(initialAmount);
  const [cardExpiry, setCardExpiry] = useState('');
  const [otp, setOtp] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [otpAttempts, setOtpAttempts] = useState(0);

  const formatExpiryInput = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (digits.length >= 2) {
      return `${digits.substring(0, 2)}/${digits.substring(2, 4)}`;
    }
    return digits;
  };

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatExpiryInput(e.target.value);
    setCardExpiry(formatted);
  };

  const validateExpiry = (expiry: string): boolean => {
    const match = expiry.match(/^(\d{2})\/(\d{2})$/);
    if (!match) return false;
    const month = parseInt(match[1]);
    const year = parseInt(match[2]) + 2000;
    if (month < 1 || month > 12) return false;
    const now = new Date();
    const expiryDate = new Date(year, month - 1, 1);
    return expiryDate > now;
  };

  const handleRequestOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard || !amount || !cardExpiry) {
      setError(t('gate2pay.depositModal.errors.requiredFields'));
      return;
    }
    if (!validateExpiry(cardExpiry)) {
      setError(t('gate2pay.depositModal.errors.invalidExpiry'));
      return;
    }
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError(t('gate2pay.depositModal.errors.validAmount'));
      return;
    }
    setLoading(true);
    setError(null);

    const idemScope = gate2payDepositIntentScope(clientId, selectedCard, amountNum, cardExpiry);
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);

    try {
      const result = await processDeposit(
        {
          client_id: clientId,
          card_id: selectedCard,
          amount: amountNum,
          currency: currency,
          card_expiry: cardExpiry,
        },
        idemKey
      );

      if (result.success) {
        clearPaymentIdempotencyKey(idemScope);
        onSuccess();
        return;
      }

      if (result.otp_required && result.transaction_id) {
        setTransactionId(result.transaction_id);
        setStep(2);
        setError(null);
        return;
      }

      setError(result.message || t('gate2pay.depositModal.errors.depositNotStarted'));
    } catch (err: unknown) {
      const e = err as { error_message?: string; message?: string };
      const errorMessage = e.error_message || e.message || t('gate2pay.depositModal.errors.otpRequestFailed');
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 4) {
      setError(t('gate2pay.depositModal.errors.validOtp'));
      return;
    }
    if (otpAttempts >= 3) {
      const amountNum = parseFloat(amount);
      if (!isNaN(amountNum) && selectedCard && cardExpiry) {
        clearPaymentIdempotencyKey(gate2payDepositIntentScope(clientId, selectedCard, amountNum, cardExpiry));
      }
      setError(t('gate2pay.depositModal.errors.otpMaxAttempts'));
      return;
    }
    setLoading(true);
    setError(null);

    const amountNum = parseFloat(amount);
    const idemScope = gate2payDepositIntentScope(clientId, selectedCard, amountNum, cardExpiry);
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);

    try {
      const result = await processDeposit(
        {
          client_id: clientId,
          card_id: selectedCard,
          amount: amountNum,
          currency: currency,
          card_expiry: cardExpiry,
          transaction_id: transactionId,
          otp: otp,
        },
        idemKey
      );

      if (result.success) {
        clearPaymentIdempotencyKey(idemScope);
        onSuccess();
      } else {
        setOtpAttempts(otpAttempts + 1);
        setError(result.message || t('gate2pay.depositModal.errors.invalidOtp'));
        setOtp('');
      }
    } catch (err: unknown) {
      setOtpAttempts(otpAttempts + 1);
      const e = err as { error_message?: string; message?: string };
      const errorMessage = e.error_message || e.message || t('gate2pay.depositModal.errors.verifyOtpFailed');
      setError(errorMessage);
      setOtp('');
    } finally {
      setLoading(false);
    }
  };

  const handleBackToStep1 = () => {
    const amountNum = parseFloat(amount);
    if (!isNaN(amountNum) && selectedCard && cardExpiry) {
      clearPaymentIdempotencyKey(gate2payDepositIntentScope(clientId, selectedCard, amountNum, cardExpiry));
    }
    setStep(1);
    setOtp('');
    setTransactionId('');
    setOtpAttempts(0);
    setError(null);
  };

  return ReactDOM.createPortal((
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" dir={portalDir}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="bg-gradient-to-r from-green-600 to-green-700 text-white p-6 rounded-t-2xl">
          <div className="flex justify-between items-center">
            <div>
              <h5 className="font-bold mb-1">
                <i className="fas fa-arrow-down me-2"></i>
                {t('gate2pay.depositModal.title')}
              </h5>
              <p className="text-green-100 text-sm mb-0">
                {step === 1 ? t('gate2pay.depositModal.subtitleStep1') : t('gate2pay.depositModal.subtitleStep2')}
              </p>
            </div>
            <i className="fas fa-times text-white hover:text-green-100 text-2xl leading-none cursor-pointer" onClick={onClose}></i>
          </div>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-center mb-6">
            <div className="flex items-center">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold ${
                step === 1 ? 'bg-green-600 text-white' : 'bg-green-100 text-green-600'
              }`}>
                {step > 1 ? <i className="fas fa-check text-sm"></i> : '1'}
              </div>
              <div className={`w-16 h-1 ${step === 2 ? 'bg-green-600' : 'bg-gray-300'}`}></div>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold ${
                step === 2 ? 'bg-green-600 text-white' : 'bg-gray-300 text-gray-600'
              }`}>
                2
              </div>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl mb-4">
              <i className="fas fa-exclamation-triangle me-2"></i>
              {error}
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleRequestOTP}>
              <div className="mb-4">
                <label className="block mb-2 font-semibold text-sm">
                  <i className="fas fa-credit-card me-2 text-green-600"></i>
                  {t('gate2pay.depositModal.selectCard')}
                </label>
                <select
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  value={selectedCard}
                  onChange={(e) => setSelectedCard(e.target.value)}
                  required
                  disabled={loading}
                >
                  {cards.map((card) => (
                    <option key={card.id} value={card.id}>
                      {card.cardNumber}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-4">
                <label className="block mb-2 font-semibold text-sm">
                  <i className="fas fa-dollar-sign me-2 text-green-600"></i>
                  {t('gate2pay.depositModal.amount', { currency })}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t('gate2pay.depositModal.amountPlaceholder')}
                  required
                  disabled={loading}
                  dir="ltr"
                />
              </div>

              <div className="mb-6">
                <label className="block mb-2 font-semibold text-sm">
                  <i className="fas fa-calendar me-2 text-green-600"></i>
                  {t('gate2pay.depositModal.cardExpiry')}
                </label>
                <input
                  type="text"
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  value={cardExpiry}
                  onChange={handleExpiryChange}
                  placeholder={t('gate2pay.depositModal.expiryPlaceholder')}
                  maxLength={5}
                  required
                  disabled={loading}
                  dir="ltr"
                />
                <p className="text-xs text-gray-500 mt-1">
                  {t('gate2pay.depositModal.expiryHint')}
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 border-0 bg-green-600 text-white rounded-2xl hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <i className="fas fa-spinner fa-spin me-2"></i>
                      {t('gate2pay.depositModal.processing')}
                    </>
                  ) : (
                    <>
                      <i className="fas fa-paper-plane me-2"></i>
                      {t('gate2pay.depositModal.requestOtp')}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="px-4 py-2 border-0 bg-gray-100 text-gray-700 rounded-2xl hover:bg-gray-200 transition-colors"
                  onClick={onClose}
                  disabled={loading}
                >
                  {t('gate2pay.depositModal.cancel')}
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleSubmitOTP}>
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-4">
                <i className="fas fa-info-circle text-blue-600 me-2"></i>
                <span className="text-blue-800 text-sm">
                  {t('gate2pay.depositModal.otpInfo')}
                </span>
              </div>

              <div className="mb-4">
                <label className="block mb-2 font-semibold text-sm">
                  <i className="fas fa-key me-2 text-green-600"></i>
                  {t('gate2pay.depositModal.enterOtp')}
                </label>
                <input
                  type="text"
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 text-center text-2xl tracking-widest font-mono"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder={t('gate2pay.depositModal.otpPlaceholder')}
                  maxLength={6}
                  required
                  disabled={loading || otpAttempts >= 3}
                  autoFocus
                  dir="ltr"
                />
                <p className="text-xs text-gray-500 mt-2 text-center">
                  {t('gate2pay.depositModal.attemptsRemaining', { remaining: 3 - otpAttempts })}
                </p>
              </div>

              <div className="bg-gray-50 rounded-2xl p-3 mb-6">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">{t('gate2pay.depositModal.summaryAmount')}</span>
                  <span className="font-semibold" dir="ltr">{amount} {currency}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">{t('gate2pay.depositModal.summaryCard')}</span>
                  <span className="font-mono" dir="ltr">
                    {cards.find(c => c.id === selectedCard)?.cardNumber}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 border-0 bg-green-600 text-white rounded-2xl hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
                  disabled={loading || otpAttempts >= 3}
                >
                  {loading ? (
                    <>
                      <i className="fas fa-spinner fa-spin me-2"></i>
                      {t('gate2pay.depositModal.verifying')}
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check me-2"></i>
                      {t('gate2pay.depositModal.confirmDeposit')}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="px-4 py-2 border-0 bg-gray-100 text-gray-700 rounded-2xl hover:bg-gray-200 transition-colors"
                  onClick={handleBackToStep1}
                  disabled={loading}
                >
                  <i className="fas fa-arrow-left me-2"></i>
                  {t('gate2pay.depositModal.back')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  ), document.body);
};
