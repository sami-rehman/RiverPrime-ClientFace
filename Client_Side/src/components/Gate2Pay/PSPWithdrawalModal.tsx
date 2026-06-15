import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';
import ReactDOM from 'react-dom';
import { processWithdrawal, PSPCard } from './pspApi';
import {
  clearPaymentIdempotencyKey,
  gate2payWithdrawalIntentScope,
  getOrCreatePaymentIdempotencyKey,
} from '../../utils/paymentIdempotency';

interface PSPWithdrawalModalProps {
  clientId: string;
  cards: PSPCard[];
  currency: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const PSPWithdrawalModal: React.FC<PSPWithdrawalModalProps> = ({
  clientId,
  cards,
  currency,
  onClose,
  onSuccess
}) => {
  const { t } = useTranslation('deposits');
  const portalDir = i18n.language?.startsWith('ar') ? 'rtl' : 'ltr';
  const [selectedCard, setSelectedCard] = useState(cards[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard || !amount || !cardExpiry) {
      setError(t('gate2pay.withdrawModal.errors.requiredFields'));
      return;
    }
    if (!validateExpiry(cardExpiry)) {
      setError(t('gate2pay.withdrawModal.errors.invalidExpiry'));
      return;
    }
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError(t('gate2pay.withdrawModal.errors.validAmount'));
      return;
    }
    setShowConfirmation(true);
  };

  const handleConfirmWithdrawal = async () => {
    setLoading(true);
    setError(null);
    const amountNum = parseFloat(amount);
    const idemScope = gate2payWithdrawalIntentScope(clientId, selectedCard, amountNum, cardExpiry);
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);

    try {
      const result = await processWithdrawal(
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
      } else {
        setShowConfirmation(false);
        setError(result.message || t('gate2pay.withdrawModal.errors.withdrawFailed'));
      }
    } catch (err: unknown) {
      setShowConfirmation(false);
      const e = err as { error_message?: string; message?: string };
      const errorMessage = e.error_message || e.message || t('gate2pay.withdrawModal.errors.processFailed');
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelConfirmation = () => {
    setShowConfirmation(false);
    setError(null);
  };

  return ReactDOM.createPortal((
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" dir={portalDir}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="bg-gradient-to-r from-orange-600 to-orange-700 text-white p-6 rounded-t-2xl">
          <div className="flex justify-between items-center">
            <div>
              <h5 className="font-bold mb-1">
                <i className="fas fa-arrow-up me-2"></i>
                {t('gate2pay.withdrawModal.title')}
              </h5>
              <p className="text-orange-100 text-sm mb-0">
                {showConfirmation ? t('gate2pay.withdrawModal.subtitleConfirm') : t('gate2pay.withdrawModal.subtitleForm')}
              </p>
            </div>
              <i className="fas fa-times text-white hover:text-orange-100 text-2xl leading-none cursor-pointer" onClick={onClose}></i>
          </div>
        </div>

        <div className="p-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl mb-4">
              <i className="fas fa-exclamation-triangle me-2"></i>
              {error}
            </div>
          )}

          {!showConfirmation && (
            <form onSubmit={handleSubmit}>
              <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 mb-4">
                <i className="fas fa-info-circle text-yellow-600 me-2"></i>
                <span className="text-yellow-800 text-sm">
                  {t('gate2pay.withdrawModal.infoProcessing')}
                </span>
              </div>

              <div className="mb-4">
                <label className="block mb-2 font-semibold text-sm">
                  <i className="fas fa-credit-card me-2 text-orange-600"></i>
                  {t('gate2pay.withdrawModal.selectCard')}
                </label>
                <select
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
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
                  <i className="fas fa-dollar-sign me-2 text-orange-600"></i>
                  {t('gate2pay.withdrawModal.amount', { currency })}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t('gate2pay.withdrawModal.amountPlaceholder')}
                  required
                  disabled={loading}
                  dir="ltr"
                />
              </div>

              <div className="mb-6">
                <label className="block mb-2 font-semibold text-sm">
                  <i className="fas fa-calendar me-2 text-orange-600"></i>
                  {t('gate2pay.withdrawModal.cardExpiry')}
                </label>
                <input
                  type="text"
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  value={cardExpiry}
                  onChange={handleExpiryChange}
                  placeholder={t('gate2pay.withdrawModal.expiryPlaceholder')}
                  maxLength={5}
                  required
                  disabled={loading}
                  dir="ltr"
                />
                <p className="text-xs text-gray-500 mt-1">
                  {t('gate2pay.withdrawModal.expiryHint')}
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 border-0 bg-orange-600 text-white rounded-2xl hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
                  disabled={loading}
                >
                  <i className="fas fa-arrow-right me-2"></i>
                  {t('gate2pay.withdrawModal.continue')}
                </button>
                <button
                  type="button"
                  className="px-4 py-2 border-0 bg-gray-100 text-gray-700 rounded-2xl hover:bg-gray-200 transition-colors"
                  onClick={onClose}
                  disabled={loading}
                >
                  {t('gate2pay.withdrawModal.cancel')}
                </button>
              </div>
            </form>
          )}

          {showConfirmation && (
            <div>
              <div className="bg-orange-50 border-2 border-orange-200 rounded-2xl p-5 mb-4">
                <div className="text-center mb-4">
                  <div className="bg-orange-100 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-3">
                    <i className="fas fa-exclamation-triangle text-orange-600 text-2xl"></i>
                  </div>
                  <h6 className="font-bold text-gray-900 mb-2">{t('gate2pay.withdrawModal.confirmTitle')}</h6>
                  <p className="text-gray-600 text-sm">
                    {t('gate2pay.withdrawModal.confirmSubtitle')}
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-4 space-y-3">
                  <div className="flex justify-between items-center pb-3 border-b border-gray-200">
                    <span className="text-gray-600 text-sm">{t('gate2pay.withdrawModal.amountLabel')}</span>
                    <span className="font-bold text-lg text-orange-600" dir="ltr">
                      {amount} {currency}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pb-3 border-b border-gray-200">
                    <span className="text-gray-600 text-sm">{t('gate2pay.withdrawModal.destinationCard')}</span>
                    <span className="font-mono font-semibold" dir="ltr">
                      {cards.find(c => c.id === selectedCard)?.cardNumber}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pb-3 border-b border-gray-200">
                    <span className="text-gray-600 text-sm">{t('gate2pay.withdrawModal.cardExpiryLabel')}</span>
                    <span className="font-semibold" dir="ltr">{cardExpiry}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600 text-sm">{t('gate2pay.withdrawModal.processingTime')}</span>
                    <span className="text-sm">{t('gate2pay.withdrawModal.processingTimeValue')}</span>
                  </div>
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-2xl p-3 mb-4">
                <p className="text-red-800 text-xs mb-0">
                  <i className="fas fa-shield-alt me-2"></i>
                  {t('gate2pay.withdrawModal.irreversible')}
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  className="flex-1 px-4 py-2 border-0 bg-orange-600 text-white rounded-2xl hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
                  onClick={handleConfirmWithdrawal}
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <i className="fas fa-spinner fa-spin me-2"></i>
                      {t('gate2pay.withdrawModal.processing')}
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check me-2"></i>
                      {t('gate2pay.withdrawModal.confirmWithdrawal')}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="px-4 py-2 border-0 bg-gray-100 text-gray-700 rounded-2xl hover:bg-gray-200 transition-colors"
                  onClick={handleCancelConfirmation}
                  disabled={loading}
                >
                  <i className="fas fa-times me-2"></i>
                  {t('gate2pay.withdrawModal.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  ), document.body);
};
