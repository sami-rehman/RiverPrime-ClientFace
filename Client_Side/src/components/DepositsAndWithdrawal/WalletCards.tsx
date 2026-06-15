import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Wallet } from './types';

export interface WalletCardsProps {
  wallets: Wallet[];
  activeWalletId: number | null;
  onSelectWallet: (id: number | null) => void;
  formatBalance: (w: Wallet) => string;
}

export function WalletCards({
  wallets,
  onSelectWallet,
  formatBalance,
}: WalletCardsProps) {
  const { t } = useTranslation('deposits');
  if (wallets.length === 0) {
    return <div className="text-muted small">{t('walletCards.none')}</div>;
  }
  return (
    <div className="row">
      {wallets.map((wallet) => {
        const wid = wallet.wallet_id ?? wallet.id;
        return (
          <div key={wid} className="col-md-3 col-lg-3">
            <div
              className="wallet-card"
              onClick={() => onSelectWallet(wid ?? null)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onSelectWallet(wid ?? null)}
              aria-label={t('walletCards.aria', {
                currency: wallet.currency,
                balance: formatBalance(wallet),
              })}
            >
              <div className="wallet-card-icon">
                <i className="fas fa-coins" aria-hidden />
              </div>
              <h6 className="wallet-card-name">{t('walletCards.walletName', { currency: wallet.currency })}</h6>
              <div className="wallet-card-label">{t('walletCards.currentBalance')}</div>
              <div className="wallet-card-balance" dir="ltr">
                {formatBalance(wallet)}
              </div>
              <div className="wallet-card-id">
                <i className="fas fa-key me-1" aria-hidden />
                {t('walletCards.idLine', { id: wid })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
