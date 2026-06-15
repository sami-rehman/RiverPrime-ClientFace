import React, { useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useTranslation } from 'react-i18next';

interface PayTabsPaymentModalProps {
  paymentUrl: string;
  onClose: () => void;
  /** Optional title (e.g. "MEPS Payment" for JOD) */
  title?: string;
}

export const PayTabsPaymentModal: React.FC<PayTabsPaymentModalProps> = ({
  paymentUrl,
  onClose,
  title,
}) => {
  const { t } = useTranslation('portal');
  const displayTitle = title ?? t('payTabs.defaultTitle');
  const paymentWindowRef = useRef<Window | null>(null);

  useEffect(() => {
    // Open payment URL in a new window/tab when modal opens
    if (paymentUrl) {
      paymentWindowRef.current = window.open(
        paymentUrl,
        'PayTabsPayment',
        'width=1200,height=800,scrollbars=yes,resizable=yes'
      );

      // Check if popup was blocked
      if (!paymentWindowRef.current || paymentWindowRef.current.closed || typeof paymentWindowRef.current.closed === 'undefined') {
        // If popup was blocked, try to open in same window
        window.location.href = paymentUrl;
      }

      // Cleanup: close the payment window when modal closes
      return () => {
        if (paymentWindowRef.current && !paymentWindowRef.current.closed) {
          // Don't force close, let user complete payment
          // paymentWindowRef.current.close();
        }
      };
    }
  }, [paymentUrl]);

  const handleOpenPayment = () => {
    if (paymentUrl) {
      const newWindow = window.open(
        paymentUrl,
        'PayTabsPayment',
        'width=1200,height=800,scrollbars=yes,resizable=yes'
      );
      
      if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
        // If popup was blocked, open in same window
        window.location.href = paymentUrl;
      } else {
        paymentWindowRef.current = newWindow;
      }
    }
  };

  return ReactDOM.createPortal(
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6 rounded-t-2xl">
          <div className="flex justify-between items-center">
            <div>
              <h5 className="font-bold mb-1">
                <i className="fas fa-credit-card mr-2"></i>
                {displayTitle}
              </h5>
              <p className="text-blue-100 text-sm mb-0">
                {t('payTabs.subtitle')}
              </p>
            </div>
              <i className="fas fa-times text-white hover:text-blue-100 text-2xl leading-none cursor-pointer" onClick={onClose}></i>
          </div>
        </div>

        {/* Body with instructions */}
        <div className="flex-1 p-8 text-center">
          <div className="mb-6">
            <i className="fas fa-external-link-alt text-6xl text-blue-600 mb-4"></i>
            <h3 className="text-xl font-semibold text-gray-800 mb-2">
              {t('payTabs.paymentOpened')}
            </h3>
            <p className="text-gray-600 mb-4">
              {t('payTabs.body1')}
            </p>
            <p className="text-sm text-gray-500 mb-6">
              {t('payTabs.body2')}
            </p>
          </div>
          
          <button
            onClick={handleOpenPayment}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium mb-4"
          >
            <i className="fas fa-external-link-alt mr-2"></i>
            {t('payTabs.openPayment')}
          </button>

          <div className="text-xs text-gray-400">
            <i className="fas fa-info-circle mr-1"></i>
            {t('payTabs.popupHint')}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 bg-gray-50 rounded-b-2xl">
          <div className="flex justify-between items-center">
            <div className="text-sm text-gray-600">
              <i className="fas fa-lock mr-2 text-green-600"></i>
              {displayTitle.includes('MEPS') ? t('payTabs.secureMeps') : t('payTabs.securePayTabs')}
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 border-0 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
            >
              {t('payTabs.close')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

