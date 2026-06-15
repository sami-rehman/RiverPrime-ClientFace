import React, { useCallback } from 'react';
import ReactDOM from 'react-dom';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import type { PortalNotification } from '../utils/clientPortalNotificationsApi';
import {
  acknowledgePortalNotification,
  applyNotificationRedirect,
} from '../utils/clientPortalNotificationsApi';
import { api, endpoints } from '../api';
import CreditCardForm, {
  type CreditCard as CreditCardFormData,
  type AccountBillingDefaults,
} from './DepositsAndWithdrawal/CreditCardForm';
import '../styles/CreditCardForm.css';

const PORTAL_MODAL_Z = 10060;

export interface PortalCardVerificationModalProps {
  notification: PortalNotification | null;
  onClose: () => void;
  onCompleted: () => Promise<void>;
  accountBillingDefaults?: AccountBillingDefaults;
}

export const PortalCardVerificationModal: React.FC<PortalCardVerificationModalProps> = ({
  notification,
  onClose,
  onCompleted,
  accountBillingDefaults,
}) => {
  const navigate = useNavigate();

  const handleSave = useCallback(
    async (
      creditCard: Omit<CreditCardFormData, 'id' | 'createdAt' | 'updatedAt'>,
      password: string
    ) => {
      if (!notification) return;

      const recipientId = notification.recipient_id;
      const formData = new FormData();
      formData.append('password', password);
      Object.entries(creditCard).forEach(([key, value]) => {
        if (value === undefined || value === null) return;
        if (value instanceof File) {
          formData.append(key, value);
        } else {
          formData.append(key, String(value));
        }
      });

      try {
        await api.upload(endpoints.portal.creditCards.collection(), formData);
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Failed to add credit card';
        toast.error(message);
        throw e;
      }

      const ack = await acknowledgePortalNotification(recipientId);
      await onCompleted();

      if (ack.ok === false) {
        if (ack.expired) {
          toast.error(ack.message || 'This request has expired.');
        } else {
          toast.error(
            ack.message ||
              'Your card was submitted, but we could not clear this notice. Try refreshing or use “Mark as read”.'
          );
        }
        onClose();
        return;
      }

      toast.success('Credit card submitted. It will be reviewed for approval.');
      if (ack.data.redirect_url?.trim()) {
        applyNotificationRedirect(ack.data.redirect_url, navigate);
      }
      onClose();
    },
    [notification, onCompleted, onClose, navigate]
  );

  if (!notification) return null;

  const node = (
    <CreditCardForm
      onSave={handleSave}
      onCancel={onClose}
      stackZIndex={PORTAL_MODAL_Z}
      accountBillingDefaults={accountBillingDefaults}
    />
  );

  return typeof document !== 'undefined' ? ReactDOM.createPortal(node, document.body) : null;
};
