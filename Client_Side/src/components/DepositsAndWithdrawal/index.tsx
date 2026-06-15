import React, { useState, useCallback } from 'react';
import BankAccountForm from './BankAccountForm';
// import UWalletCliQ from './UWalletCliQ';
import Gate2PayCliQ from './Gate2PayCliQ';
import { CompanyBankWireSelector } from './CompanyBankWireSelector';
import CreditCardForm, { type CreditCard as CreditCardFormData } from './CreditCardForm';
import { bankAccountService, BankAccount, CreditCard, TransactionHistory, DepositRequest } from '../../utils/bankAccountService';
import { cliqAliasService } from '../../utils/cliqAliasService';
import type { CliqAlias } from '../../utils/cliqAliasService';
import CliqAliasFormModal, { type CliqSavePayload } from './CliqAliasFormModal';
import CliqAliasDeleteModal from './CliqAliasDeleteModal';
import CliqAliasListBlock from './CliqAliasListBlock';
import {
  getOrCreatePaymentIdempotencyKey,
  hyperpayDepositIntentScope,
  IDEMPOTENCY_HEADER,
  paytabsDepositIntentScope,
} from '../../utils/paymentIdempotency';
import { PSPCardManagement } from '../Gate2Pay/PSPCardManagement';
import { HyperPayPaymentModal } from '../HyperPayPaymentModal';
import { PayTabsPaymentModal } from '../PayTabsPaymentModal';
import { getClientId } from '../../hooks/useClientId';
import { api, endpoints } from '../../api';
import { useWallets } from '../../hooks/useWallets';
import { useDepositsData } from '../../hooks/useDepositsData';
import { PayChequeForm } from './PayChequeForm';
import { WalletCards } from './WalletCards';
import { TransactionHistoryTable } from './TransactionHistoryTable';
import { getCreditCardStatusBadge, getBankAccountStatusBadge } from './statusBadges';
import type { CurrencyOption } from './types';
import '../../styles/Deposits.css';
import '../../styles/BankAccountForm.css';
import '../../styles/CreditCardForm.css';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';

const DepositsAndWithdrawal: React.FC = () => {
  const clientId = getClientId();
  const {
    wallets,
    activeWalletId,
    setActiveWalletId,
    fetchWallets,
    selectedWallet,
    formatWalletBalance,
  } = useWallets(clientId);
  const {
    bankAccounts,
    setBankAccounts,
    creditCards,
    cliqAliases,
    transactions,
    prependTransaction,
    dataLoading,
    error,
    loadData,
  } = useDepositsData();

  const { t } = useTranslation('deposits');
  const [activeTab, setActiveTab] = useState<'deposit' | 'withdrawal'>('deposit');
  const [depositMethod, setDepositMethod] = useState<
      'gate2pay' |
      'mastercard' |
      'bankwire' |
      //  'cliq' | 
      'cliq_gate2pay'
      >('mastercard');
  const [withdrawalMethod, setWithdrawalMethod] = useState<
        'gate2pay' |
        'bank' | 
        'paycheque' |
        // 'cliq' | 
        'cliq_gate2pay'
        >('bank');
  const [payChequeAmount, setPayChequeAmount] = useState('');
  const [payChequeNote, setPayChequeNote] = useState('');
  const [payChequeCurrency, setPayChequeCurrency] = useState<CurrencyOption>('USD');
  const [payChequeAddress, setPayChequeAddress] = useState('');
  const [payChequeCity, setPayChequeCity] = useState('');
  const [payChequeCountry, setPayChequeCountry] = useState('');
  const [payChequePostalCode, setPayChequePostalCode] = useState('');
  const [payChequeLoading, setPayChequeLoading] = useState(false);
  const [payChequeError, setPayChequeError] = useState<string | null>(null);
  const [masterCardCurrency, setMasterCardCurrency] = useState<'JOD' | 'USD'>('USD');
  const [masterCardAmount, setMasterCardAmount] = useState('');
  const [payTabsPaymentUrl, setPayTabsPaymentUrl] = useState<string | null>(null);
  const [showPayTabsModal, setShowPayTabsModal] = useState(false);
  const [hyperPayPaymentUrl, setHyperPayPaymentUrl] = useState<string | null>(null);
  const [showHyperPayModal, setShowHyperPayModal] = useState(false);
  const [masterCardError, setMasterCardError] = useState<string | null>(null);
  const [masterCardLoading, setMasterCardLoading] = useState(false);
  const [bankWireCurrency, setBankWireCurrency] = useState<'USD' | 'JOD'>('USD');
  const [bankWireCompanyAccountId, setBankWireCompanyAccountId] = useState<string>('');
  const [bankWireAmount, setBankWireAmount] = useState('');
  const [bankWireUserBankAccountId, setBankWireUserBankAccountId] = useState('');
  const [bankWireProofFile, setBankWireProofFile] = useState<File | null>(null);
  const [bankWireError, setBankWireError] = useState<string | null>(null);
  const [bankWireLoading, setBankWireLoading] = useState(false);
  const [showBankForm, setShowBankForm] = useState(false);
  const [showCreditCardModal, setShowCreditCardModal] = useState(false);
  const [showCliqForm, setShowCliqForm] = useState(false);
  const [cliqFormMode, setCliqFormMode] = useState<'add' | 'edit'>('add');
  const [editingCliq, setEditingCliq] = useState<CliqAlias | null>(null);
  const [deleteCliqTarget, setDeleteCliqTarget] = useState<CliqAlias | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('');
  const [selectedCreditCardForDeposit, setSelectedCreditCardForDeposit] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const handleUwalletSuccess = useCallback(() => {
    fetchWallets();
    loadData();
  }, [fetchWallets, loadData]);

  const openCliqAliasAddModal = useCallback(() => {
    setCliqFormMode('add');
    setEditingCliq(null);
    setShowCliqForm(true);
  }, []);

  // Refetch wallets after Gate2Pay transaction
  const handleGate2PayComplete = () => {
    fetchWallets();
    loadData();
  };

  // MasterCard: USD → PayTabs, JOD → HyperPay
  const handleMasterCardProceed = async () => {
    setMasterCardError(null);
    const num = parseFloat(masterCardAmount);
    if (isNaN(num) || num <= 0) {
      setMasterCardError(t('mastercard.errors.validAmount'));
      return;
    }
    if (!selectedCreditCardForDeposit) {
      setMasterCardError(t('mastercard.errors.selectCard'));
      return;
    }
    const selectedCard = creditCards.find(c => (c.id ?? '') === selectedCreditCardForDeposit);
    if (!selectedCard || selectedCard.approvalStatus !== 'approved') {
      setMasterCardError(t('mastercard.errors.approvedCard'));
      return;
    }
    if (!clientId) {
      setMasterCardError(t('mastercard.errors.sessionExpired'));
      return;
    }
    const walletId = selectedWallet?.wallet_id ?? selectedWallet?.id;
    if (!walletId) {
      setMasterCardError(t('mastercard.errors.selectWallet'));
      return;
    }
    setMasterCardLoading(true);
    const returnUrl = `${window.location.origin}${window.location.pathname}`;
    try {
      if (masterCardCurrency === 'USD') {
        // USD → PayTabs
        const idem = getOrCreatePaymentIdempotencyKey(
          paytabsDepositIntentScope(clientId, walletId.toString(), num.toFixed(2), 'USD')
        );
        const res = await api.post<{ payment_url?: string; error?: string }>(
          endpoints.psp.paytabsDeposit(),
          {
            client_id: clientId,
            wallet_id: walletId.toString(),
            amount: num.toFixed(2),
            currency: 'USD',
            return_url: returnUrl,
          },
          { headers: { [IDEMPOTENCY_HEADER]: idem } }
        );
        const paymentUrl = (res as any)?.payment_url ?? (res as any)?.data?.payment_url;
        if (paymentUrl) {
          setPayTabsPaymentUrl(paymentUrl);
          setShowPayTabsModal(true);
          setMasterCardAmount('');
        } else {
          throw new Error((res as any)?.error ?? (res as any)?.message ?? t('mastercard.errors.paytabsFailed'));
        }
      } else {
        // JOD → HyperPay
        const idem = getOrCreatePaymentIdempotencyKey(
          hyperpayDepositIntentScope(clientId, walletId.toString(), num.toFixed(2), 'JOD')
        );
        const res = await api.post<{ payment_url?: string; error?: string }>(
          endpoints.psp.hyperpayDeposit(),
          {
            client_id: clientId,
            wallet_id: walletId.toString(),
            amount: num.toFixed(2),
            currency: 'JOD',
            return_url: returnUrl,
          },
          { headers: { [IDEMPOTENCY_HEADER]: idem } }
        );
        const paymentUrl = (res as any)?.payment_url ?? (res as any)?.data?.payment_url;
        if (paymentUrl) {
          setHyperPayPaymentUrl(paymentUrl);
          setShowHyperPayModal(true);
          setMasterCardAmount('');
        } else {
          throw new Error((res as any)?.error ?? (res as any)?.message ?? t('mastercard.errors.hyperpayFailed'));
        }
      }
    } catch (e) {
      setMasterCardError(e instanceof Error ? e.message : t('mastercard.errors.requestFailed'));
    } finally {
      setMasterCardLoading(false);
    }
  };

  const selectedWalletCurrency = selectedWallet?.currency ?? 'USD';

  const handleAddBankAccount = async (newAccount: BankAccount, password: string, file?: File | null) => {
    try {
      setLoading(true);
      const savedAccount = await bankAccountService.addBankAccount(newAccount, password);

      // If a file was selected, upload it
      if (file && savedAccount.id) {
        try {
          await bankAccountService.uploadDocument(savedAccount.id, file);
          alert(t('alerts.bankAddedWithDoc'));
        } catch (uploadErr) {
          console.error('Error uploading document:', uploadErr);
          alert(t('alerts.bankAddedDocFailed'));
        }
      } else {
        alert(t('alerts.bankAddedNoDoc'));
      }

      setBankAccounts([...bankAccounts, savedAccount]);
      setShowBankForm(false);
    } catch (err) {
      console.error('Error adding bank account:', err);
      alert(err instanceof Error ? err.message : t('alerts.bankAddFailed'));
    } finally {
      setLoading(false);
    }
  };

  const approvedCliqForUwallet = cliqAliases.filter(
    (a) => a.approvalStatus === 'approved' && a.isActive !== false
  );

  const handleCliqFormSave = async (password: string, payload: CliqSavePayload) => {
    if (payload.mode === 'add') {
      await cliqAliasService.addCliqAlias(password, {
        aliasType: payload.aliasType,
        aliasValue: payload.aliasValue,
      });
      alert(t('alerts.cliqAdded'));
    } else {
      if (!editingCliq?.id) return;
      await cliqAliasService.updateCliqAlias(editingCliq.id, password, { aliasValue: payload.aliasValue });
      alert(t('alerts.cliqUpdated'));
    }
    setShowCliqForm(false);
    setEditingCliq(null);
    await loadData();
  };

  const handleCliqDeleteConfirm = async (password: string) => {
    if (!deleteCliqTarget?.id) return;
    await cliqAliasService.deleteCliqAlias(deleteCliqTarget.id, password);
    setDeleteCliqTarget(null);
    await loadData();
    alert(t('alerts.cliqRemoved'));
  };

  const handleAddCreditCard = async (
    creditCard: Omit<CreditCardFormData, 'id' | 'createdAt' | 'updatedAt'>,
    password: string
  ): Promise<void> => {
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
      setShowCreditCardModal(false);
      alert(t('alerts.creditCardAdded'));
      loadData();
    } catch (err) {
      const message = err instanceof Error ? err.message : t('alerts.creditCardAddFailed');
      alert(message);
      throw err;
    }
  };

  const handleBankWireSubmit = async () => {
    setBankWireError(null);

    const num = parseFloat(bankWireAmount);
    if (isNaN(num) || num <= 0) {
      setBankWireError(t('bankWire.errors.validAmount'));
      return;
    }

    if (!bankWireCompanyAccountId) {
      setBankWireError(t('bankWire.errors.selectCompany'));
      return;
    }

    const approvedBankAccounts = bankAccounts.filter(a => a.approvalStatus === 'approved');
    if (approvedBankAccounts.length === 0) {
      setBankWireError(t('bankWire.errors.noApproved'));
      setShowBankForm(true);
      return;
    }

    if (!bankWireUserBankAccountId) {
      setBankWireError(t('bankWire.errors.selectSource'));
      return;
    }

    if (!bankWireProofFile) {
      setBankWireError(t('bankWire.errors.uploadReceipt'));
      return;
    }

    if (!clientId) {
      setBankWireError(t('bankWire.errors.sessionExpired'));
      return;
    }

    setBankWireLoading(true);
    try {
      const formData = new FormData();

      // API spec fields
      formData.append('deposit_type', 'bank');
      formData.append('amount', num.toString());
      formData.append('currency', bankWireCurrency);
      formData.append('bank_account_id', bankWireUserBankAccountId);
      // Optional description field – could be wired to an input later
      // formData.append('description', bankWireDescription);
      formData.append('receipts', bankWireProofFile);

      const res = await api.upload(
        `/api/v1/clients/${clientId}/wallet/deposit`,
        formData
      );

      const newTransaction =
        (res as any).transaction ??
        (res as any).data?.transaction;

      if (newTransaction) {
        prependTransaction(newTransaction);
      }

      setBankWireAmount('');
      setBankWireUserBankAccountId('');
      setBankWireProofFile(null);
      setBankWireCompanyAccountId('');

      alert(
        (res as any).message ??
        t('bankWire.successDefault')
      );

      fetchWallets();
      loadData();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : t('bankWire.errors.submitFailed');
      setBankWireError(msg);
    } finally {
      setBankWireLoading(false);
    }
  };

  const handlePayChequeSubmit = async () => {
    setPayChequeError(null);

    const num = parseFloat(payChequeAmount);
    const minAmount = 100;
    if (!payChequeAmount || isNaN(num) || num < minAmount) {
      setPayChequeError(t('payChequeErrors.minAmount', { min: minAmount, currency: payChequeCurrency }));
      return;
    }

    const address = payChequeAddress.trim();
    const city = payChequeCity.trim();
    const country = payChequeCountry.trim();
    const postalCode = payChequePostalCode.trim();
    if (!address) {
      setPayChequeError(t('payChequeErrors.address'));
      return;
    }
    if (!city) {
      setPayChequeError(t('payChequeErrors.city'));
      return;
    }
    if (!country) {
      setPayChequeError(t('payChequeErrors.country'));
      return;
    }
    if (!postalCode) {
      setPayChequeError(t('payChequeErrors.postal'));
      return;
    }

    if (!clientId) {
      setPayChequeError(t('payChequeErrors.sessionExpired'));
      return;
    }

    setPayChequeLoading(true);
    try {
      const res = await api.post<{
        success?: boolean;
        transaction?: any;
        wallet_balance?: { balance: number; reserved: number; available: number };
        message?: string;
      }>(`/api/v1/clients/${clientId}/wallet/withdraw`, {
        withdraw_type: 'cheque',
        amount: num,
        currency: payChequeCurrency,
        mailing_address: {
          address,
          city,
          country,
          postal_code: postalCode,
        },
        description: payChequeNote.trim() || 'Cheque withdrawal',
      });

      const newTransaction = (res as any).transaction ?? (res as any).data?.transaction;
      if (newTransaction) {
        prependTransaction(newTransaction);
      }
      setPayChequeAmount('');
      setPayChequeNote('');
      setPayChequeAddress('');
      setPayChequeCity('');
      setPayChequeCountry('');
      setPayChequePostalCode('');
      alert(
        (res as any).message ??
        t('alerts.chequeSuccess')
      );
      fetchWallets();
      loadData();
    } catch (err) {
      setPayChequeError(err instanceof Error ? err.message : t('alerts.chequeSubmitFailed'));
    } finally {
      setPayChequeLoading(false);
    }
  };

  const handleSubmitRequest = async () => {
    if (!selectedPaymentMethod || !amount || parseFloat(amount) <= 0) {
      alert(t('alerts.selectMethodAmount'));
      return;
    }

    // Parse the selected payment method to determine type and find the actual item
    const dashIndex = selectedPaymentMethod.indexOf('-');
    if (dashIndex === -1) {
      alert(t('alerts.invalidPaymentFormat'));
      return;
    }

    const paymentType = selectedPaymentMethod.substring(0, dashIndex);
    const paymentDetails = selectedPaymentMethod.substring(dashIndex + 1);

    // Withdrawal: bank only (Gate2Pay is handled in PSPCardManagement)
    if (activeTab === 'deposit' && paymentType === 'bank') {
      alert(t('alerts.bankOnlyWithdraw'));
      return;
    }
    if (activeTab === 'withdrawal' && paymentType !== 'bank') {
      alert(t('alerts.selectBankOrGate2pay'));
      return;
    }

    const selectedAccount = bankAccounts.find(account =>
      `${account.bankName} - ${account.iban.slice(-4)}` === paymentDetails
    );
    if (!selectedAccount || !selectedAccount.id) {
      alert(t('alerts.bankNotFound'));
      return;
    }

    if (!clientId) {
      alert(t('alerts.sessionExpired'));
      return;
    }

    setLoading(true);

    try {
      // Bank withdrawal: use wallet withdraw API (POST /clients/<client_id>/wallet/withdraw)
      if (activeTab === 'withdrawal' && paymentType === 'bank') {
        const numAmount = parseFloat(amount);
        const res = await api.post<{
          success?: boolean;
          transaction?: any;
          wallet_balance?: { balance: number; reserved: number; available: number };
          message?: string;
        }>(`/api/v1/clients/${clientId}/wallet/withdraw`, {
          withdraw_type: 'bank',
          amount: numAmount,
          currency: 'USD',
          bank_account_id: Number(selectedAccount.id) || selectedAccount.id,
          description: 'Bank transfer withdrawal',
        });

        const newTransaction = (res as any).transaction ?? (res as any).data?.transaction;
        if (newTransaction) {
          prependTransaction(newTransaction);
        }
        setAmount('');
        setSelectedPaymentMethod('');
        alert((res as any).message ?? t('alerts.bankWithdrawSuccess'));
        fetchWallets();
        loadData();
        return;
      }

      // Fallback: legacy deposit/withdrawal request (e.g. other payment types)
      const request: DepositRequest = {
        amount: parseFloat(amount),
        currency: 'USD',
        bankAccountId: selectedAccount.id,
        paymentMethodType: 'bank_account',
        type: activeTab
      };

      const newTransaction = await bankAccountService.submitDepositRequest(request);
      prependTransaction(newTransaction);
      setAmount('');
      setSelectedPaymentMethod('');
      alert(activeTab === 'deposit' ? t('alerts.requestSuccessDeposit') : t('alerts.requestSuccessWithdrawal'));
    } catch (err) {
      console.error('Error submitting request:', err);
      alert(err instanceof Error ? err.message : t('alerts.requestFailed'));
    } finally {
      setLoading(false);
    }
  };

  // Show loading state
  if (dataLoading) {
    return (
      <div className="deposits-container">
        <div className="text-center py-5">
          <div className="spinner-border text-primary mb-3" role="status">
            <span className="visually-hidden">{t('page.loadingAria')}</span>
          </div>
          <p className="text-muted">{t('page.loading')}</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="deposits-container">
        <div className="alert alert-danger" role="alert">
          <h4 className="alert-heading">{t('page.errorHeading')}</h4>
          <p>{error}</p>
          <button className="btn btn-outline-danger" onClick={loadData}>
            {t('page.tryAgain')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="row">
        <div className="col-12">
          <h2 className="text-3xl font-semibold mb-1">
            <i className="fas fa-money-bill me-2 text-primary"></i>
            {t('page.title')}
          </h2>
        </div>
        <div className="col-12">
          <div className="card">
            <div className="card-body">
              {/* Wallet section with Add Credit Card & Add Bank Account at top */}
              <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
                <div className="wallet-cards-row flex-grow-1">
                  <WalletCards
                    wallets={wallets}
                    activeWalletId={activeWalletId}
                    onSelectWallet={setActiveWalletId}
                    formatBalance={formatWalletBalance}
                  />
                </div>
                <div className="d-flex gap-2 flex-shrink-0">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowCreditCardModal(true)}
                  >
                    <i className="fas fa-credit-card me-1"></i>
                    {t('actions.addCreditCard')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    onClick={() => setShowBankForm(true)}
                  >
                    <i className="fas fa-university me-1"></i>
                    {t('actions.addBankAccount')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    onClick={openCliqAliasAddModal}
                  >
                    <i className="fas fa-bolt me-1"></i>
                    {t('actions.addCliqAlias')}
                  </button>
                </div>
              </div>

              {/* Tab Navigation: Deposit | Withdraw */}
              <ul className="nav nav-pills mb-3" role="tablist">
                <li className="nav-item" role="presentation">
                  <button
                    className={`nav-link ${activeTab === 'deposit' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('deposit'); setSelectedPaymentMethod(''); setMasterCardAmount(''); setMasterCardError(null); setBankWireError(null); }}
                    type="button"
                  >
                    <i className="fas fa-plus-circle me-2"></i>
                    {t('tabs.deposit')}
                  </button>
                </li>
                <li className="nav-item" role="presentation">
                  <button
                    className={`nav-link ${activeTab === 'withdrawal' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('withdrawal'); setSelectedPaymentMethod(''); setWithdrawalMethod('bank'); setPayChequeAmount(''); setPayChequeNote(''); setPayChequeError(null); }}
                    type="button"
                  >
                    <i className="fas fa-minus-circle me-2"></i>
                    {t('tabs.withdraw')}
                  </button>
                </li>
              </ul>

              {/* Deposit Tab: Gate2Pay (first) or MasterCard (second) */}
              {activeTab === 'deposit' && (
                <div className="mb-3 space-y-4">
                  <div className="text-base font-semibold text-gray-700">{t('depositMethod.choose')}</div>
                  <div className="flex flex-wrap gap-2">
                    <label
                      htmlFor="method-mastercard"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        depositMethod === 'mastercard'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="method-mastercard"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="depositMethod"
                        checked={depositMethod === 'mastercard'}
                        onChange={() => setDepositMethod('mastercard')}
                      />
                      <i className="fas fa-credit-card text-amber-500" aria-hidden />
                      <span className="font-semibold">{t('depositMethod.visaMastercard')}</span>
                    </label>
                    <label
                      htmlFor="method-gate2pay"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        depositMethod === 'gate2pay'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="method-gate2pay"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="depositMethod"
                        checked={depositMethod === 'gate2pay'}
                        onChange={() => {
                          setDepositMethod('gate2pay');
                          setMasterCardError(null);
                          setSelectedCreditCardForDeposit('');
                        }}
                      />
                      <i className="fas fa-credit-card text-blue-600" aria-hidden />
                      <span className="font-semibold">{t('depositMethod.gate2Pay')}</span>
                    </label>
                    <label
                      htmlFor="method-bankwire"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        depositMethod === 'bankwire'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="method-bankwire"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="depositMethod"
                        checked={depositMethod === 'bankwire'}
                        onChange={() => {
                          setDepositMethod('bankwire');
                          setBankWireError(null);
                        }}
                      />
                      <i className="fas fa-university text-sky-600" aria-hidden />
                      <span className="font-semibold">{t('depositMethod.bankWire')}</span>
                    </label>
                    <label
                      htmlFor="method-cliq-gate2pay"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        depositMethod === 'cliq_gate2pay'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="method-cliq-gate2pay"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="depositMethod"
                        checked={depositMethod === 'cliq_gate2pay'}
                        onChange={() => setDepositMethod('cliq_gate2pay')}
                      />
                      <i className="fas fa-mobile-alt text-emerald-600" aria-hidden />
                      <span className="font-semibold">{t('depositMethod.cliq')}</span>
                    </label>
                  </div>

                  {depositMethod === 'gate2pay' && (
                    <div className="mt-1">
                      {clientId ? (
                        <PSPCardManagement
                          clientId={clientId}
                          selectedWalletCurrency={selectedWalletCurrency}
                          onTransactionComplete={handleGate2PayComplete}
                        />
                      ) : (
                        <div
                          className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
                          role="status"
                        >
                          <i className="fas fa-info-circle mt-0.5 text-sky-600" aria-hidden />
                          <span>{t('gate2pay.sessionRequired')}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {depositMethod === 'mastercard' && (
                    <div className="mt-1 space-y-4">
                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <h3 className="mb-0 flex items-center gap-2 text-sm font-semibold text-gray-500">
                            <i className="fas fa-credit-card text-amber-500" aria-hidden />
                            {t('mastercard.yourCards')}
                          </h3>
                        </div>
                        {creditCards.length === 0 ? (
                          <div className="rounded-xl border border-gray-200 bg-gray-50 py-8 text-center text-gray-500">
                            <i className="fas fa-credit-card mb-3 text-3xl text-gray-400" aria-hidden />
                            <p className="mb-3 text-sm text-gray-600">{t('mastercard.noCards')}</p>
                            <button
                              type="button"
                              className="inline-flex items-center gap-2 rounded-lg border-2 border-amber-400 bg-white px-4 py-2 text-sm font-medium text-amber-900 shadow-sm transition-colors hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2"
                              onClick={() => setShowCreditCardModal(true)}
                            >
                              <i className="fas fa-plus" aria-hidden />
                              {t('mastercard.addCreditCard')}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {creditCards.map((card) => (
                              <div
                                key={card.id}
                                className={`rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md has-[:checked]:border-purple-500 has-[:checked]:ring-1 has-[:checked]:ring-purple-200 ${
                                  card.approvalStatus === 'rejected' || card.approvalStatus === 'pending'
                                    ? 'opacity-50'
                                    : ''
                                }`}
                              >
                                <div className="flex gap-3">
                                  <input
                                    className="mt-1 h-4 w-4 shrink-0 border-gray-300 text-purple-600 focus:ring-purple-500 disabled:opacity-50"
                                    type="radio"
                                    name="creditCardForDeposit"
                                    id={`mastercard-card-${card.id}`}
                                    value={card.id ?? ''}
                                    checked={selectedCreditCardForDeposit === (card.id ?? '')}
                                    onChange={(e) => setSelectedCreditCardForDeposit(e.target.value)}
                                    disabled={card.approvalStatus === 'rejected' || card.approvalStatus === 'pending'}
                                  />
                                  <label
                                    className="min-w-0 flex-1 cursor-pointer"
                                    htmlFor={`mastercard-card-${card.id}`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <i className="fas fa-credit-card text-amber-500" aria-hidden />
                                          <span className="font-semibold text-gray-900">{card.cardType}</span>
                                          {getCreditCardStatusBadge(card)}
                                        </div>
                                        <p className="mt-1 text-xs text-gray-500" dir="ltr">
                                          {t('mastercard.cardLine', {
                                            last4: card.cardNumber.replace(/\s/g, '').slice(-4),
                                            holder: card.cardHolderName,
                                          })}
                                        </p>
                                        <p className="text-xs text-gray-500" dir="ltr">
                                          {t('mastercard.expires', {
                                            month: card.expirationMonth,
                                            year: card.expirationYear,
                                          })}
                                        </p>
                                        {card.approvalStatus === 'rejected' && card.approvalReason && (
                                          <div className="mt-1 text-xs text-red-600">
                                            <i className="fas fa-exclamation-triangle me-1" aria-hidden />
                                            {t('mastercard.reasonPrefix')} {card.approvalReason}
                                          </div>
                                        )}
                                      </div>
                                      <div className="text-end text-xs text-gray-500">
                                        <div>{card.country}</div>
                                        {card.approvedBy && card.approvedAt && (
                                          <div className="mt-1">
                                            {t('mastercard.approvedBy', { name: card.approvedBy })}
                                            <br />
                                            {new Date(card.approvedAt).toLocaleDateString(i18n.language)}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </label>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <p className="text-sm text-gray-500">{t('mastercard.enterAmount')}</p>
                      {masterCardError && (
                        <div
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                          role="alert"
                        >
                          {masterCardError}
                        </div>
                      )}
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex flex-nowrap items-stretch max-w-[420px] rounded-lg overflow-hidden border border-gray-300 bg-white shadow-sm" dir="ltr">
                          <span className="flex min-w-[48px] items-center justify-center border-e border-gray-300 bg-gray-50 py-2.5 ps-4 pe-3 text-base font-medium text-gray-700">
                            {masterCardCurrency === 'JOD' ? 'JOD' : '$'}
                          </span>
                          <input
                            type="number"
                            className="min-w-[120px] flex-1 border-0 border-e border-gray-300 bg-white py-2.5 px-4 text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-0"
                            placeholder={t('mastercard.amountPlaceholder')}
                            value={masterCardAmount}
                            onChange={(e) => setMasterCardAmount(e.target.value)}
                            min="0"
                            step="0.01"
                            aria-label={t('mastercard.amountAria')}
                          />
                          <select
                            className="mastercard-select-arrow flex-none min-w-[100px] border-0 bg-gray-50 py-2.5 ps-3 pe-8 text-base font-medium text-gray-700 cursor-pointer appearance-none focus:outline-none"
                            value={masterCardCurrency}
                            onChange={(e) => setMasterCardCurrency(e.target.value as 'JOD' | 'USD')}
                            aria-label={t('mastercard.currencyAria')}
                          >
                            <option value="USD">USD</option>
                            <option value="JOD">JOD</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          className="rounded-lg border border-green-700 bg-green-600 px-4 py-2.5 font-medium text-white shadow-sm transition-colors hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:opacity-70"
                          onClick={handleMasterCardProceed}
                          disabled={masterCardLoading || !selectedCreditCardForDeposit || creditCards.find(c => (c.id ?? '') === selectedCreditCardForDeposit)?.approvalStatus !== 'approved'}
                        >
                          {masterCardLoading ? (
                            <>
                              <span
                                className="me-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent align-[-0.125em]"
                                aria-hidden
                              />
                              {t('mastercard.processing')}
                            </>
                          ) : (
                            t('mastercard.proceedToPayment')
                          )}
                        </button>
                      </div>
                      <p className="mt-1.5 block text-xs text-gray-500">{t('mastercard.minimumUsd')}</p>
                      {(!selectedCreditCardForDeposit ||
                        creditCards.find((c) => (c.id ?? '') === selectedCreditCardForDeposit)?.approvalStatus !==
                          'approved') && (
                        <p className="mt-1.5 block text-xs text-amber-700">
                          {t('mastercard.selectApprovedHint')}
                        </p>
                      )}
                    </div>
                  )}

                  {depositMethod === 'bankwire' && (
                    <div className="mt-1 grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {/* Left column: user inputs and actions */}
                      <div className="flex flex-col gap-3">
                        <div>
                          <label className="mb-1.5 block text-sm font-semibold text-gray-700">{t('bankWire.currency')}</label>
                          <select
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            value={bankWireCurrency}
                            onChange={(e) => setBankWireCurrency(e.target.value as 'USD' | 'JOD')}
                            aria-label={t('bankWire.currencyAria')}
                          >
                            <option value="USD">USD</option>
                            <option value="JOD">JOD</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1.5">{t('bankWire.amountLabel')}</label>
                          <div className="flex rounded-lg border border-gray-300 bg-white overflow-hidden shadow-sm focus-within:ring-1 focus-within:ring-blue-500 focus-within:border-blue-500" dir="ltr">
                            <span className="inline-flex items-center px-3 py-2.5 bg-gray-50 border-e border-gray-300 text-sm font-medium text-gray-700">
                              {bankWireCurrency === 'JOD' ? 'JOD' : 'USD'}
                            </span>
                            <input
                              type="number"
                              className="min-w-0 flex-1 border-0 px-3 py-2.5 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-0"
                              placeholder={t('bankWire.amountPlaceholder')}
                              value={bankWireAmount}
                              onChange={(e) => setBankWireAmount(e.target.value)}
                              min="0"
                              step="0.01"
                              aria-label={t('mastercard.amountAria')}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <label className="text-sm font-semibold text-gray-700">
                              {t('bankWire.selectedApprovedLabel')}
                            </label>
                            {/* {bankAccounts.length > 0 && (
                              <button
                                type="button"
                                className="inline-flex border-0 bg-blue-600 text-white hover:text-white hover:bg-blue-700 items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-medium shadow-sm focus:outline-none mb-1"
                                onClick={() => setShowBankForm(true)}
                              >
                                <i className="fas fa-plus me-1" aria-hidden></i>
                                Add Bank Account
                              </button>
                            )} */}
                          </div>
                          {bankAccounts.length === 0 ? (
                            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                              <p className="text-gray-600 text-sm mb-3">{t('bankWire.noBankYet')}</p>
                              <button
                                type="button"
                                className="inline-flex border-0 bg-blue-600 text-white hover:text-white hover:bg-blue-700 items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                                onClick={() => setShowBankForm(true)}
                              >
                                <i className="fas fa-plus" aria-hidden></i>
                                {t('bankWire.addBankAccount')}
                              </button>
                            </div>
                          ) : (
                            <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                              {bankAccounts.map((account) => (
                                <div
                                  key={account.id}
                                  className={`rounded-xl border border-gray-200 bg-white p-3 shadow-sm transition-colors hover:border-blue-300 hover:bg-gray-50/50 has-[:checked]:border-blue-600 has-[:checked]:bg-sky-50/40 ${
                                    account.approvalStatus === 'rejected' || account.approvalStatus === 'pending'
                                      ? 'opacity-60'
                                      : ''
                                  }`}
                                >
                                  <div className="flex gap-3">
                                    <input
                                      className="mt-1 h-4 w-4 shrink-0 border-gray-300 text-purple-600 focus:ring-purple-500 disabled:opacity-50"
                                      type="radio"
                                      name="bankWireBankAccount"
                                      id={`bankwire-bank-${account.id}`}
                                      value={account.id ?? ''}
                                      checked={bankWireUserBankAccountId === (account.id ?? '')}
                                      onChange={(e) => setBankWireUserBankAccountId(e.target.value)}
                                      disabled={
                                        account.approvalStatus === 'rejected' || account.approvalStatus === 'pending'
                                      }
                                    />
                                    <label
                                      className="min-w-0 flex-1 cursor-pointer text-start"
                                      htmlFor={`bankwire-bank-${account.id}`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <i className="fas fa-university text-blue-600" aria-hidden />
                                            <span className="font-semibold text-gray-900">{account.bankName}</span>
                                            {getBankAccountStatusBadge(account)}
                                          </div>
                                          <p className="mt-1 text-xs text-gray-500" dir="ltr">
                                            {t('bankWire.ibanLine', {
                                              last4: account.iban.slice(-4),
                                              firstName: account.beneficiaryFirstName,
                                              lastName: account.beneficiaryLastName,
                                            })}
                                          </p>
                                          {account.approvalStatus === 'rejected' && account.approvalReason && (
                                            <div className="mt-1 text-xs text-red-600">
                                              <i className="fas fa-exclamation-triangle me-1" aria-hidden />
                                              {t('bankWire.reasonPrefix')} {account.approvalReason}
                                            </div>
                                          )}
                                          {account.approvalStatus === 'pending' && (
                                            <div className="mt-1 text-xs text-amber-700">
                                              <i className="fas fa-info-circle me-1" aria-hidden />
                                              {t('bankWire.pendingReview')}
                                            </div>
                                          )}
                                        </div>
                                        <div className="text-end text-xs text-gray-500">
                                          <div>{account.country}</div>
                                          {account.approvedBy && account.approvedAt && (
                                            <div className="mt-1">
                                              {t('bankWire.approvedBy', { name: account.approvedBy })}
                                              <br />
                                              {new Date(account.approvedAt).toLocaleDateString(i18n.language)}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </label>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          {bankAccounts.length > 0 && !bankAccounts.some((a) => a.approvalStatus === 'approved') && (
                            <p className="mt-2 text-sm text-amber-600">
                              <i className="fas fa-exclamation-circle me-1" aria-hidden />
                              {t('bankWire.mustApproveFirst')}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-700">{t('bankWire.proofLabel')}</label>
                          <div className="flex rounded-lg border border-gray-300 bg-white px-3 py-2 shadow-sm">
                            <input
                              type="file"
                              className="block w-full text-sm text-gray-500 file:me-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-4 file:py-2 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-200"
                              accept=".pdf,.jpg,.jpeg,.png"
                              onChange={(e) => setBankWireProofFile(e.target.files?.[0] ?? null)}
                              aria-label={t('bankWire.proofAria')}
                            />
                          </div>
                          {bankWireProofFile && (
                            <p className="mt-1 text-sm text-gray-500">{t('bankWire.selectedFile', { name: bankWireProofFile.name })}</p>
                          )}
                        </div>

                        {bankWireError && (
                          <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                            {bankWireError}
                          </div>
                        )}

                        <button
                          type="button"
                          className="w-full rounded-lg border-0 bg-green-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:opacity-60 disabled:pointer-events-none"
                          onClick={handleBankWireSubmit}
                          disabled={bankWireLoading || !bankWireAmount || !bankWireCompanyAccountId || !bankWireUserBankAccountId || !bankWireProofFile}
                        >
                          {bankWireLoading ? (
                            <>
                              <span
                                className="me-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent align-[-0.125em]"
                                aria-hidden
                              />
                              {t('bankWire.submitting')}
                            </>
                          ) : (
                            t('bankWire.submitButton')
                          )}
                        </button>
                      </div>

                      {/* Right column: company bank account selector + details */}
                      <CompanyBankWireSelector
                        value={bankWireCompanyAccountId}
                        onChange={setBankWireCompanyAccountId}
                      />
                    </div>
                  )}

                  {/* {depositMethod === 'cliq' && (
                    <>
                      <CliqAliasListBlock
                        cliqAliases={cliqAliases}
                        onEdit={(row) => {
                          if (row.approvalStatus !== 'pending') return;
                          setCliqFormMode('edit');
                          setEditingCliq(row);
                          setShowCliqForm(true);
                        }}
                        onDelete={(row) => setDeleteCliqTarget(row)}
                      />
                      <UWalletCliQ
                        mode="deposit"
                        clientId={clientId}
                        onSuccess={handleUwalletSuccess}
                        approvedCliqAliases={approvedCliqForUwallet}
                        onAddCliqAlias={openCliqAliasAddModal}
                      />
                    </>
                  )} */}

                  {depositMethod === 'cliq_gate2pay' && (
                    <div className="mt-1 space-y-4">
                      <CliqAliasListBlock
                        cliqAliases={cliqAliases}
                        onEdit={(row) => {
                          if (row.approvalStatus !== 'pending') return;
                          setCliqFormMode('edit');
                          setEditingCliq(row);
                          setShowCliqForm(true);
                        }}
                        onDelete={(row) => setDeleteCliqTarget(row)}
                      />
                      <Gate2PayCliQ
                        mode="deposit"
                        clientId={clientId}
                        onSuccess={handleUwalletSuccess}
                        approvedCliqAliases={approvedCliqForUwallet}
                        onAddCliqAlias={openCliqAliasAddModal}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Withdrawal Tab: Choose method (Gate2Pay | Bank | Pay cheque) – same pattern as Deposit */}
              {activeTab === 'withdrawal' && (
                <div className="mb-3 space-y-4">
                  <div className="text-base font-semibold text-gray-700">{t('withdrawMethod.choose')}</div>
                  <div className="flex flex-wrap gap-2">
                    <label
                      htmlFor="withdraw-method-bank"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        withdrawalMethod === 'bank'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="withdraw-method-bank"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="withdrawalMethod"
                        checked={withdrawalMethod === 'bank'}
                        onChange={() => setWithdrawalMethod('bank')}
                      />
                      <i className="fas fa-university text-blue-600" aria-hidden />
                      <span className="font-semibold">{t('withdrawMethod.bank')}</span>
                    </label>
                    <label
                      htmlFor="withdraw-method-gate2pay"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        withdrawalMethod === 'gate2pay'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="withdraw-method-gate2pay"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="withdrawalMethod"
                        checked={withdrawalMethod === 'gate2pay'}
                        onChange={() => setWithdrawalMethod('gate2pay')}
                      />
                      <i className="fas fa-credit-card text-blue-600" aria-hidden />
                      <span className="font-semibold">{t('withdrawMethod.gate2Pay')}</span>
                    </label>

                    <label
                      htmlFor="withdraw-method-paycheque"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        withdrawalMethod === 'paycheque'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="withdraw-method-paycheque"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="withdrawalMethod"
                        checked={withdrawalMethod === 'paycheque'}
                        onChange={() => {
                          setWithdrawalMethod('paycheque');
                          setPayChequeError(null);
                        }}
                      />
                      <i className="fas fa-money-check-alt text-amber-500" aria-hidden />
                      <span className="font-semibold">{t('withdrawMethod.payCheque')}</span>
                    </label>
                    <label
                      htmlFor="withdraw-method-cliq-gate2pay"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-sm font-medium shadow-sm transition-colors ${
                        withdrawalMethod === 'cliq_gate2pay'
                          ? 'border-purple-500 bg-purple-50 text-purple-900'
                          : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                      }`}
                    >
                      <input
                        id="withdraw-method-cliq-gate2pay"
                        className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-purple-500"
                        type="radio"
                        name="withdrawalMethod"
                        checked={withdrawalMethod === 'cliq_gate2pay'}
                        onChange={() => setWithdrawalMethod('cliq_gate2pay')}
                      />
                      <i className="fas fa-mobile-alt text-emerald-600" aria-hidden />
                      <span className="font-semibold">{t('withdrawMethod.cliq')}</span>
                    </label>
                  </div>

                  {/* Gate2Pay withdrawal */}
                  {withdrawalMethod === 'gate2pay' && (
                    <div className="mt-1">
                      {clientId ? (
                        <PSPCardManagement
                          clientId={clientId}
                          selectedWalletCurrency={selectedWalletCurrency}
                          onTransactionComplete={handleGate2PayComplete}
                        />
                      ) : (
                        <div
                          className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
                          role="status"
                        >
                          <i className="fas fa-info-circle mt-0.5 text-sky-600" aria-hidden />
                          <span>{t('gate2pay.sessionRequired')}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bank withdrawal */}
                  {withdrawalMethod === 'bank' && (
                    <div className="mt-1 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="mb-0 flex items-center gap-2 text-sm font-semibold text-gray-500">
                          <i className="fas fa-university text-blue-600" aria-hidden />
                          {t('withdrawalBank.sectionTitle')}
                        </h3>
                        <button
                          type="button"
                          className="inline-flex items-center gap-2 rounded-lg border-0 bg-blue-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                          onClick={() => setShowBankForm(true)}
                        >
                          <i className="fas fa-plus" aria-hidden />
                          {t('withdrawalBank.addBankAccount')}
                        </button>
                      </div>
                      {bankAccounts.length === 0 ? (
                        <div className="rounded-xl border border-gray-200 bg-gray-50 py-8 text-center text-sm text-gray-600">
                          <p className="mb-3">{t('withdrawalBank.noAccounts')}</p>
                          <button
                            type="button"
                            className="inline-flex items-center gap-2 rounded-lg border border-blue-600 bg-white px-4 py-2 text-sm font-medium text-blue-700 shadow-sm transition-colors hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                            onClick={() => setShowBankForm(true)}
                          >
                            <i className="fas fa-university" aria-hidden />
                            {t('withdrawalBank.addBankAccount')}
                          </button>
                        </div>
                      ) : (
                        <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                          {bankAccounts.map((account) => (
                            <div
                              key={account.id}
                              className={`rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md has-[:checked]:border-purple-500 has-[:checked]:ring-1 has-[:checked]:ring-purple-200 ${
                                account.approvalStatus === 'rejected' || account.approvalStatus === 'pending'
                                  ? 'opacity-50'
                                  : ''
                              }`}
                            >
                              <div className="flex gap-3">
                                <input
                                  className="mt-1 h-4 w-4 shrink-0 border-gray-300 text-purple-600 focus:ring-purple-500 disabled:opacity-50"
                                  type="radio"
                                  name="paymentMethod"
                                  id={`bank-${account.id}`}
                                  value={`bank-${account.bankName} - ${account.iban.slice(-4)}`}
                                  checked={
                                    selectedPaymentMethod ===
                                    `bank-${account.bankName} - ${account.iban.slice(-4)}`
                                  }
                                  onChange={(e) => setSelectedPaymentMethod(e.target.value)}
                                  disabled={
                                    account.approvalStatus === 'rejected' || account.approvalStatus === 'pending'
                                  }
                                />
                                <label
                                  className="min-w-0 flex-1 cursor-pointer"
                                  htmlFor={`bank-${account.id}`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <i className="fas fa-university text-blue-600" aria-hidden />
                                        <span className="font-semibold text-gray-900">{account.bankName}</span>
                                        {getBankAccountStatusBadge(account)}
                                      </div>
                                      <p className="mt-1 text-xs text-gray-500" dir="ltr">
                                        {t('withdrawalBank.ibanLine', {
                                          last4: account.iban.slice(-4),
                                          firstName: account.beneficiaryFirstName,
                                          lastName: account.beneficiaryLastName,
                                        })}
                                      </p>
                                      {account.approvalStatus === 'rejected' && account.approvalReason && (
                                        <div className="mt-1 text-xs text-red-600">
                                          <i className="fas fa-exclamation-triangle me-1" aria-hidden />
                                          {t('withdrawalBank.reasonPrefix')} {account.approvalReason}
                                        </div>
                                      )}
                                      {account.approvalStatus === 'pending' && !account.documentUrl && (
                                        <div className="mt-1 text-xs text-amber-700">
                                          <i className="fas fa-info-circle me-1" aria-hidden />
                                          {t('withdrawalBank.documentRequired')}
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-end text-xs text-gray-500">
                                      <div>{account.country}</div>
                                      {account.approvedBy && account.approvedAt && (
                                        <div className="mt-1">
                                          {t('withdrawalBank.approvedBy', { name: account.approvedBy })}
                                          <br />
                                          {new Date(account.approvedAt).toLocaleDateString(i18n.language)}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </label>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {withdrawalMethod === 'paycheque' && (
                    <div className="mt-1">
                      <PayChequeForm
                        currency={payChequeCurrency}
                        onCurrencyChange={setPayChequeCurrency}
                        amount={payChequeAmount}
                        onAmountChange={setPayChequeAmount}
                        description={payChequeNote}
                        onDescriptionChange={setPayChequeNote}
                        address={payChequeAddress}
                        onAddressChange={setPayChequeAddress}
                        city={payChequeCity}
                        onCityChange={setPayChequeCity}
                        postalCode={payChequePostalCode}
                        onPostalCodeChange={setPayChequePostalCode}
                        country={payChequeCountry}
                        onCountryChange={setPayChequeCountry}
                        loading={payChequeLoading}
                        error={payChequeError}
                        onSubmit={handlePayChequeSubmit}
                      />
                    </div>
                  )}

                  {/* {withdrawalMethod === 'cliq' && (
                    <>
                      <CliqAliasListBlock
                        cliqAliases={cliqAliases}
                        onEdit={(row) => {
                          if (row.approvalStatus !== 'pending') return;
                          setCliqFormMode('edit');
                          setEditingCliq(row);
                          setShowCliqForm(true);
                        }}
                        onDelete={(row) => setDeleteCliqTarget(row)}
                      />
                      <UWalletCliQ
                        mode="withdrawal"
                        clientId={clientId}
                        onSuccess={handleUwalletSuccess}
                        approvedCliqAliases={approvedCliqForUwallet}
                        onAddCliqAlias={openCliqAliasAddModal}
                      />
                    </>
                  )} */}

                  {withdrawalMethod === 'cliq_gate2pay' && (
                    <div className="mt-1 space-y-4">
                      <CliqAliasListBlock
                        cliqAliases={cliqAliases}
                        onEdit={(row) => {
                          if (row.approvalStatus !== 'pending') return;
                          setCliqFormMode('edit');
                          setEditingCliq(row);
                          setShowCliqForm(true);
                        }}
                        onDelete={(row) => setDeleteCliqTarget(row)}
                      />
                      <Gate2PayCliQ
                        mode="withdrawal"
                        clientId={clientId}
                        onSuccess={handleUwalletSuccess}
                        approvedCliqAliases={approvedCliqForUwallet}
                        onAddCliqAlias={openCliqAliasAddModal}
                      />
                    </div>
                  )}

                  {/* Amount Input - Withdraw via Bank: show when Bank method and a bank account is selected */}
                  {activeTab === 'withdrawal' &&
                    withdrawalMethod === 'bank' &&
                    bankAccounts.some((account) => account.approvalStatus === 'approved') &&
                    selectedPaymentMethod.startsWith('bank-') && (
                      <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50/80 p-4 shadow-sm">
                        <h3 className="mb-3 text-base font-semibold text-gray-800">{t('withdrawalBank.amountSectionTitle')}</h3>
                        <div className="flex flex-col gap-4 md:flex-row md:items-end">
                          <div className="min-w-0 flex-1">
                            <div className="flex max-w-md overflow-hidden rounded-lg border border-gray-300 bg-white shadow-sm" dir="ltr">
                              <span className="inline-flex items-center border-e border-gray-300 bg-gray-50 px-3 py-2.5 text-sm font-medium text-gray-700">
                                $
                              </span>
                              <input
                                type="number"
                                className="min-w-0 flex-1 border-0 px-3 py-2.5 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-0"
                                placeholder={t('withdrawalBank.amountPlaceholder')}
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                min="10"
                                step="0.01"
                                aria-label={t('withdrawalBank.amountAria')}
                              />
                              <span className="inline-flex items-center border-s border-gray-300 bg-gray-50 px-3 py-2.5 text-sm text-gray-600">
                                USD
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-gray-500">{t('withdrawalBank.minimumUsd')}</p>
                          </div>
                          <button
                            type="button"
                            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-green-700 bg-green-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 md:w-auto md:min-w-[220px]"
                            onClick={handleSubmitRequest}
                            disabled={loading || !selectedPaymentMethod || !amount}
                          >
                            {loading ? (
                              <>
                                <span
                                  className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                                  aria-hidden
                                />
                                {t('withdrawalBank.processing')}
                              </>
                            ) : (
                              <>
                                <i className="fas fa-arrow-up" aria-hidden />
                                {t('withdrawalBank.submitRequest')}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                  {/* No approved bank accounts - when Bank method selected */}
                  {activeTab === 'withdrawal' &&
                    withdrawalMethod === 'bank' &&
                    bankAccounts.length > 0 &&
                    !bankAccounts.some((account) => account.approvalStatus === 'approved') && (
                      <div
                        className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-4 text-sky-950 shadow-sm"
                        role="status"
                      >
                        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-sky-900">
                          <i className="fas fa-info-circle text-sky-600" aria-hidden />
                          {t('withdrawalBank.approvalBannerTitle')}
                        </h3>
                        <p className="mb-2 text-sm text-sky-900/90">
                          {t('withdrawalBank.approvalBannerBody')}
                        </p>
                        {bankAccounts.some((account) => !account.documentUrl) && (
                          <p className="text-xs text-sky-800/80">
                            {t('withdrawalBank.uploadDocsHint')}
                          </p>
                        )}
                      </div>
                    )}
                </div>
              )}

              <TransactionHistoryTable transactions={transactions} />
            </div>
          </div>
        </div>
      </div>

      {/* Bank Account Form Modal */}
      {showBankForm && (
        <BankAccountForm
          onSave={handleAddBankAccount}
          onCancel={() => setShowBankForm(false)}
        />
      )}

      {/* Add Credit Card – same popup pattern as Add Bank Account (CreditCardForm) */}
      {showCreditCardModal && (
        <CreditCardForm
          onSave={handleAddCreditCard}
          onCancel={() => setShowCreditCardModal(false)}
        />
      )}

      {showCliqForm && (
        <CliqAliasFormModal
          mode={cliqFormMode}
          initial={cliqFormMode === 'edit' ? editingCliq : null}
          onSave={handleCliqFormSave}
          onCancel={() => {
            setShowCliqForm(false);
            setEditingCliq(null);
          }}
        />
      )}

      {deleteCliqTarget && (
        <CliqAliasDeleteModal
          cliq={deleteCliqTarget}
          onConfirm={async (password) => {
            try {
              await handleCliqDeleteConfirm(password);
            } catch (e) {
              alert(e instanceof Error ? e.message : t('alerts.cliqRemoveFailed'));
            }
          }}
          onCancel={() => setDeleteCliqTarget(null)}
        />
      )}

      {/* PayTabs modal (USD) */}
      {showPayTabsModal && payTabsPaymentUrl && (
        <PayTabsPaymentModal
          paymentUrl={payTabsPaymentUrl}
          onClose={() => {
            setShowPayTabsModal(false);
            setPayTabsPaymentUrl(null);
            fetchWallets();
            loadData();
          }}
        />
      )}

      {/* HyperPay modal (JOD) */}
      {showHyperPayModal && hyperPayPaymentUrl && (
        <HyperPayPaymentModal
          paymentUrl={hyperPayPaymentUrl}
          onClose={() => {
            setShowHyperPayModal(false);
            setHyperPayPaymentUrl(null);
            fetchWallets();
            loadData();
          }}
        />
      )}
    </div>
  );
};

export default DepositsAndWithdrawal;