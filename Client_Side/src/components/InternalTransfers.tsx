import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { api, endpoints } from '../api';
import TransferHistory from './TransferHistory';



interface TradingAccount {
  id: number;
  account_number: string;
  account_type: string;
  balance: number;
  currency: string;
  status: string;
  platform: string;
  last_activity: string | null;
}

interface Wallet {
  wallet_id?: number;
  id?: number;
  balance: number;
  currency: string;
  can_deposit_external?: boolean;
  can_transfer_internal?: boolean;
  can_withdraw_external?: boolean;
  is_frozen?: boolean;
  freeze_type?: string;
  freeze_reason?: string | null;
  created_at?: string;
}

interface TransferValidation {
  valid: boolean;
  source_account: TradingAccount;
  destination_account: TradingAccount;
  wallet: Wallet;
  transfer_amount: number;
  currency_conversion_needed: boolean;
  estimated_fees: number;
}

interface TransferResult {
  success: boolean;
  transfer_reference: string;
  amount: number;
  source_account: {
    id: number;
    account_number: string;
    new_balance: number;
    currency: string;
  };
  destination_account: {
    id: number;
    account_number: string;
    new_balance: number;
    currency: string;
  };
  wallet: {
    new_balance: number;
    currency: string;
  };
  completed_at: string;
}

interface TransferLimits {
  min_transfer_amount: number;
  max_transfer_amount: number;
  daily_transfer_limit: number;
  monthly_transfer_limit: number;
  max_transfers_per_day: number;
  supported_currencies: string[];
  transfer_fee: number;
  currency_conversion_fee: number;
  restrictions: string[];
}

const InternalTransfers: React.FC = () => {
  const { t, i18n } = useTranslation('internalTransfer');
  const localeFmt = i18n.language?.startsWith('ar') ? 'ar-SA' : 'en-US';

  const formatCurrency = (amount: number, currency: string = 'USD') => {
    return new Intl.NumberFormat(localeFmt, {
      style: 'currency',
      currency: currency,
    }).format(amount);
  };

  const walletNamed = (currency: string) => t('walletCard.walletNamed', { currency });

  const [accounts, setAccounts] = useState<TradingAccount[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [selectedWalletId, setSelectedWalletId] = useState<number | null>(null);
  const [limits, setLimits] = useState<TransferLimits | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [kycRequired, setKycRequired] = useState(false);

  // Transfer form state
  const [transferType, setTransferType] = useState<'account-to-account' | 'wallet-to-account' | 'account-to-wallet'>('account-to-account');
  const [sourceAccountId, setSourceAccountId] = useState<number | null>(null);
  const [destinationAccountId, setDestinationAccountId] = useState<number | null>(null);
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [description, setDescription] = useState('');

  // Transfer process state
  const [isValidating, setIsValidating] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [validation, setValidation] = useState<TransferValidation | null>(null);
  const [transferResult, setTransferResult] = useState<TransferResult | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const hasFetchedAccountsLimitsRef = useRef(false);

  useEffect(() => {
    // Prevent duplicate calls in React.StrictMode (dev double mount / effect replay)
    if (hasFetchedAccountsLimitsRef.current) return;
    hasFetchedAccountsLimitsRef.current = true;
    fetchAccountsAndLimits();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only load; t used only for error strings
  }, []);

  const fetchAccountsAndLimits = async (options?: { background?: boolean }) => {
    try {
      if (!options?.background) {
        setLoading(true);
      }

      // Fetch accounts summary and limits in parallel
      const [accountsResponse, limitsResponse] = await Promise.all([
        api.get(endpoints.portal.auth.internalTransfers.accounts()),
        api.get(endpoints.portal.auth.internalTransfers.limits()),
      ]);

      // Handle KYC required response
      if (!accountsResponse.success) {
        if (accountsResponse.requires_kyc) {
          throw new Error(accountsResponse.message || t('errors.kycTransfers'));
        }
        throw new Error(t('errors.loadAccounts'));
      }

      if (!limitsResponse.success) {
        if (limitsResponse.status === 403 && limitsResponse.requires_kyc) {
          throw new Error(limitsResponse.message || t('errors.kycLimits'));
        }
        throw new Error(t('errors.loadLimits'));
      }

      if (accountsResponse.success && limitsResponse.success) {
        // Handle both 'accounts' and 'trading_accounts' field names for backward compatibility
        const accountsArray = accountsResponse.data.trading_accounts || accountsResponse.data.accounts || [];
        setAccounts(accountsArray);

        // Handle both single wallet (backward compatibility) and multiple wallets
        let walletsArray: Wallet[] = [];

        if (accountsResponse.data.wallets && Array.isArray(accountsResponse.data.wallets)) {
          // Multiple wallets
          walletsArray = accountsResponse.data.wallets.map((walletData: any) => ({
            ...walletData,
            wallet_id: walletData.wallet_id || walletData.id,
            id: walletData.id || walletData.wallet_id
          }));
        } else if (accountsResponse.data.wallet) {
          // Single wallet (backward compatibility)
          const walletData = accountsResponse.data.wallet;
          walletsArray = [{
            ...walletData,
            wallet_id: walletData.wallet_id || walletData.id,
            id: walletData.id || walletData.wallet_id
          }];
        }

        setWallets(walletsArray);

        // Auto-select wallet logic
        if (walletsArray.length > 0) {
          // If no wallet is selected, or selected wallet no longer exists, select the first one
          if (!selectedWalletId) {
            const firstWalletId = walletsArray[0].wallet_id || walletsArray[0].id;
            if (firstWalletId) {
              setSelectedWalletId(firstWalletId);
            }
          } else {
            // Verify selected wallet still exists
            const selectedWalletExists = walletsArray.some(w =>
              (w.wallet_id || w.id) === selectedWalletId
            );
            if (!selectedWalletExists) {
              // Selected wallet no longer exists, select first one
              const firstWalletId = walletsArray[0].wallet_id || walletsArray[0].id;
              if (firstWalletId) {
                setSelectedWalletId(firstWalletId);
              }
            }
          }
        } else {
          // No wallets available
          setSelectedWalletId(null);
        }

        setLimits(limitsResponse.limits);
      } else {
        throw new Error(t('errors.loadTransferData'));
      }
    } catch (error: any) {
      console.error('Error fetching transfer data:', error);
      const errorMessage = error.message || t('errors.loadInfo');
      setError(errorMessage);

      // Check if it's a KYC-related error
      if (errorMessage.toLowerCase().includes('kyc')) {
        setKycRequired(true);
      }
    } finally {
      if (!options?.background) {
        setLoading(false);
      }
    }
  };

  const validateTransfer = async () => {
    // For wallet transfers, skip validation and go directly to confirmation
    if (transferType === 'wallet-to-account' || transferType === 'account-to-wallet') {
      if (transferType === 'wallet-to-account' && !destinationAccountId) {
        setError(t('errors.selectDestination'));
        return;
      }
      if (transferType === 'account-to-wallet' && !sourceAccountId) {
        setError(t('errors.selectSource'));
        return;
      }
      if (!transferAmount) {
        setError(t('errors.enterAmount'));
        return;
      }

      const amount = parseFloat(transferAmount);
      if (isNaN(amount) || amount <= 0) {
        setError(t('errors.validAmount'));
        return;
      }

      if (limits && (amount < limits.min_transfer_amount || amount > limits.max_transfer_amount)) {
        setError(
          t('errors.amountRange', {
            min: formatCurrency(limits.min_transfer_amount),
            max: formatCurrency(limits.max_transfer_amount),
          })
        );
        return;
      }

      // For wallet transfers, show confirmation directly
      setShowConfirmation(true);
      return;
    }

    // Original validation for account-to-account transfers
    if (!sourceAccountId || !destinationAccountId || !transferAmount) {
      setError(t('errors.fillRequired'));
      return;
    }

    const amount = parseFloat(transferAmount);
    if (isNaN(amount) || amount <= 0) {
      setError(t('errors.validAmount'));
      return;
    }

    if (limits && (amount < limits.min_transfer_amount || amount > limits.max_transfer_amount)) {
      setError(
        t('errors.amountRange', {
          min: formatCurrency(limits.min_transfer_amount),
          max: formatCurrency(limits.max_transfer_amount),
        })
      );
      return;
    }

    try {
      setIsValidating(true);
      setError('');

      const response = await api.post(endpoints.portal.auth.internalTransfers.validate(), {
          source_account_id: sourceAccountId,
          destination_account_id: destinationAccountId,
          amount: amount,
        });

      if (response.success) {
        setValidation(response.validation);
        setShowConfirmation(true);
      } else {
        throw new Error(t('errors.validationFailed'));
      }
    } catch (error: any) {
      console.error('Transfer validation error:', error);
      setError(error.message || t('errors.validateFailed'));
    } finally {
      setIsValidating(false);
    }
  };

  const executeTransfer = async () => {
    try {
      setIsTransferring(true);
      setError('');

      const amount = parseFloat(transferAmount);

      // Handle different transfer types
      if (transferType === 'wallet-to-account') {
        await executeWalletToAccountTransfer(amount);
      } else if (transferType === 'account-to-wallet') {
        await executeAccountToWalletTransfer(amount);
      } else {
        // Account to account transfer
        if (!validation) return;

        // Get source and destination accounts
        const sourceAccount = accounts.find(acc => acc.id === sourceAccountId);
        const destAccount = accounts.find(acc => acc.id === destinationAccountId);

        if (!sourceAccount || !destAccount) {
          throw new Error(t('errors.accountsNotFound'));
        }

        await executeRegularTransfer(amount);
      }
    } catch (error: any) {
      console.error('Transfer execution error:', error);
      setError(error.message || t('errors.executeFailed'));
    } finally {
      setIsTransferring(false);
    }
  };

  const executeRegularTransfer = async (amount: number) => {
    const response = await api.post(endpoints.portal.auth.internalTransfers.execute(), {
        source_account_id: sourceAccountId,
        destination_account_id: destinationAccountId,
        amount: amount,
        description: description,
    });

    if (response.success && response.transfer) {
      const transfer = response.transfer;

      // Get source and destination accounts for currency
      const sourceAccount = getAccountById(transfer.source_account_id);
      const destAccount = getAccountById(transfer.destination_account_id);

      // Update account balances immediately
      const updatedAccounts = accounts.map(acc => {
        if (acc.id === transfer.source_account_id) {
          return {
            ...acc,
            balance: transfer.source_new_balance
          };
        }
        if (acc.id === transfer.destination_account_id) {
          return {
            ...acc,
            balance: transfer.destination_new_balance
          };
        }
        return acc;
      });
      setAccounts(updatedAccounts);

      // Map the new response structure to TransferResult
      setTransferResult({
        success: true,
        transfer_reference: transfer.transfer_reference,
        amount: transfer.amount,
        source_account: {
          id: transfer.source_account_id,
          account_number: transfer.source_account_number,
          new_balance: transfer.source_new_balance,
          currency: sourceAccount?.currency || 'USD'
        },
        destination_account: {
          id: transfer.destination_account_id,
          account_number: transfer.destination_account_number,
          new_balance: transfer.destination_new_balance,
          currency: destAccount?.currency || 'USD'
        },
        wallet: {
          new_balance: 0,
          currency: 'USD'
        },
        completed_at: new Date().toISOString()
      });
      setShowConfirmation(false);

      // Reset form
      setSourceAccountId(null);
      setDestinationAccountId(null);
      setTransferAmount('');
      setDescription('');
      setValidation(null);
    } else {
      throw new Error(t('errors.transferFailed'));
    }
  };

  const executeWalletToAccountTransfer = async (amount: number) => {
    const wallet = getSelectedWallet();
    if (!wallet || (!wallet.wallet_id && !wallet.id)) {
      throw new Error(t('errors.walletUnavailable'));
    }

    const walletId = wallet.wallet_id || wallet.id;
    if (!walletId) {
      throw new Error(t('errors.walletIdMissing'));
    }

    if (!destinationAccountId) {
      throw new Error(t('errors.destinationRequired'));
    }

    // Check currency matching
    const destinationAccount = getAccountById(destinationAccountId);
    if (destinationAccount && wallet && wallet.currency !== destinationAccount.currency) {
      throw new Error(
        t('errors.currencyMismatch', { w: wallet.currency, a: destinationAccount.currency })
      );
    }

    const response = await api.post(endpoints.portal.auth.walletToAccountTransfer(), {
      wallet_id: walletId,
      destination_account_id: destinationAccountId,
      amount: amount,
      description: description || t('defaults.fundFromWallet'),
    });

    if (response.success && response.data) {
      // Get currency from destination account or wallet
      const currency = destinationAccount?.currency || wallet?.currency || 'USD';

      // Update wallet and account balances immediately
      if (wallet && walletId) {
        setWallets(prevWallets =>
          prevWallets.map(w =>
            (w.wallet_id || w.id) === walletId
              ? { ...w, balance: response.data.new_wallet_balance }
              : w
          )
        );
      }

      // Update account balance
      const updatedAccounts = accounts.map(acc => {
        if (acc.id === destinationAccountId) {
          return {
            ...acc,
            balance: response.data.new_account_balance
          };
        }
        return acc;
      });
      setAccounts(updatedAccounts);

      // Show success message with reference
      setTransferResult({
        success: true,
        transfer_reference: response.transfer.transfer_reference || response.transfer.reference,
        amount: amount,
        source_account: {
          id: walletId,
          account_number: 'Wallet',
          new_balance: response.transfer.new_wallet_balance,
          currency: currency
        },
        destination_account: {
          id: destinationAccountId,
          account_number: getAccountById(destinationAccountId)?.account_number || '',
          new_balance: response.data.new_account_balance,
          currency: currency
        },
        wallet: {
          new_balance: response.data.new_wallet_balance,
          currency: currency
        },
        completed_at: new Date().toISOString()
      });
      setShowConfirmation(false);

      // Reset form
      setDestinationAccountId(null);
      setTransferAmount('');
      setDescription('');
    } else {
      throw new Error(response.error || t('errors.transferFailed'));
    }
  };

  const executeAccountToWalletTransfer = async (amount: number) => {
    const wallet = getSelectedWallet();
    if (!wallet || (!wallet.wallet_id && !wallet.id)) {
      throw new Error(t('errors.walletUnavailable'));
    }

    const walletId = wallet.wallet_id || wallet.id;
    if (!walletId) {
      throw new Error(t('errors.walletIdMissing'));
    }

    if (!sourceAccountId) {
      throw new Error(t('errors.sourceRequired'));
    }

    // Check currency matching
    const sourceAccount = getAccountById(sourceAccountId);
    if (sourceAccount && wallet && wallet.currency !== sourceAccount.currency) {
      throw new Error(
        t('errors.currencyMismatchReverse', { a: sourceAccount.currency, w: wallet.currency })
      );
    }

    const response = await api.post(endpoints.portal.auth.accountToWalletTransfer(), {
      wallet_id: walletId,
      source_account_id: sourceAccountId,
      amount: amount,
      description: description || t('defaults.withdrawToWallet'),
    });

    if (response.success && response.data) {
      // Get currency from source account or wallet
      const currency = sourceAccount?.currency || wallet?.currency || 'USD';

      // Update wallet and account balances immediately
      if (wallet && walletId) {
        setWallets(prevWallets =>
          prevWallets.map(w =>
            (w.wallet_id || w.id) === walletId
              ? { ...w, balance: response.data.new_wallet_balance }
              : w
          )
        );
      }

      // Update account balance
      const updatedAccounts = accounts.map(acc => {
        if (acc.id === sourceAccountId) {
          return {
            ...acc,
            balance: response.data.new_account_balance
          };
        }
        return acc;
      });
      setAccounts(updatedAccounts);

      // Show success message with reference
      setTransferResult({
        success: true,
        transfer_reference: response.data.transfer_reference,
        amount: amount,
        source_account: {
          id: sourceAccountId,
          account_number: getAccountById(sourceAccountId)?.account_number || '',
          new_balance: response.data.new_account_balance,
          currency: currency
        },
        destination_account: {
          id: walletId,
          account_number: 'Wallet',
          new_balance: response.data.new_wallet_balance,
          currency: currency
        },
        wallet: {
          new_balance: response.data.new_wallet_balance,
          currency: currency
        },
        completed_at: new Date().toISOString()
      });
      setShowConfirmation(false);

      // Reset form
      setSourceAccountId(null);
      setTransferAmount('');
    } else {
      throw new Error(response.error || t('errors.transferFailed'));
    }
  };

  const getEligibleAccounts = () => {
    return accounts.filter(account => account?.status === 'Active');
  };

  const getAccountById = (id: number) => {
    return accounts.find(account => account.id === id);
  };

  const getSelectedWallet = (): Wallet | null => {
    if (!selectedWalletId) return wallets.length > 0 ? wallets[0] : null;
    return wallets.find(w => (w.wallet_id || w.id) === selectedWalletId) || null;
  };

  const getTotalWalletBalance = (): number => {
    return wallets.reduce((total, wallet) => total + wallet.balance, 0);
  };

  if (loading) {
    return (
      <div className="w-full max-w-full px-3 py-8 sm:px-4">
        <div className="text-center">
          <div
            className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-blue-600"
            role="status"
            aria-label={t('aria.loading')}
          />
          <p className="mt-3 text-sm text-gray-600">{t('loading')}</p>
        </div>
      </div>
    );
  }

  if (error && !accounts.length) {
    return (
      <div className="w-full max-w-full px-3 py-8 sm:px-4">
        {kycRequired ? (
          <div className="mx-auto flex max-w-3xl justify-center">
            <div className="rounded-xl border border-amber-300 bg-white shadow-sm w-full">
              <div className="px-4 py-10 text-center">
                <i className="fas fa-shield-alt mb-4 text-5xl text-amber-500"></i>
                <h3 className="mb-3 text-xl font-bold text-amber-600">{t('kyc.title')}</h3>
                <p className="mb-4 text-base text-gray-600">{t('kyc.body')}</p>
                <div className="mb-6 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-left text-sm text-sky-900">
                  <i className="fas fa-info-circle me-2"></i>
                  <strong>{t('kyc.whatTitle')}</strong>
                  <ul className="mt-2 list-none space-y-1 ps-0">
                    <li><i className="fas fa-check me-2 text-emerald-600"></i>{t('kyc.step1')}</li>
                    <li><i className="fas fa-check me-2 text-emerald-600"></i>{t('kyc.step2')}</li>
                    <li><i className="fas fa-check me-2 text-emerald-600"></i>{t('kyc.step3')}</li>
                  </ul>
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  <a
                    href="/documents"
                    className="inline-flex items-center justify-center rounded-lg bg-amber-500 px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-amber-600"
                  >
                    <i className="fas fa-upload me-2"></i>
                    {t('kyc.uploadDocs')}
                  </a>
                  <a
                    href="/profile"
                    className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-6 py-3 text-base font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
                  >
                    <i className="fas fa-user me-2"></i>
                    {t('kyc.viewProfile')}
                  </a>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="rounded-lg border-0 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            <i className="fas fa-exclamation-triangle me-2"></i>
            {error}
          </div>
        )}
      </div>
    );
  }

  const eligibleAccounts = getEligibleAccounts();

  return (
    <div className="w-full max-w-full">
      {/* Page header: title | transfer limits | wallet */}
      <div className="mb-3 flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-3">
        <div>
          <h2 className="text-3xl font-semibold mb-1">
            <i className="fas fa-arrows-alt-h me-2 text-blue-600"></i>
            {t('header.title')}
          </h2>
          <span className="text-muted text-md">{t('header.subtitle')}</span>
        </div>

        {limits && (
          <div className="min-w-0 flex-1 lg:px-1">
            <div className="flex h-full flex-col justify-center rounded-xl border border-gray-200 bg-white/90 px-3 py-1 shadow-sm">
              <p className="mb-2 text-sm font-semibold text-gray-900">
                <i className="fas fa-info-circle me-1.5 text-blue-600" aria-hidden />
                {t('limits.title')}
              </p>
              <div className="grid grid-cols-2 gap-x-2 gap-y-2 text-xs leading-tight text-gray-700 sm:grid-cols-11">
                <div className="col-span-3">
                  <div className="text-gray-500">{t('limits.perTransfer')}</div>
                  <div className="truncate font-medium text-gray-900">
                    {formatCurrency(limits.min_transfer_amount)} – {formatCurrency(limits.max_transfer_amount)}
                  </div>
                </div>
                <div className="col-span-3">
                  <div className="text-gray-500">{t('limits.dailyLimit')}</div>
                  <div className="truncate font-medium text-gray-900">
                    {formatCurrency(limits.daily_transfer_limit)}
                  </div>
                </div>
                <div className="col-span-3">
                  <div className="text-gray-500">{t('limits.maxPerDay')}</div>
                  <div className="font-medium text-gray-900">
                    {limits.max_transfers_per_day} {t('limits.maxPerDaySuffix')}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-gray-500">{t('limits.transferFee')}</div>
                  <div className="font-medium text-emerald-600">{t('limits.free')}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className={`w-full shrink-0 lg:w-80 ${limits ? '' : 'lg:ms-auto'}`}>
          <div className="rounded-xl border border-gray-200 bg-white/80 shadow-sm">
            <div className="px-3 py-1 text-end">
              <h6 className="mb-0 text-sm font-bold text-gray-900">
                <i className="fas fa-wallet me-2 text-gray-600"></i>
                {t('walletCard.title')}
              </h6>
            </div>
            <div className="px-3 py-1">
              <div className="flex items-center justify-between">
                <div>
                  <h6 className="mb-1 text-sm font-bold text-gray-900">
                    {walletNamed(wallets.length > 0 ? wallets[0].currency : 'USD')}
                  </h6>
                  <div className="flex items-center text-xs text-emerald-600">
                    <i className="fas fa-check-circle me-1"></i>
                    {t('walletCard.active')}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-xl font-bold text-gray-900">
                    {wallets.length > 0
                      ? formatCurrency(getTotalWalletBalance(), wallets[0]?.currency || 'USD')
                      : '$0.00'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Success Message */}
      {transferResult && (
        <div className="mb-4 w-full">
          <div
            className="relative rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 pe-10 text-sm text-emerald-900"
            role="alert"
          >
            <i className="fas fa-check-circle me-2 text-emerald-600"></i>
            <strong>{t('success.title')}</strong>
            <br />
            <span className="text-xs opacity-90">
              {t('success.reference')}{' '}
              <code className="rounded bg-white/60 px-1 py-0.5 text-emerald-900">
                {transferResult.transfer_reference}
              </code>{' '}
              | {t('success.amount')} <strong>{formatCurrency(transferResult.amount)}</strong> |{' '}
              {t('success.completed')}{' '}
              {new Date(transferResult.completed_at).toLocaleString(localeFmt)}
            </span>
            <button
              type="button"
              className="ms-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 absolute end-2 top-2"
              onClick={() => setTransferResult(null)}
              aria-label={t('aria.dismiss')}
            >
              <span className="text-lg leading-none">&times;</span>
            </button>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mb-4 w-full">
          <div
            className="relative rounded-lg border border-red-200 bg-red-50 px-4 py-2 pe-10 text-sm text-red-800"
            role="alert"
          >
            <i className="fas fa-exclamation-triangle me-2"></i>
            {error}
            <div className="absolute end-2 top-2">
              <i className="fas fa-times me-2 text-red-500 hover:text-red-700 cursor-pointer" onClick={() => setError('')}></i>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Transfer Form */}
        <div className="w-full min-w-0 lg:flex-[2]">
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-white px-4 py-1">
              <div className="text-lg font-semibold text-gray-900">
                <i
                  className={`fas ${accounts.length === 0 ? 'fa-chart-line' : 'fa-paper-plane'} me-2 text-blue-600`}
                ></i>
                {accounts.length === 0 ? t('form.sectionNoAccount') : t('form.sectionNewTransfer')}
              </div>
            </div>
            <div className="px-4 pb-2">
              {accounts.length === 0 ? (
                <div className="py-6 text-center">
                  <div
                    className="mx-auto mb-4 flex h-[72px] w-[72px] items-center justify-center rounded-full"
                    style={{ backgroundColor: 'rgba(37, 99, 235, 0.08)', color: '#2563eb' }}
                    aria-hidden
                  >
                    <i className="fas fa-wallet text-3xl" />
                  </div>
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    {t('emptyTradingAccount.title')}
                  </h3>
                  <p className="mx-auto mb-5 max-w-lg text-sm text-gray-600">
                    {t('emptyTradingAccount.body')}
                  </p>
                  <a
                    href="/support"
                    className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
                  >
                    <i className="fas fa-life-ring me-2" />
                    {t('emptyTradingAccount.cta')}
                  </a>
                </div>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); validateTransfer(); }}>
                  <div className="mb-4">
                    <div
                      className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3"
                      role="group"
                      aria-label={t('aria.transferType')}
                    >
                      <button
                        type="button"
                        aria-pressed={transferType === 'account-to-account'}
                        onClick={() => {
                          setTransferType('account-to-account');
                          setSourceAccountId(null);
                          setDestinationAccountId(null);
                          setTransferAmount('');
                          setDescription('');
                          setValidation(null);
                        }}
                        className={`inline-flex items-center justify-center rounded-lg border px-3 py-2.5 text-sm font-medium transition ${transferType === 'account-to-account'
                            ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                            : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                          }`}
                      >
                        <i className="fas fa-exchange-alt me-2"></i>
                        {t('form.types.accountToAccount')}
                      </button>
                      <button
                        type="button"
                        aria-pressed={transferType === 'wallet-to-account'}
                        onClick={() => {
                          setTransferType('wallet-to-account');
                          setSourceAccountId(null);
                          setDestinationAccountId(null);
                          setTransferAmount('');
                          setDescription('');
                          setValidation(null);
                        }}
                        className={`inline-flex items-center justify-center rounded-lg border px-3 py-2.5 text-sm font-medium transition ${transferType === 'wallet-to-account'
                            ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                            : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                          }`}
                      >
                        <i className="fas fa-arrow-down me-2"></i>
                        {t('form.types.walletToAccount')}
                      </button>
                      <button
                        type="button"
                        aria-pressed={transferType === 'account-to-wallet'}
                        onClick={() => {
                          setTransferType('account-to-wallet');
                          setSourceAccountId(null);
                          setDestinationAccountId(null);
                          setTransferAmount('');
                          setDescription('');
                          setValidation(null);
                        }}
                        className={`inline-flex items-center justify-center rounded-lg border px-3 py-2.5 text-sm font-medium transition ${transferType === 'account-to-wallet'
                            ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                            : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                          }`}
                      >
                        <i className="fas fa-arrow-up me-2"></i>
                        {t('form.types.accountToWallet')}
                      </button>
                    </div>
                  </div>

                  {transferType === 'account-to-account' && eligibleAccounts.length < 2 ? (
                    <div className="py-8 text-center">
                      <i className="fas fa-exclamation-circle mb-3 text-4xl text-amber-500"></i>
                      <h5 className="font-semibold text-gray-500">{t('form.insufficientTitle')}</h5>
                      <p className="text-sm text-gray-500">
                        {t('form.insufficientBody')}
                        <br />
                        {t('form.insufficientCount', { count: eligibleAccounts.length })}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {/* Source Account - shown for account-to-account and account-to-wallet */}
                        {(transferType === 'account-to-account' || transferType === 'account-to-wallet') && (
                          <div className="min-w-0">
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              {transferType === 'account-to-account'
                                ? t('form.fromAccount')
                                : t('form.fromTradingAccount')}{' '}
                              <span className="text-red-600">*</span>
                            </label>
                            <select
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                              value={sourceAccountId || ''}
                              onChange={(e) => setSourceAccountId(e.target.value ? parseInt(e.target.value) : null)}
                              required
                            >
                              <option value="">{t('form.selectSource')}</option>
                              {eligibleAccounts.map(account => (
                                <option
                                  key={account.id}
                                  value={account.id}
                                  disabled={transferType === 'account-to-account' && account.id === destinationAccountId}
                                >
                                  {account.account_number} - {formatCurrency(account.balance, account.currency)} ({account.account_type})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {/* Wallet Display - shown for wallet-to-account and account-to-wallet */}
                        {(transferType === 'wallet-to-account' || transferType === 'account-to-wallet') && (
                          <div className="min-w-0">
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              {transferType === 'wallet-to-account' ? t('form.fromWallet') : t('form.toWallet')}{' '}
                              <span className="text-red-600">*</span>
                            </label>
                            {wallets.length > 1 ? (
                              <select
                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                value={selectedWalletId || ''}
                                onChange={(e) => setSelectedWalletId(e.target.value ? parseInt(e.target.value) : null)}
                                required
                              >
                                <option value="">{t('form.selectWallet')}</option>
                                {wallets.map(wallet => {
                                  const walletId = wallet.wallet_id || wallet.id;
                                  return (
                                    <option key={walletId} value={walletId}>
                                      {walletNamed(wallet.currency)} - {formatCurrency(wallet.balance, wallet.currency)}
                                      {wallet.is_frozen && t('form.frozenSuffix')}
                                    </option>
                                  );
                                })}
                              </select>
                            ) : (
                              <div className="flex w-full items-center justify-between rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 shadow-sm">
                                <div>
                                  <i className="fas fa-wallet me-2 text-blue-600"></i>
                                  <strong className="text-gray-900">{t('labels.wallet')}</strong>
                                </div>
                                <div className="text-end">
                                  <div className="font-bold text-gray-900">
                                    {getSelectedWallet()
                                      ? formatCurrency(getSelectedWallet()!.balance, getSelectedWallet()!.currency)
                                      : '$0.00'}
                                  </div>
                                  <small className="text-xs text-gray-500">
                                    {getSelectedWallet()?.currency || 'USD'}
                                  </small>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Destination Account - shown for account-to-account and wallet-to-account */}
                        {(transferType === 'account-to-account' || transferType === 'wallet-to-account') && (
                          <div className="min-w-0">
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              {transferType === 'account-to-account'
                                ? t('form.toAccount')
                                : t('form.toTradingAccount')}{' '}
                              <span className="text-red-600">*</span>
                            </label>
                            <select
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                              value={destinationAccountId || ''}
                              onChange={(e) => setDestinationAccountId(e.target.value ? parseInt(e.target.value) : null)}
                              required
                            >
                              <option value="">{t('form.selectDestination')}</option>
                              {eligibleAccounts.map(account => (
                                <option
                                  key={account.id}
                                  value={account.id}
                                  disabled={transferType === 'account-to-account' && account.id === sourceAccountId}
                                >
                                  {account.account_number} - {formatCurrency(account.balance, account.currency)} ({account.account_type})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-2">
                        {/* Transfer Amount */}
                        <div className="min-w-0">
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            {t('form.transferAmount')} <span className="text-red-600">*</span>
                          </label>
                          <div className="flex rounded-lg shadow-sm">
                            <span className="inline-flex items-center rounded-s-lg border border-e-0 border-gray-300 bg-gray-50 px-3 text-sm text-gray-600">
                              $
                            </span>
                            <input
                              type="number"
                              className="block min-w-0 flex-1 rounded-e-lg border border-gray-300 border-s-0 px-3 py-2 text-sm text-gray-900 shadow-sm focus:z-10 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                              placeholder="0.00"
                              value={transferAmount}
                              onChange={(e) => setTransferAmount(e.target.value)}
                              min={limits?.min_transfer_amount || 10}
                              max={limits?.max_transfer_amount || 50000}
                              step="0.01"
                              required
                            />
                          </div>
                          {limits && (
                            <p className="mt-1 text-xs text-gray-500">
                              {t('form.minMaxHint', {
                                min: formatCurrency(limits.min_transfer_amount),
                                max: formatCurrency(limits.max_transfer_amount),
                              })}
                            </p>
                          )}
                        </div>

                        {/* Description */}
                        <div className="min-w-0">
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            {t('form.descriptionOptional')}
                          </label>
                          <input
                            type="text"
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            placeholder={t('form.descriptionPlaceholder')}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            maxLength={100}
                          />
                        </div>
                      </div>

                      {/* Transfer Summary */}
                      {transferAmount && (
                        <div className="mb-4 mt-4 w-full">
                          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
                              <div className="text-center">
                                <small className="text-xs text-gray-500">{t('form.summaryFrom')}</small>
                                {transferType === 'account-to-account' && sourceAccountId && (
                                  <>
                                    <div className="font-bold text-gray-900">
                                      {getAccountById(sourceAccountId)?.account_number}
                                    </div>
                                    <small className="text-gray-600">
                                      {getAccountById(sourceAccountId)?.account_type}
                                    </small>
                                  </>
                                )}
                                {transferType === 'wallet-to-account' && (
                                  <>
                                    <div className="font-bold text-gray-900">
                                      {walletNamed(getSelectedWallet()?.currency || 'USD')}
                                    </div>
                                    <small className="text-gray-600">
                                      {getSelectedWallet()?.currency || 'USD'}
                                    </small>
                                  </>
                                )}
                                {transferType === 'account-to-wallet' && sourceAccountId && (
                                  <>
                                    <div className="font-bold text-gray-900">
                                      {getAccountById(sourceAccountId)?.account_number}
                                    </div>
                                    <small className="text-gray-600">
                                      {getAccountById(sourceAccountId)?.account_type}
                                    </small>
                                  </>
                                )}
                              </div>
                              <div className="text-center">
                                <i className="fas fa-arrow-right text-2xl text-blue-600"></i>
                                <div className="font-bold text-blue-600">
                                  {formatCurrency(parseFloat(transferAmount) || 0)}
                                </div>
                              </div>
                              <div className="text-center">
                                <small className="text-xs text-gray-500">{t('form.summaryTo')}</small>
                                {transferType === 'account-to-account' && destinationAccountId && (
                                  <>
                                    <div className="font-bold text-gray-900">
                                      {getAccountById(destinationAccountId)?.account_number}
                                    </div>
                                    <small className="text-gray-600">
                                      {getAccountById(destinationAccountId)?.account_type}
                                    </small>
                                  </>
                                )}
                                {transferType === 'wallet-to-account' && destinationAccountId && (
                                  <>
                                    <div className="font-bold text-gray-900">
                                      {getAccountById(destinationAccountId)?.account_number}
                                    </div>
                                    <small className="text-gray-600">
                                      {getAccountById(destinationAccountId)?.account_type}
                                    </small>
                                  </>
                                )}
                                {transferType === 'account-to-wallet' && (
                                  <>
                                    <div className="font-bold text-gray-900">
                                      {walletNamed(getSelectedWallet()?.currency || 'USD')}
                                    </div>
                                    <small className="text-gray-600">
                                      {getSelectedWallet()?.currency || 'USD'}
                                    </small>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="text-end">
                        <button
                          type="submit"
                          className="inline-flex items-center border-0 justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:pointer-events-none disabled:opacity-50"
                          disabled={
                            isValidating ||
                            (transferType === 'account-to-account' &&
                              (!sourceAccountId || !destinationAccountId || !transferAmount)) ||
                            (transferType === 'wallet-to-account' &&
                              (!destinationAccountId || !transferAmount || !selectedWalletId)) ||
                            (transferType === 'account-to-wallet' &&
                              (!sourceAccountId || !transferAmount || !selectedWalletId))
                          }
                        >
                          {isValidating ? (
                            <>
                              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-gray-200 border-t-blue-600 me-2" role="status" />
                              {t('form.validating')}
                            </>
                          ) : (
                            <>
                              <i className="fas fa-check me-2"></i>
                              {transferType === 'account-to-account'
                                ? t('form.reviewTransfer')
                                : t('form.reviewAndTransfer')}
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Accounts Summary */}
        <div className="w-full shrink-0 lg:w-80 xl:w-96">
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-white px-4 py-2">
              <h6 className="mb-0 text-sm font-semibold text-gray-900">
                <i className="fas fa-wallet me-2 text-gray-600"></i>
                {t('accountsSidebar.title')}
              </h6>
            </div>
            <div className="px-4 py-2">
              {accounts.length === 0 ? (
                <div className="py-4 text-center">
                  <i className="fas fa-wallet mb-2 text-3xl text-gray-400" aria-hidden />
                  <p className="mb-2 text-sm font-medium text-gray-700">{t('accountsSidebar.emptyTitle')}</p>
                  <p className="mb-3 text-xs text-gray-500">{t('emptyTradingAccount.body')}</p>
                  <a
                    href="/support"
                    className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
                  >
                    <i className="fas fa-life-ring me-1.5" aria-hidden />
                    {t('emptyTradingAccount.cta')}
                  </a>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {accounts.map((account) => (
                    <div key={account.id} className="py-2 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h6 className="mb-0.5 truncate text-sm font-semibold text-gray-900">
                            {account.account_number}
                          </h6>
                          <small className="text-xs text-gray-500">
                            {account.account_type} • {account.platform}
                          </small>
                        </div>
                        <div className="shrink-0 text-end">
                          <div className="text-sm font-bold text-gray-900">
                            {formatCurrency(account.balance, account.currency)}
                          </div>
                          <span
                            className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white ${account.status === 'Active' ? 'bg-emerald-600' : 'bg-amber-500'
                              }`}
                          >
                            {account.status === 'Active'
                              ? t('accountsSidebar.statusActive')
                              : t('accountsSidebar.statusInactive')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmation && (
        <div
          className="fixed inset-0 z-[1050] flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-transfer-title"
        >
          <div
            className="fixed inset-0 bg-gray-900/50 backdrop-blur-[1px]"
            onClick={() => setShowConfirmation(false)}
            role="presentation"
          />
          <div className="relative z-10 max-h-[min(90vh,640px)] w-full max-w-lg overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <h5 id="confirm-transfer-title" className="mb-0 text-lg font-semibold text-gray-900">
                {t('confirmModal.title')}
              </h5>
              <button
                type="button"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                onClick={() => setShowConfirmation(false)}
                aria-label={t('aria.close')}
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>
            <div className="px-4 py-4">
              <div className="mb-6 text-center">
                <i
                  className={`fas mb-3 text-4xl text-blue-600 ${transferType === 'wallet-to-account'
                      ? 'fa-arrow-down'
                      : transferType === 'account-to-wallet'
                        ? 'fa-arrow-up'
                        : 'fa-exchange-alt'
                    }`}
                ></i>
                <h4 className="text-lg font-bold text-gray-900">{t('confirmModal.summaryTitle')}</h4>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="text-center">
                  <div className="mb-3 rounded-lg border border-gray-200 p-3">
                    <h6 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      {t('confirmModal.from')}
                    </h6>
                    {transferType === 'account-to-account' && validation && (
                      <>
                        <div className="font-bold text-gray-900">
                          {validation.source_account.account_number}
                        </div>
                        <small className="text-gray-600">{validation.source_account.account_type}</small>
                        <div className="mt-2 text-xs text-gray-500">
                          {t('confirmModal.balance')}{' '}
                          {formatCurrency(
                            validation.source_account.balance,
                            validation.source_account.currency
                          )}
                        </div>
                      </>
                    )}
                    {transferType === 'wallet-to-account' && getSelectedWallet() && (
                      <>
                        <div className="font-bold text-gray-900">
                          {walletNamed(getSelectedWallet()!.currency)}
                        </div>
                        <small className="text-gray-600">{getSelectedWallet()!.currency}</small>
                        <div className="mt-2 text-xs text-gray-500">
                          {t('confirmModal.balance')}{' '}
                          {formatCurrency(
                            getSelectedWallet()!.balance,
                            getSelectedWallet()!.currency
                          )}
                        </div>
                      </>
                    )}
                    {transferType === 'account-to-wallet' && sourceAccountId && (
                      <>
                        <div className="font-bold text-gray-900">
                          {getAccountById(sourceAccountId)?.account_number}
                        </div>
                        <small className="text-gray-600">
                          {getAccountById(sourceAccountId)?.account_type}
                        </small>
                        <div className="mt-2 text-xs text-gray-500">
                          {t('confirmModal.balance')}{' '}
                          {formatCurrency(
                            getAccountById(sourceAccountId)?.balance || 0,
                            getAccountById(sourceAccountId)?.currency || 'USD'
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-center">
                  <div className="mb-3 rounded-lg border border-gray-200 p-3">
                    <h6 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      {t('confirmModal.to')}
                    </h6>
                    {transferType === 'account-to-account' && validation && (
                      <>
                        <div className="font-bold text-gray-900">
                          {validation.destination_account.account_number}
                        </div>
                        <small className="text-gray-600">
                          {validation.destination_account.account_type}
                        </small>
                        <div className="mt-2 text-xs text-gray-500">
                          {t('confirmModal.balance')}{' '}
                          {formatCurrency(
                            validation.destination_account.balance,
                            validation.destination_account.currency
                          )}
                        </div>
                      </>
                    )}
                    {transferType === 'wallet-to-account' && destinationAccountId && (
                      <>
                        <div className="font-bold text-gray-900">
                          {getAccountById(destinationAccountId)?.account_number}
                        </div>
                        <small className="text-gray-600">
                          {getAccountById(destinationAccountId)?.account_type}
                        </small>
                        <div className="mt-2 text-xs text-gray-500">
                          {t('confirmModal.balance')}{' '}
                          {formatCurrency(
                            getAccountById(destinationAccountId)?.balance || 0,
                            getAccountById(destinationAccountId)?.currency || 'USD'
                          )}
                        </div>
                      </>
                    )}
                    {transferType === 'account-to-wallet' && getSelectedWallet() && (
                      <>
                        <div className="font-bold text-gray-900">
                          {walletNamed(getSelectedWallet()!.currency)}
                        </div>
                        <small className="text-gray-600">{getSelectedWallet()!.currency}</small>
                        <div className="mt-2 text-xs text-gray-500">
                          {t('confirmModal.balance')}{' '}
                          {formatCurrency(
                            getSelectedWallet()!.balance,
                            getSelectedWallet()!.currency
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {formatCurrency(parseFloat(transferAmount) || 0)}
                </div>
                <div className="text-sm text-gray-500">{t('confirmModal.transferAmount')}</div>
              </div>

              {transferType === 'account-to-account' &&
                validation &&
                validation.currency_conversion_needed && (
                  <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                    <i className="fas fa-info-circle me-2 text-sky-600"></i>
                    {t('confirmModal.conversionNotice')}
                  </div>
                )}

              {description && (
                <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
                  <strong>{t('confirmModal.descriptionLabel')}</strong> {description}
                </div>
              )}

              <div className="mt-4">
                <p className="text-xs text-gray-500">
                  <strong className="text-gray-700">{t('confirmModal.important')}</strong>{' '}
                  {t('confirmModal.importantBody')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 bg-gray-50 px-4 py-3">
              <button
                type="button"
                className="inline-flex items-center border-0 justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:pointer-events-none disabled:opacity-50"
                onClick={() => setShowConfirmation(false)}
              >
                {t('confirmModal.cancel')}
              </button>
              <button
                type="button"
                className="inline-flex items-center border-0 justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:pointer-events-none disabled:opacity-50"
                onClick={executeTransfer}
                disabled={isTransferring}
              >
                {isTransferring ? (
                  <>
                    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-gray-200 border-t-blue-600 me-2" role="status" />
                    {t('confirmModal.processing')}
                  </>
                ) : (
                  <>
                    <i className="fas fa-check me-2"></i>
                    {t('confirmModal.confirm')}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="mt-3 w-full">
        <TransferHistory />
      </div>
    </div>
  );
};

export default InternalTransfers;