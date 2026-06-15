import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n/i18n';
import { api, endpoints } from '../../api';
import {
  getOrCreatePaymentIdempotencyKey,
  IDEMPOTENCY_HEADER,
  clearPaymentIdempotencyKey,
  cliqGate2PayDepositIntentScope,
  cliqGate2PayWithdrawalIntentScope,
  cliqGate2PayDirectDepositIntentScope,
} from '../../utils/paymentIdempotency';
import type { CliqAlias } from '../../utils/cliqAliasService';
import { mapCliqAliasToUwallet } from '../../utils/cliqAliasService';

export type Gate2PayCliQMode = 'deposit' | 'withdrawal';

export type CliqGate2PayCurrency = 'USD' | 'JOD' | 'EUR' | 'GBP';

export interface Gate2PayCliQProps {
  mode: Gate2PayCliQMode;
  clientId: string | null;
  onSuccess: () => void;
  approvedCliqAliases: CliqAlias[];
  onAddCliqAlias?: () => void;
}

function Spinner({ tone }: { tone: 'onLight' | 'onDark' | 'sky' }) {
  const border =
    tone === 'onDark'
      ? 'border-white border-t-transparent'
      : tone === 'sky'
        ? 'border-sky-600 border-t-transparent'
        : 'border-emerald-600 border-t-transparent';
  return (
    <span
      className={`inline-block size-4 shrink-0 animate-spin rounded-full border-2 ${border}`}
      role="status"
      aria-hidden
    />
  );
}

function unwrapApi<T extends Record<string, unknown>>(res: unknown): T {
  const r = res as { data?: T } & T;
  if (r?.data != null && typeof r.data === 'object') {
    return r.data as T;
  }
  return r as T;
}

function roundMoney(n: number): number {
  return parseFloat(n.toFixed(2));
}

type DepositPhase = 'enter' | 'confirmIntent' | 'submitted';

const POLL_INTERVAL_MS = 8000;
const POLL_MAX_MS = 5 * 60 * 1000;

function pickGate2PayTxId(res: Record<string, unknown>): string | null {
  const candidates = [
    res.gate2pay_transaction_id,
    res.gate2Pay_transaction_id,
    res.psp_transaction_id,
    res.pspTransactionId,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
    if (typeof c === 'number' && Number.isFinite(c)) return String(c);
  }
  return null;
}

const Gate2PayCliQ: React.FC<Gate2PayCliQProps> = ({
  mode,
  clientId,
  onSuccess,
  approvedCliqAliases,
  onAddCliqAlias,
}) => {
  const { t } = useTranslation('deposits');
  const apiErr = useCallback(
    (err: unknown): string => {
      if (err instanceof Error && err.message) return err.message;
      return t('cliqGate2pay.requestFailed');
    },
    [t]
  );

  const blockDir = i18n.language === 'ar' ? 'rtl' : 'ltr';

  const [currency, setCurrency] = useState<CliqGate2PayCurrency>('USD');
  const [aliasInput, setAliasInput] = useState('');
  const [selectedCliqId, setSelectedCliqId] = useState('');
  const [tradingAccountNumber, setTradingAccountNumber] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositPhase, setDepositPhase] = useState<DepositPhase>('enter');
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositResult, setDepositResult] = useState<{
    wallet_transaction_id: number;
    receiver_name?: string;
    amount_jod?: number;
    transaction_fees?: number;
    transaction_total_jod?: number;
    amount_usd?: number;
    message?: string;
  } | null>(null);
  const [gate2payTxId, setGate2payTxId] = useState<string | null>(null);
  const [inquiryStatus, setInquiryStatus] = useState<'pending' | 'completed' | 'rejected' | 'idle' | 'timeout'>('idle');

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollStartedAtRef = useRef<number | null>(null);
  const depositIdemScopeRef = useRef<string | null>(null);

  const clearDepositIdempotencyScope = useCallback(() => {
    if (depositIdemScopeRef.current) {
      clearPaymentIdempotencyKey(depositIdemScopeRef.current);
      depositIdemScopeRef.current = null;
    }
  }, []);

  const [directTxId, setDirectTxId] = useState('');
  const [directAmount, setDirectAmount] = useState('');
  const [directCurrency, setDirectCurrency] = useState<CliqGate2PayCurrency>('USD');
  const [directLoading, setDirectLoading] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);
  const [directDone, setDirectDone] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawDone, setWithdrawDone] = useState(false);

  useEffect(() => {
    setSelectedCliqId('');
  }, [approvedCliqAliases, mode]);

  const resolveAliasValue = (): string => {
    const trimmed = aliasInput.trim();
    if (trimmed) return trimmed;
    const selected = approvedCliqAliases.find((a) => a.id === selectedCliqId);
    if (!selected) return '';
    return mapCliqAliasToUwallet(selected).alias_value;
  };

  const goDepositReview = () => {
    setDepositError(null);
    const num = parseFloat(depositAmount);
    if (isNaN(num) || num <= 0) {
      setDepositError(t('cliqGate2pay.errors.depositValidAmount'));
      return;
    }
    const alias = resolveAliasValue();
    if (!alias) {
      setDepositError(t('cliqGate2pay.errors.depositAliasRequired'));
      return;
    }
    setDepositPhase('confirmIntent');
  };

  const submitDeposit = async () => {
    setDepositError(null);
    const num = parseFloat(depositAmount);
    const alias_value = resolveAliasValue();
    if (!clientId || !alias_value || isNaN(num) || num <= 0) {
      setDepositError(t('cliqGate2pay.errors.missingSession'));
      return;
    }
    setDepositLoading(true);
    const idemScope = cliqGate2PayDepositIntentScope(clientId, alias_value, num, currency);
    depositIdemScopeRef.current = idemScope;
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);
    const body: Record<string, unknown> = {
      client_id: clientId,
      amount: roundMoney(num),
      currency,
      alias_value,
    };
    const tac = tradingAccountNumber.trim();
    if (tac) body.trading_account_number = tac;
    try {
      const raw = await api.post<Record<string, unknown>>(endpoints.psp.cliq.deposit(), body, {
        headers: { [IDEMPOTENCY_HEADER]: idemKey },
      });
      const res = unwrapApi<Record<string, unknown>>(raw);
      const wid = res.wallet_transaction_id;
      if (typeof wid !== 'number') {
        throw new Error(t('cliqGate2pay.unexpectedResponse'));
      }
      setDepositResult({
        wallet_transaction_id: wid,
        receiver_name: typeof res.receiver_name === 'string' ? res.receiver_name : undefined,
        amount_jod: typeof res.amount_jod === 'number' ? res.amount_jod : undefined,
        transaction_fees: typeof res.transaction_fees === 'number' ? res.transaction_fees : undefined,
        transaction_total_jod: typeof res.transaction_total_jod === 'number' ? res.transaction_total_jod : undefined,
        amount_usd: typeof res.amount_usd === 'number' ? res.amount_usd : undefined,
        message: typeof res.message === 'string' ? res.message : undefined,
      });
      const g2p = pickGate2PayTxId(res);
      setGate2payTxId(g2p);
      setDepositPhase('submitted');
      setDepositAmount('');
      setAliasInput('');
      setTradingAccountNumber('');
      setSelectedCliqId('');
      if (g2p) {
        setInquiryStatus('pending');
        pollStartedAtRef.current = Date.now();
      } else {
        setInquiryStatus('idle');
        clearDepositIdempotencyScope();
      }
      onSuccess();
    } catch (e: unknown) {
      const msg = apiErr(e);
      const status = (e as { status?: number }).status;
      if (status === 503) {
        setDepositError(t('cliqGate2pay.errors.cliqUnavailable'));
      } else if (status === 500 && /gate2pay|receiver|alias|wallet not found/i.test(msg)) {
        setDepositError(t('cliqGate2pay.errors.aliasVerifyFailed'));
      } else {
        setDepositError(msg);
      }
      clearDepositIdempotencyScope();
    } finally {
      setDepositLoading(false);
    }
  };

  useEffect(() => {
    if (!gate2payTxId || inquiryStatus !== 'pending') {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }
    const poll = async () => {
      const started = pollStartedAtRef.current;
      if (started != null && Date.now() - started >= POLL_MAX_MS) {
        setInquiryStatus('timeout');
        clearDepositIdempotencyScope();
        return;
      }
      try {
        const raw = await api.post<Record<string, unknown>>(endpoints.psp.cliq.depositInquire(), {
          gate2pay_transaction_id: gate2payTxId,
        });
        const res = unwrapApi<Record<string, unknown>>(raw);
        const st = String(res.crm_status ?? '').toLowerCase();
        if (st === 'completed') {
          setInquiryStatus('completed');
          clearDepositIdempotencyScope();
          onSuccess();
          return;
        }
        if (st === 'rejected') {
          setInquiryStatus('rejected');
          clearDepositIdempotencyScope();
          return;
        }
      } catch {
        if (pollStartedAtRef.current != null && Date.now() - pollStartedAtRef.current >= POLL_MAX_MS) {
          setInquiryStatus('timeout');
          clearDepositIdempotencyScope();
        }
      }
    };
    poll();
    const id = setInterval(poll, POLL_INTERVAL_MS);
    pollRef.current = id;
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [gate2payTxId, inquiryStatus, onSuccess, clearDepositIdempotencyScope]);

  const dismissDepositSubmitted = () => {
    clearDepositIdempotencyScope();
    setDepositPhase('enter');
    setDepositResult(null);
    setGate2payTxId(null);
    setInquiryStatus('idle');
    pollStartedAtRef.current = null;
    setDepositError(null);
    onSuccess();
  };

  const handleDirectSubmit = async () => {
    setDirectError(null);
    setDirectDone(false);
    const num = parseFloat(directAmount);
    if (isNaN(num) || num <= 0) {
      setDirectError(t('cliqGate2pay.errors.directValidAmount'));
      return;
    }
    const tid = parseInt(directTxId.trim(), 10);
    if (!Number.isFinite(tid) || tid <= 0) {
      setDirectError(t('cliqGate2pay.errors.directTxRequired'));
      return;
    }
    if (!clientId) {
      setDirectError(t('cliqGate2pay.errors.sessionExpired'));
      return;
    }
    setDirectLoading(true);
    const idemScope = cliqGate2PayDirectDepositIntentScope(clientId, tid, num, directCurrency);
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);
    try {
      const raw = await api.post<Record<string, unknown>>(
        endpoints.psp.cliq.depositDirect(),
        {
          client_id: clientId,
          transaction_id: tid,
          amount: roundMoney(num),
          currency: directCurrency,
        },
        { headers: { [IDEMPOTENCY_HEADER]: idemKey } },
      );
      unwrapApi<Record<string, unknown>>(raw);
      clearPaymentIdempotencyKey(idemScope);
      setDirectDone(true);
      setDirectAmount('');
      setDirectTxId('');
      onSuccess();
    } catch (e: unknown) {
      const msg = apiErr(e);
      const status = (e as { status?: number }).status;
      if (status === 404) {
        setDirectError(msg || t('cliqGate2pay.errors.directNotFound'));
      } else if (status === 503) {
        setDirectError(t('cliqGate2pay.errors.directUnavailable'));
      } else {
        setDirectError(msg);
      }
    } finally {
      setDirectLoading(false);
    }
  };

  const handleWithdrawSubmit = async () => {
    setWithdrawError(null);
    setWithdrawDone(false);
    const num = parseFloat(withdrawAmount);
    if (isNaN(num) || num <= 0) {
      setWithdrawError(t('cliqGate2pay.errors.withdrawValidAmount'));
      return;
    }
    const alias_value = resolveAliasValue();
    if (!alias_value) {
      setWithdrawError(t('cliqGate2pay.errors.withdrawAliasRequired'));
      return;
    }
    if (!clientId) {
      setWithdrawError(t('cliqGate2pay.errors.sessionExpired'));
      return;
    }
    setWithdrawLoading(true);
    const idemScope = cliqGate2PayWithdrawalIntentScope(clientId, alias_value, num, currency);
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);
    try {
      const raw = await api.post<Record<string, unknown>>(
        endpoints.psp.cliq.withdrawal(),
        {
          client_id: clientId,
          amount: roundMoney(num),
          currency,
          alias_value,
        },
        { headers: { [IDEMPOTENCY_HEADER]: idemKey } },
      );
      unwrapApi<Record<string, unknown>>(raw);
      clearPaymentIdempotencyKey(idemScope);
      setWithdrawDone(true);
      setWithdrawAmount('');
      setAliasInput('');
      setSelectedCliqId('');
      onSuccess();
    } catch (e: unknown) {
      const msg = apiErr(e);
      const status = (e as { status?: number }).status;
      if (status === 503) {
        setWithdrawError(t('cliqGate2pay.errors.withdrawUnavailable'));
      } else if (status === 500 && /gate2pay|receiver|alias|wallet not found/i.test(msg)) {
        setWithdrawError(t('cliqGate2pay.errors.withdrawVerifyFailed'));
      } else {
        setWithdrawError(msg);
      }
    } finally {
      setWithdrawLoading(false);
    }
  };

  const currencySelect = (
    id: string,
    value: CliqGate2PayCurrency,
    onChange: (c: CliqGate2PayCurrency) => void,
    disabled?: boolean
  ) => (
    <select
      id={id}
      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as CliqGate2PayCurrency)}
      aria-label={t('cliqGate2pay.currencyAria')}
    >
      <option value="USD">USD</option>
      <option value="JOD">JOD</option>
      <option value="EUR">EUR</option>
      <option value="GBP">GBP</option>
    </select>
  );

  if (mode === 'deposit') {
    if (depositPhase === 'submitted' && depositResult) {
      const polling = inquiryStatus === 'pending' && gate2payTxId;
      return (
        <div className="g2p-cliq-deposit-result mb-4 space-y-3" dir={blockDir}>
          {polling && (
            <div className="flex items-start gap-3 rounded-md border border-sky-200 bg-sky-50 px-4 py-3 text-sky-950">
              <Spinner tone="sky" />
              <div className="min-w-0">
                <p className="mb-1 font-semibold">{t('cliqGate2pay.depositResult.pendingTitle')}</p>
                <p className="mb-0 text-sm text-sky-900/90">{t('cliqGate2pay.depositResult.pendingBody')}</p>
              </div>
            </div>
          )}
          {inquiryStatus === 'completed' && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950">
              <p className="mb-0 text-sm">
                <i className="fas fa-check-circle me-2 text-emerald-600" />
                {t('cliqGate2pay.depositResult.completed')}
              </p>
            </div>
          )}
          {inquiryStatus === 'rejected' && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-950 text-sm">
              {t('cliqGate2pay.depositResult.rejected', { id: depositResult.wallet_transaction_id })}
            </div>
          )}
          {(inquiryStatus === 'timeout' || inquiryStatus === 'idle') && !polling && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950 text-sm">
              {inquiryStatus === 'timeout'
                ? t('cliqGate2pay.depositResult.timeout')
                : t('cliqGate2pay.depositResult.idlePending')}
            </div>
          )}
          <div className="rounded-md border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
            {depositResult.receiver_name && (
              <p className="mb-2">
                <span className="font-semibold text-gray-900">{t('cliqGate2pay.depositResult.recipient')}</span>{' '}
                <span dir="ltr" className="inline-block">
                  {depositResult.receiver_name}
                </span>
              </p>
            )}
            {depositResult.transaction_total_jod != null && (
              <p className="mb-1" dir="ltr">
                {t('cliqGate2pay.depositResult.totalJod')}{' '}
                <strong>{depositResult.transaction_total_jod.toFixed(2)} JOD</strong>
                {depositResult.transaction_fees != null && (
                  <span className="text-gray-600">
                    {' '}
                    {t('cliqGate2pay.depositResult.fee', {
                      amount: depositResult.transaction_fees.toFixed(2),
                    })}
                  </span>
                )}
              </p>
            )}
            {depositResult.amount_usd != null && (
              <p className="mb-1 text-gray-600" dir="ltr">
                {t('cliqGate2pay.depositResult.walletUsd', { amount: depositResult.amount_usd.toFixed(2) })}
              </p>
            )}
            <p className="mb-1 text-gray-600" dir="ltr">
              {t('cliqGate2pay.depositResult.reference', { id: depositResult.wallet_transaction_id })}
            </p>
            {depositResult.message && (
              <p className="mb-0 text-gray-700" dir="auto">
                {depositResult.message}
              </p>
            )}
          </div>
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50"
            onClick={dismissDepositSubmitted}
          >
            {t('cliqGate2pay.depositResult.done')}
          </button>
        </div>
      );
    }

    if (depositPhase === 'confirmIntent') {
      const alias = resolveAliasValue();
      const num = parseFloat(depositAmount);
      return (
        <div className="g2p-cliq-deposit-confirm mb-4 space-y-3" dir={blockDir}>
          <div className="rounded-md border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800">
            <p className="mb-2 font-semibold text-gray-900">{t('cliqGate2pay.confirmDeposit.title')}</p>
            <p className="mb-1" dir="ltr">
              {t('cliqGate2pay.confirmDeposit.amount')}{' '}
              <strong>{Number.isFinite(num) ? num.toFixed(2) : depositAmount}</strong> {currency}
            </p>
            <p className="mb-1" dir="ltr">
              {t('cliqGate2pay.confirmDeposit.alias')}{' '}
              <strong>{alias}</strong>
            </p>
            {tradingAccountNumber.trim() && (
              <p className="mb-1" dir="ltr">
                {t('cliqGate2pay.confirmDeposit.trading')}{' '}
                <strong>{tradingAccountNumber.trim()}</strong>
              </p>
            )}
            <p className="mb-0 text-gray-600">{t('cliqGate2pay.confirmDeposit.note')}</p>
          </div>
          {depositError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{depositError}</div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50"
              onClick={() => {
                setDepositPhase('enter');
                setDepositError(null);
              }}
              disabled={depositLoading}
            >
              {t('cliqGate2pay.confirmDeposit.back')}
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              onClick={submitDeposit}
              disabled={depositLoading}
            >
              {depositLoading ? (
                <>
                  <Spinner tone="onDark" />
                  {t('cliqGate2pay.confirmDeposit.submitting')}
                </>
              ) : (
                t('cliqGate2pay.confirmDeposit.submit')
              )}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="g2p-cliq-deposit mb-4" dir={blockDir}>
        <p className="text-sm text-gray-600 mb-3">{t('cliqGate2pay.depositForm.intro')}</p>
        <div className="max-w-xl">
          {/*
          Disabled: portal-initiated CliQ deposit. Re-enable with the two-column grid below.
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <h6 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                {t('cliqGate2pay.depositForm.sectionTitle')}
              </h6>
              {depositError && (
                <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {depositError}
                </div>
              )}
              {approvedCliqAliases.length === 0 && onAddCliqAlias && (
                <div className="mb-2">
                  <button type="button" className="btn btn-outline-primary btn-sm" onClick={onAddCliqAlias}>
                    <i className="fas fa-bolt me-1" aria-hidden />
                    {t('cliqGate2pay.depositForm.addAlias')}
                  </button>
                </div>
              )}
              <div className="mb-3">
                <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-cliq-saved">
                  {t('cliqGate2pay.depositForm.savedLabel')}
                </label>
                <select
                  id="g2p-cliq-saved"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={selectedCliqId}
                  onChange={(e) => {
                    setSelectedCliqId(e.target.value);
                    if (e.target.value) setAliasInput('');
                  }}
                >
                  <option value="">{t('cliqGate2pay.depositForm.savedManual')}</option>
                  {approvedCliqAliases.map((a) => (
                    <option key={a.id} value={a.id} dir="ltr">
                      {a.aliasType === 'mobile' ? t('cliqList.mobile') : t('cliqList.alias')}: {a.aliasValue}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mb-3">
                <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-cliq-alias">
                  {t('cliqGate2pay.depositForm.aliasLabel')}
                </label>
                <input
                  id="g2p-cliq-alias"
                  type="text"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                  placeholder={t('cliqGate2pay.depositForm.aliasPlaceholder')}
                  value={aliasInput}
                  onChange={(e) => {
                    setAliasInput(e.target.value);
                    if (e.target.value.trim()) setSelectedCliqId('');
                  }}
                  disabled={Boolean(selectedCliqId)}
                  dir="ltr"
                />
              </div>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-dep-amt">
                    {t('cliqGate2pay.depositForm.amount')}
                  </label>
                  <input
                    id="g2p-dep-amt"
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-dep-ccy">
                    {t('cliqGate2pay.depositForm.currency')}
                  </label>
                  {currencySelect('g2p-dep-ccy', currency, setCurrency)}
                </div>
              </div>
              <div className="mb-3">
                <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-dep-ta">
                  {t('cliqGate2pay.depositForm.tradingLabel')}{' '}
                  <span className="font-normal text-gray-500">{t('cliqGate2pay.depositForm.tradingOptional')}</span>
                </label>
                <input
                  id="g2p-dep-ta"
                  type="text"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                  placeholder={t('cliqGate2pay.depositForm.tradingPlaceholder')}
                  value={tradingAccountNumber}
                  onChange={(e) => setTradingAccountNumber(e.target.value)}
                  dir="ltr"
                />
              </div>
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                onClick={goDepositReview}
              >
                {t('cliqGate2pay.depositForm.review')}
              </button>
            </div>
          */}
          <div className="rounded-lg border border-blue-200 bg-white p-4 shadow-sm ring-1 ring-blue-100">
            <h6 className="mb-3 text-xs font-semibold uppercase tracking-wide text-blue-700">
              {t('cliqGate2pay.direct.title')}
            </h6>
            <p className="mb-3 text-sm text-gray-600">
              {t('cliqGate2pay.direct.intro', { alias: 'ALSALAMG2P' })}
            </p>
            {directError && (
              <div className="mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {directError}
              </div>
            )}
            {directDone && (
              <div className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                {t('cliqGate2pay.direct.success')}
              </div>
            )}
            <div className="mb-2">
              <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-direct-tid">
                {t('cliqGate2pay.direct.txLabel')}
              </label>
              <input
                id="g2p-direct-tid"
                type="text"
                inputMode="numeric"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                placeholder={t('cliqGate2pay.direct.txPlaceholder')}
                value={directTxId}
                onChange={(e) => setDirectTxId(e.target.value)}
                dir="ltr"
              />
            </div>
            <div className="mb-2 grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-direct-amt">
                  {t('cliqGate2pay.direct.amount')}
                </label>
                <input
                  id="g2p-direct-amt"
                  type="number"
                  min="0"
                  step="0.01"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                  value={directAmount}
                  onChange={(e) => setDirectAmount(e.target.value)}
                  dir="ltr"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-direct-ccy">
                  {t('cliqGate2pay.direct.currency')}
                </label>
                {currencySelect('g2p-direct-ccy', directCurrency, setDirectCurrency)}
              </div>
            </div>
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              onClick={handleDirectSubmit}
              disabled={directLoading || !directTxId.trim() || !directAmount}
            >
              {directLoading ? (
                <>
                  <Spinner tone="onDark" />
                  {t('cliqGate2pay.direct.verifying')}
                </>
              ) : (
                t('cliqGate2pay.direct.submit')
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="g2p-cliq-withdraw mb-4" dir={blockDir}>
      {withdrawDone ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950">
          <p className="mb-1 font-semibold text-sm">
            <i className="fas fa-check-circle me-2 text-emerald-600" />
            {t('cliqGate2pay.withdraw.doneTitle')}
          </p>
          <p className="mb-0 text-sm text-emerald-900/90">{t('cliqGate2pay.withdraw.doneBody')}</p>
          <button
            type="button"
            className="mt-2 inline-flex rounded-md border border-emerald-600 bg-white px-3 py-1.5 text-sm font-medium text-emerald-800 hover:bg-emerald-50"
            onClick={() => setWithdrawDone(false)}
          >
            {t('cliqGate2pay.withdraw.another')}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            {t('cliqGate2pay.withdraw.financeBanner')}
          </div>
          <p className="text-sm text-gray-600 mb-3">{t('cliqGate2pay.withdraw.intro')}</p>
          {withdrawError && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {withdrawError}
            </div>
          )}
          {approvedCliqAliases.length === 0 && onAddCliqAlias && (
            <div className="mb-2">
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={onAddCliqAlias}>
                <i className="fas fa-bolt me-1" aria-hidden />
                {t('cliqGate2pay.withdraw.addAlias')}
              </button>
            </div>
          )}
          <div className="mb-3">
            <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-wd-saved">
              {t('cliqGate2pay.withdraw.savedLabel')}
            </label>
            <select
              id="g2p-wd-saved"
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
              value={selectedCliqId}
              onChange={(e) => {
                setSelectedCliqId(e.target.value);
                if (e.target.value) setAliasInput('');
              }}
            >
              <option value="">{t('cliqGate2pay.withdraw.savedManual')}</option>
              {approvedCliqAliases.map((a) => (
                <option key={a.id} value={a.id} dir="ltr">
                  {a.aliasType === 'mobile' ? t('cliqList.mobile') : t('cliqList.alias')}: {a.aliasValue}
                </option>
              ))}
            </select>
          </div>
          <div className="mb-3">
            <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-wd-alias">
              {t('cliqGate2pay.withdraw.destLabel')}
            </label>
            <input
              id="g2p-wd-alias"
              type="text"
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              placeholder={t('cliqGate2pay.withdraw.destPlaceholder')}
              value={aliasInput}
              onChange={(e) => {
                setAliasInput(e.target.value);
                if (e.target.value.trim()) setSelectedCliqId('');
              }}
              disabled={Boolean(selectedCliqId)}
              dir="ltr"
            />
          </div>
          <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-wd-amt">
                {t('cliqGate2pay.withdraw.amount')}
              </label>
              <input
                id="g2p-wd-amt"
                type="number"
                min="0"
                step="0.01"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                dir="ltr"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="g2p-wd-ccy">
                {t('cliqGate2pay.withdraw.currency')}
              </label>
              {currencySelect('g2p-wd-ccy', currency, setCurrency)}
            </div>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            onClick={handleWithdrawSubmit}
            disabled={withdrawLoading || !withdrawAmount}
          >
            {withdrawLoading ? (
              <>
                <Spinner tone="onDark" />
                {t('cliqGate2pay.withdraw.submitting')}
              </>
            ) : (
              t('cliqGate2pay.withdraw.submit')
            )}
          </button>
        </>
      )}
    </div>
  );
};

export default Gate2PayCliQ;
