import React, { useState, useEffect, useCallback } from 'react';
import { api, endpoints } from '../api';
import toast from 'react-hot-toast';

export interface ShuftiProClientInfo {
  email?: string;
  first_name?: string;
  last_name?: string;
}

export function getClientFromStorage(): ShuftiProClientInfo {
  try {
    const stored = localStorage.getItem('client_data');
    if (!stored) return {};
    const parsed = JSON.parse(stored) as ShuftiProClientInfo;
    return {
      email: parsed?.email ?? localStorage.getItem('client_email') ?? undefined,
      first_name: parsed?.first_name,
      last_name: parsed?.last_name,
    };
  } catch {
    return {};
  }
}

export interface UseShuftiProVerificationOptions {
  onVerificationComplete?: () => void | Promise<void>;
  /** Called when Shufti returns a verification URL (session actually started). */
  onVerificationSessionStarted?: () => void;
  /** Called when the session fails to start (no URL / error). */
  onVerificationSessionAborted?: () => void;
  listenForEvent?: string;
  clientOverride?: ShuftiProClientInfo;
}

export interface UseShuftiProVerificationResult {
  startVerification: () => Promise<void>;
  loading: boolean;
}

export function useShuftiProVerification(
  options: UseShuftiProVerificationOptions = {}
): UseShuftiProVerificationResult {
  const {
    onVerificationComplete,
    onVerificationSessionStarted,
    onVerificationSessionAborted,
    listenForEvent,
    clientOverride,
  } = options;

  const [loading, setLoading] = useState(false);

  const startVerification = useCallback(async () => {
    try {
      setLoading(true);

      const fromStorage = getClientFromStorage();
      const email =
        clientOverride?.email ??
        fromStorage.email ??
        'client_' + Date.now();
      // const firstName = clientOverride?.first_name ?? fromStorage.first_name ?? '';
      // const lastName = clientOverride?.last_name ?? fromStorage.last_name ?? '';

      const payload = {
        reference: `kyc_${email}_${Date.now()}`,
        callback_url: `${endpoints.shuftiPro.callbackUrl}`,
        email,
        // country: 'GB',
        language: 'EN',
        verification_mode: 'any',
        document: {
          proof: '',
          backside_proof: '',
          dob: '',
          document_number: '',
          expiry_date: '',
          issue_date: '',
          fetch_enhanced_data: '1',
          backside_proof_required: '1',
          supported_types: ['passport', 'id_card',],
          // name: {
          //   first_name: firstName,
          //   last_name: lastName,
          // },
        },
      };

      const authToken = btoa(
        `${endpoints.shuftiPro.clientId}:${endpoints.shuftiPro.secretKey}`
      );

      const response = await fetch(`${endpoints.shuftiPro.baseUrlShuftiPro}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: 'Basic ' + authToken,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      console.log('ShuftiPro API response:', data);

      setLoading(false);

      if (data.event === 'request.pending' && data.verification_url) {
        onVerificationSessionStarted?.();
        // Shufti’s UI is a narrow centered card; a large window leaves empty margins.
        const w = Math.min(520, Math.max(400, Math.round(window.screen.availWidth * 0.38)));
        const h = Math.min(720, Math.max(560, Math.round(window.screen.availHeight * 0.78)));
        const left = Math.max(0, Math.round((window.screen.availWidth - w) / 2));
        const top = Math.max(0, Math.round((window.screen.availHeight - h) / 2));
        const verificationWindow = window.open(
          data.verification_url,
          'ShuftiPro Verification',
          `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`
        );

        if (!verificationWindow) {
          setTimeout(() => {
            const container = document.getElementById(
              'shuftipro-verification-container'
            );
            if (container) {
              container.innerHTML = `
                <iframe 
                  src="${data.verification_url}" 
                  allow="camera; microphone"
                ></iframe>
              `;
            }
          }, 100);
        } else {
          const checkWindowClosed = setInterval(() => {
            if (verificationWindow.closed) {
              clearInterval(checkWindowClosed);
              onVerificationComplete?.();
            }
          }, 1000);
        }
      } else if (data.event === 'request.invalid') {
        onVerificationSessionAborted?.();
        toast.error(
          'Invalid verification request: ' + (data.message || 'Please try again')
        );
      } else if (data.event === 'request.unauthorized') {
        onVerificationSessionAborted?.();
        toast.error(
          'Verification service is temporarily unavailable. Please contact support.'
        );
        console.error('ShuftiPro authentication failed:', data);
      } else {
        onVerificationSessionAborted?.();
        toast.error(
          'Failed to start verification: ' + (data.message || 'Unknown error')
        );
      }
    } catch (error) {
      console.error('Error initializing ShuftiPro:', error);
      setLoading(false);
      onVerificationSessionAborted?.();
      toast.error('Failed to initialize verification. Please try again later.');
    }
  }, [
    clientOverride?.email,
    clientOverride?.first_name,
    clientOverride?.last_name,
    onVerificationComplete,
    onVerificationSessionStarted,
    onVerificationSessionAborted,
  ]);

  useEffect(() => {
    if (!listenForEvent) return;
    const onRequest = () => {
      startVerification();
    };
    window.addEventListener(listenForEvent, onRequest);
    return () => window.removeEventListener(listenForEvent, onRequest);
  }, [listenForEvent, startVerification]);

  return { startVerification, loading };
}

export interface ShuftiProVerifyButtonProps {
  onClick: () => void;
  loading: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * Reusable "Verify Now" button for ShuftiPro KYC.
 * Use with useShuftiProVerification: onClick={startVerification} loading={loading}.
 */
export function ShuftiProVerifyButton({
  onClick,
  loading,
  className = 'btn btn-warning text-white ms-3 shadow-sm',
  style,
  children,
}: ShuftiProVerifyButtonProps) {
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={loading}
      style={{
        whiteSpace: 'nowrap',
        borderRadius: '8px',
        padding: '10px 20px',
        fontWeight: '500',
        ...style,
      }}
    >
      {loading ? (
        <>
          <span
            className="spinner-border spinner-border-sm me-2"
            role="status"
            aria-hidden="true"
          />
          Loading...
        </>
      ) : (
        children ?? (
          <>
            <i className="fas fa-shield-alt me-2" />
            Verify Now
          </>
        )
      )}
    </button>
  );
}

export default useShuftiProVerification;
