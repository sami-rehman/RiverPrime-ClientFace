import React from 'react';
import i18n from '../../i18n/i18n';
import type { BankAccount, CreditCard } from '../../utils/bankAccountService';
import type { CliqAlias } from '../../utils/cliqAliasService';

function td(key: string) {
  return i18n.t(key, { ns: 'deposits' });
}

export function getCreditCardStatusBadge(card: CreditCard) {
  const status = card.approvalStatus || 'pending';
  switch (status) {
    case 'approved':
      return (
        <span className="badge bg-success ms-2" title={td('badges.creditCard.approvedTitle')}>
          ✓ {td('badges.creditCard.approved')}
        </span>
      );
    case 'rejected':
      return (
        <span className="badge bg-danger ms-2" title={td('badges.creditCard.rejectedTitle')}>
          ✗ {td('badges.creditCard.rejected')}
        </span>
      );
    case 'pending':
    default:
      return (
        <span className="badge bg-warning text-dark ms-2" title={td('badges.creditCard.pendingTitle')}>
          ⏳ {td('badges.creditCard.pending')}
        </span>
      );
  }
}

export function getBankAccountStatusBadge(account: BankAccount) {
  const status = account.approvalStatus || 'pending';
  switch (status) {
    case 'approved':
      return (
        <span className="badge bg-success ms-2 text-white font-bold text-xs py-1 px-2" title={td('badges.bankAccount.approvedTitle')}>
          ✓ {td('badges.bankAccount.approved')}
        </span>
      );
    case 'rejected':
      return (
        <span className="badge bg-danger ms-2 text-white font-bold text-xs py-1 px-2" title={td('badges.bankAccount.rejectedTitle')}>
          ✗ {td('badges.bankAccount.rejected')}
        </span>
      );
    case 'pending':
    default:
      return (
        <span className="badge bg-warning text-dark ms-2 text-white font-bold text-xs py-1 px-2" title={td('badges.bankAccount.pendingTitle')}>
          ⏳ {td('badges.bankAccount.pending')}
        </span>
      );
  }
}

export function getCliqAliasStatusBadge(row: CliqAlias) {
  const status = row.approvalStatus || 'pending';
  switch (status) {
    case 'approved':
      return (
        <span className="badge bg-success ms-2 text-white font-bold text-xs py-1 px-2" title={td('badges.cliq.approvedTitle')}>
          ✓ {td('badges.cliq.approved')}
        </span>
      );
    case 'rejected':
      return (
        <span className="badge bg-danger ms-2 text-white font-bold text-xs py-1 px-2" title={td('badges.cliq.rejectedTitle')}>
          ✗ {td('badges.cliq.rejected')}
        </span>
      );
    case 'pending':
    default:
      return (
        <span className="badge bg-warning text-dark ms-2 font-bold text-xs py-1 px-2" title={td('badges.cliq.pendingTitle')}>
          ⏳ {td('badges.cliq.pending')}
        </span>
      );
  }
}

export function getTransactionStatusBadgeClass(status: string): string {
  switch (status) {
    case 'completed': return 'badge bg-success';
    case 'pending': return 'badge bg-warning';
    case 'processing': return 'badge bg-info';
    case 'rejected': return 'badge bg-danger';
    default: return 'badge bg-secondary';
  }
}
