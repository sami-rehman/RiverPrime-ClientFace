import React from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';
import type { TransactionHistory } from '../../utils/bankAccountService';
import { getTransactionStatusBadgeClass } from './statusBadges';

export interface TransactionHistoryTableProps {
  transactions: TransactionHistory[];
}

export function TransactionHistoryTable({ transactions }: TransactionHistoryTableProps) {
  const { t } = useTranslation('deposits');

  const typeLabel = (type: string) =>
    t(`history.types.${type}`, { defaultValue: type });

  const statusLabel = (status: string) =>
    t(`history.statusLabels.${status}`, { defaultValue: status });

  return (
    <div className="transaction-history">
      <h5>{t('history.title')}</h5>
      {transactions.length === 0 ? (
        <div className="text-center py-4 text-muted">
          <i className="fas fa-history fa-2x mb-3" />
          <p>{t('history.empty')}</p>
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-hover">
            <thead>
              <tr>
                <th>{t('history.date')}</th>
                <th>{t('history.type')}</th>
                <th>{t('history.amount')}</th>
                <th>{t('history.bankAccount')}</th>
                <th>{t('history.adminNotes')}</th>
                <th>{t('history.status')}</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td>{new Date(transaction.createdAt).toLocaleDateString(i18n.language)}</td>
                  <td>
                    <span className={`badge ${transaction.type === 'deposit' ? 'bg-success' : 'bg-info'}`}>
                      <i className={`fas fa-${transaction.type === 'deposit' ? 'arrow-down' : 'arrow-up'} me-1`} />
                      {typeLabel(transaction.type)}
                    </span>
                  </td>
                  <td dir="ltr" className="text-end">
                    <strong>
                      {transaction.type === 'deposit' ? '+' : '-'}$
                      {Math.abs(transaction.amount).toLocaleString(i18n.language)} {transaction.currency}
                    </strong>
                  </td>
                  <td>{transaction.bankAccountName || t('history.na')}</td>
                  <td>{transaction.adminNotes || t('history.na')}</td>
                  <td>
                    <span className={getTransactionStatusBadgeClass(transaction.status)}>
                      {statusLabel(transaction.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
