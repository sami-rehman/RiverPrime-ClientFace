import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';

// Extend Window interface for HyperPay widget
declare global {
  interface Window {
    wpwl?: any;
  }
}

interface HyperPayPaymentModalProps {
  paymentUrl: string;
  onClose: () => void;
}

export const HyperPayPaymentModal: React.FC<HyperPayPaymentModalProps> = ({
  paymentUrl,
  onClose
}) => {
  const widgetContainerRef = useRef<HTMLDivElement>(null);
  const scriptLoadedRef = useRef<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!paymentUrl || scriptLoadedRef.current) {
      return;
    }

    // Check if the payment URL is a JavaScript file
    const isScriptUrl = paymentUrl.includes('.js') || paymentUrl.includes('paymentWidgets');
    
    if (isScriptUrl) {
      // Load the HyperPay payment widget script
      const loadWidget = () => {
        try {
          setIsLoading(true);
          setLoadError(null);

          // Remove any existing script and widget elements
          const existingScript = document.getElementById('hyperpay-widget-script');
          if (existingScript) {
            existingScript.remove();
          }

          // Remove any existing HyperPay widget containers
          const existingWidget = document.querySelector('.wpwl-form, .wpwl-wrapper, [id*="wpwl"]');
          if (existingWidget && existingWidget.parentNode) {
            existingWidget.parentNode.removeChild(existingWidget);
          }

          // Clear and prepare the container
          if (widgetContainerRef.current) {
            widgetContainerRef.current.innerHTML = '<form class="paymentWidgets" data-brands="VISA MASTER AMEX"></form>';
          }

          // Create and load the script
          const script = document.createElement('script');
          script.id = 'hyperpay-widget-script';
          script.src = paymentUrl;
          script.async = true;
          script.type = 'text/javascript';
          script.charset = 'UTF-8';

          script.onload = () => {
            // Give the widget a moment to initialize
            setTimeout(() => {
              setIsLoading(false);
              scriptLoadedRef.current = true;
              
              // Check if widget rendered
              const widget = document.querySelector('.wpwl-form, .wpwl-wrapper, [id*="wpwl"]');
              if (!widget && widgetContainerRef.current) {
                // Widget might render directly into the form
                const form = widgetContainerRef.current.querySelector('form');
                if (form && form.children.length === 0) {
                  // Still no content, might need to wait longer
                  setTimeout(() => {
                    if (form && form.children.length === 0) {
                      setLoadError('Payment widget loaded but did not render. Please refresh and try again.');
                    }
                  }, 2000);
                }
              }

              // Listen for payment completion events
              if (window.wpwl) {
                // HyperPay widget is loaded, listen for payment events
                const originalCreateForm = window.wpwl?.createForm;
                if (originalCreateForm) {
                  // Widget will create form automatically
                }
              }
            }, 500);
          };

          script.onerror = () => {
            setIsLoading(false);
            setLoadError('Failed to load HyperPay payment widget. Please try again.');
            scriptLoadedRef.current = false;
          };

          // Append script to document head
          document.head.appendChild(script);
        } catch (error: any) {
          setIsLoading(false);
          setLoadError(error.message || 'Failed to load payment widget');
          scriptLoadedRef.current = false;
        }
      };

      // Small delay to ensure container is rendered
      const timer = setTimeout(loadWidget, 100);
      
      return () => {
        clearTimeout(timer);
        const script = document.getElementById('hyperpay-widget-script');
        if (script && script.parentNode) {
          script.parentNode.removeChild(script);
        }
        // Clean up widget elements
        const widget = document.querySelector('.wpwl-form, .wpwl-wrapper, [id*="wpwl"]');
        if (widget && widget.parentNode) {
          widget.parentNode.removeChild(widget);
        }
      };
    } else {
      // If it's not a script URL, open in new window (fallback)
      const paymentWindow = window.open(
        paymentUrl,
        'HyperPayPayment',
        'width=1200,height=800,scrollbars=yes,resizable=yes'
      );

      if (!paymentWindow || paymentWindow.closed || typeof paymentWindow.closed === 'undefined') {
        window.location.href = paymentUrl;
      }
      setIsLoading(false);
    }
  }, [paymentUrl]);

  return ReactDOM.createPortal(
    <>
      {/* Add styles for HyperPay widget */}
      <style>{`
        .wpwl-form {
          width: 100% !important;
        }
        .wpwl-wrapper {
          width: 100% !important;
        }
        #hyperpay-widget-container form {
          width: 100%;
        }
        #hyperpay-widget-container .wpwl-form,
        #hyperpay-widget-container .wpwl-wrapper {
          max-width: 100% !important;
        }
      `}</style>
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl shadow-xl max-w-4xl w-full flex flex-col" style={{ maxHeight: '90vh' }}>
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6 rounded-t-2xl">
          <div className="flex justify-between items-center">
            <div>
              <h5 className="font-bold mb-1">
                <i className="fas fa-credit-card mr-2"></i>
                HyperPay Payment
              </h5>
              <p className="text-blue-100 text-sm mb-0">
                Complete your payment securely
              </p>
            </div>
              <i className="fas fa-times text-white hover:text-blue-100 text-2xl leading-none cursor-pointer" onClick={onClose}></i>
          </div>
        </div>

        {/* Body with payment widget */}
        <div className="flex-1 p-6 overflow-y-auto">
          {isLoading && (
            <div className="text-center py-8">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
              <p className="text-gray-600">Loading payment widget...</p>
            </div>
          )}

          {loadError && (
            <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 mb-4 rounded">
              <div className="flex items-center">
                <i className="fas fa-exclamation-circle mr-2"></i>
                <div>
                  <p className="font-semibold">Error loading payment widget</p>
                  <p className="text-sm">{loadError}</p>
                </div>
              </div>
            </div>
          )}

          {/* HyperPay Widget Container */}
          <div 
            ref={widgetContainerRef}
            id="hyperpay-widget-container"
            className="min-h-[250px] w-full"
            style={{ minHeight: '250px', position: 'relative' }}
          >
            {!isLoading && !loadError && !widgetContainerRef.current?.querySelector('.wpwl-form, .wpwl-wrapper, [id*="wpwl"]') && (
              <div className="text-center py-4 text-gray-500 text-sm">
                <i className="fas fa-credit-card mr-2"></i>
                Payment form will appear here
              </div>
            )}
          </div>

          {!isLoading && !loadError && (
            <div className="mt-4 text-center">
              <p className="text-sm text-gray-600 mb-2">
                <i className="fas fa-info-circle mr-1"></i>
                Complete your payment using the form above
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 bg-gray-50 rounded-b-2xl">
          <div className="flex justify-between items-center">
            <div className="text-sm text-gray-600">
              <i className="fas fa-lock mr-2 text-green-600"></i>
              Secure payment processing by HyperPay
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 border-0 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
        </div>
      </div>
    </>,
    document.body
  );
};

