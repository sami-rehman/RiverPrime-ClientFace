import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCompanyBankAccounts } from '../../hooks/useCompanyBankAccounts';

export interface CompanyBankWireSelectorProps {
  value: string;
  onChange: (companyBankId: string) => void;
}

type WireRowKey =
  | 'beneficiaryName'
  | 'bankName'
  | 'bankAddress'
  | 'accountName'
  | 'currency'
  | 'accountNumber'
  | 'iban'
  | 'swift';

/** Company bank list + wire instructions. */
export function CompanyBankWireSelector({ value, onChange }: CompanyBankWireSelectorProps) {
  const { t } = useTranslation('deposits');
  const { accounts, loading, error } = useCompanyBankAccounts();
  const [copiedField, setCopiedField] = useState<WireRowKey | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">
          {t('companyWire.label')}
        </label>
        <select
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setCopiedField(null);
          }}
          aria-label={t('companyWire.selectAria')}
          disabled={loading}
        >
          <option value="">
            {loading ? t('companyWire.loadingOption') : t('companyWire.selectPlaceholder')}
          </option>
          {accounts.map((bank) => (
            <option key={bank.id} value={bank.id}>
              {bank.bankName}
            </option>
          ))}
        </select>
        {error && (
          <p className="mt-1 text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && accounts.length === 0 && (
          <p className="mt-1 text-sm text-amber-700">
            {t('companyWire.noneAvailable')}
          </p>
        )}
      </div>

      {value &&
        (() => {
          const detail = accounts.find((b) => b.id === value);
          if (!detail) return null;
          const rows: { key: WireRowKey; value: string }[] = [
            { key: 'beneficiaryName', value: detail.beneficiaryName },
            { key: 'bankName', value: detail.bankName },
            { key: 'bankAddress', value: detail.bankAddress },
            { key: 'accountName', value: detail.accountName },
            { key: 'currency', value: detail.currency },
            { key: 'accountNumber', value: detail.accountNumber },
            { key: 'iban', value: detail.iban },
            { key: 'swift', value: detail.swift },
          ];
          const handleCopy = (rowKey: WireRowKey, copyValue: string) => {
            navigator.clipboard.writeText(copyValue).then(() => {
              setCopiedField(rowKey);
              window.setTimeout(() => setCopiedField(null), 1500);
            });
          };
          return (
            <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
              <dl className="divide-y divide-gray-100">
                {rows.map(({ key: rowKey, value: rowValue }, index) => (
                  <div
                    key={rowKey}
                    className={`flex gap-3 px-4 py-1 items-center transition-colors ${
                      index % 2 === 0 ? 'bg-gray-50/60' : 'bg-white'
                    } hover:bg-gray-100/80`}
                  >
                    <dt className="shrink-0 w-32 text-sm font-medium text-gray-500">
                      {t(`companyWire.${rowKey}`)}
                    </dt>
                    <dd className="flex-1 min-w-0 flex items-center gap-2">
                      <span className="text-sm text-gray-900 font-semibold break-words" dir="ltr">
                        {rowValue}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(rowKey, rowValue)}
                        className="shrink-0 inline-flex border-0 bg-transparent items-center gap-1 rounded-md px-2 text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-200 transition-colors"
                        title={t('companyWire.copyTitle', { label: t(`companyWire.${rowKey}`) })}
                        aria-label={t('companyWire.copyTitle', { label: t(`companyWire.${rowKey}`) })}
                      >
                        {copiedField === rowKey ? (
                          <>
                            <i className="fas fa-check text-green-600" aria-hidden></i>
                            <span className="text-green-600">{t('companyWire.copied')}</span>
                          </>
                        ) : (
                          <>
                            <i className="fas fa-copy" aria-hidden></i>
                            <span>{t('companyWire.copy')}</span>
                          </>
                        )}
                      </button>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })()}
    </div>
  );
}
