import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api, endpoints } from '../../api';
import {
  getOrCreatePaymentIdempotencyKey,
  IDEMPOTENCY_HEADER,
  uwalletDepositIntentScope,
  uwalletWithdrawalIntentScope,
  clearPaymentIdempotencyKey,
} from '../../utils/paymentIdempotency';
import type { CliqAlias } from '../../utils/cliqAliasService';
import { mapCliqAliasToUwallet } from '../../utils/cliqAliasService';

export type UWalletCliQMode = 'deposit' | 'withdrawal';

export interface UWalletCliQProps {
  mode: UWalletCliQMode;
  clientId: string | null;
  onSuccess: () => void;
  /** Only finance-approved CliQ records may be used for deposit/withdraw requests. */
  approvedCliqAliases: CliqAlias[];
  /** Shown when there are no approved aliases — opens add-alias flow from parent. */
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

/** Backend expects USD amounts; unwraps `{ data }` from ApiResponse when present. */
function unwrapApi<T extends Record<string, unknown>>(res: unknown): T {
  const r = res as { data?: T } & T;
  if (r?.data != null && typeof r.data === 'object') {
    return r.data as T;
  }
  return r as T;
}

function isDuplicateSuccess(raw: unknown): boolean {
  const r = raw as { success?: boolean; duplicate?: boolean; data?: { success?: boolean; duplicate?: boolean } };
  if (r?.success === true && r?.duplicate === true) return true;
  const inner = r?.data;
  if (inner && typeof inner === 'object' && inner.success === true && inner.duplicate === true) return true;
  return false;
}

/** Best-effort message from API JSON (root or wrapped `data`). */
function apiErrorMessage(
  unwrapped: { error?: string; message?: string },
  raw: unknown
): string | undefined {
  const from = (o: { error?: string; message?: string } | null | undefined) => {
    if (!o || typeof o !== 'object') return undefined;
    if (typeof o.error === 'string' && o.error.trim()) return o.error.trim();
    if (typeof o.message === 'string' && o.message.trim()) return o.message.trim();
    return undefined;
  };
  return from(unwrapped) ?? from(raw as { error?: string; message?: string }) ?? from((raw as { data?: { error?: string; message?: string } }).data);
}

async function readFetchJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return {};
  }
}

function amountUsd(num: number): number {
  return parseFloat(num.toFixed(2));
}

type DepositInquiryStatus = 'pending' | 'completed' | 'failed' | 'timeout' | null;

const POLL_INTERVAL_MS = 7500;
const POLL_MAX_MS = 5 * 60 * 1000;

const UWalletCliQ: React.FC<UWalletCliQProps> = ({
  mode,
  clientId,
  onSuccess,
  approvedCliqAliases,
  onAddCliqAlias,
}) => {
  const [selectedCliqId, setSelectedCliqId] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositPspTxId, setDepositPspTxId] = useState<string | null>(null);
  const [depositInquiryStatus, setDepositInquiryStatus] = useState<DepositInquiryStatus>(null);

  const [directRef, setDirectRef] = useState('');
  const [directAmount, setDirectAmount] = useState('');
  const [directLoading, setDirectLoading] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);
  const [directSuccess, setDirectSuccess] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccess, setWithdrawSuccess] = useState(false);

  const pollDepositInquiryRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const depositPollStartedAtRef = useRef<number | null>(null);
  const depositIdemScopeRef = useRef<string | null>(null);

  const clearDepositIdempotencyScope = useCallback(() => {
    if (depositIdemScopeRef.current) {
      clearPaymentIdempotencyKey(depositIdemScopeRef.current);
      depositIdemScopeRef.current = null;
    }
  }, []);

  useEffect(() => {
    setSelectedCliqId('');
  }, [approvedCliqAliases, mode]);

  const handleDepositSubmit = async () => {
    setDepositError(null);
    const num = parseFloat(depositAmount);
    if (isNaN(num) || num <= 0) {
      setDepositError('Enter a valid amount.');
      return;
    }
    if (approvedCliqAliases.length === 0) {
      setDepositError('Add a CliQ alias or number above and wait for finance approval first.');
      return;
    }
    const selected = approvedCliqAliases.find((a) => a.id === selectedCliqId);
    if (!selected) {
      setDepositError('Select an approved CliQ alias or number.');
      return;
    }
    const { alias_type: depositAliasType, alias_value: aliasValue } = mapCliqAliasToUwallet(selected);
    if (depositAliasType === 'MOBL' && !/^962\d{8,9}$/.test(aliasValue)) {
      setDepositError('Invalid mobile on file. Please contact support or edit the pending request.');
      return;
    }
    if (!clientId) {
      setDepositError('Session expired. Please refresh and try again.');
      return;
    }
    setDepositLoading(true);
    setDepositInquiryStatus(null);
    setDepositPspTxId(null);
    depositPollStartedAtRef.current = null;
    const idemScope = uwalletDepositIntentScope(clientId, depositAliasType, aliasValue, num);
    depositIdemScopeRef.current = idemScope;
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);
    try {
      // const raw = await apiClient.get(
      //   endpoints.psp.uwallet.deposit(),
      //   { headers: { [IDEMPOTENCY_HEADER]: idemKey } }
      // );

      const response = await fetch(endpoints.psp.uwallet.deposit(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${localStorage.getItem('client_token')}`,
          [IDEMPOTENCY_HEADER]: idemKey,
        },
        body: JSON.stringify({
          client_id: clientId,
          amount: amountUsd(num),
          alias_type: depositAliasType,
          alias_value: aliasValue,
        }),
      });

      const raw = await readFetchJson(response);
      const res = unwrapApi<{
        success?: boolean;
        duplicate?: boolean;
        status?: string;
        psp_transaction_id?: string;
        wallet_transaction_id?: number;
        message?: string;
        error?: string;
      }>(raw);
      const apiErr = apiErrorMessage(res, raw);

      if (!response.ok) {
        throw new Error(apiErr || `Deposit request failed (${response.status}).`);
      }

      const pspTxId = res.psp_transaction_id ?? (raw as { psp_transaction_id?: string }).psp_transaction_id;
      if (!pspTxId) {
        throw new Error(apiErr || 'No transaction ID returned.');
      }
      depositPollStartedAtRef.current = Date.now();
      setDepositPspTxId(pspTxId);
      setDepositInquiryStatus('pending');
      setDepositAmount('');
    } catch (err) {
      setDepositError(err instanceof Error ? err.message : 'Deposit request failed.');
    } finally {
      setDepositLoading(false);
    }
  };

  const handleDirectDepositSubmit = async () => {
    setDirectError(null);
    setDirectSuccess(false);
    const num = parseFloat(directAmount);
    if (isNaN(num) || num <= 0) {
      setDirectError('Enter a valid amount.');
      return;
    }
    const refTrim = directRef.trim();
    if (!refTrim) {
      setDirectError('Enter the reference number from your banking app receipt.');
      return;
    }
    if (!clientId) {
      setDirectError('Session expired. Please refresh and try again.');
      return;
    }
    setDirectLoading(true);
    try {
      // const raw = await apiClient.post(
      //   '/api/v1/psp/uwallet/deposit/direct',
      //   {
      //     client_id: clientId,
      //     reference_number: refTrim,
      //     amount: amountUsd(num),
      //   }
      // );

      const response = await fetch(endpoints.psp.uwallet.depositDirect(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${localStorage.getItem('client_token')}`,
        },
        body: JSON.stringify({ client_id: clientId, reference_number: refTrim, amount: amountUsd(num) }),
      });

      const raw = await readFetchJson(response);
      const res = unwrapApi<{
        crm_status?: string;
        reference_number?: string;
        amount?: number;
        wallet_transaction_id?: number;
        message?: string;
        error?: string;
      }>(raw);
      const apiErr = apiErrorMessage(res, raw);

      if (!response.ok) {
        setDirectError(apiErr || `Could not confirm your payment (${response.status}).`);
        return;
      }

      const status = (
        res.crm_status
        ?? (raw as { crm_status?: string }).crm_status
        ?? ''
      ).toLowerCase();
      if (status === 'completed') {
        setDirectSuccess(true);
        setDirectAmount('');
        setDirectRef('');
        onSuccess();
        return;
      }
      if (status === 'pending') {
        setDirectError('Payment is still processing on UWallet. Please try again in a few moments.');
        return;
      }
      if (status === 'not_found') {
        setDirectError('Reference number not found. Check the number on your receipt and try again.');
        return;
      }
      if (status === 'failed') {
        setDirectError(
          apiErr || 'Payment could not be verified on Cliq. Please try again or contact support.',
        );
        return;
      }
      setDirectError(apiErr || res.message || 'Could not confirm your payment.');
    } catch (err) {
      setDirectError(err instanceof Error ? err.message : 'Could not confirm your payment.');
    } finally {
      setDirectLoading(false);
    }
  };

  useEffect(() => {
    if (!depositPspTxId || depositInquiryStatus !== 'pending') {
      if (pollDepositInquiryRef.current) {
        clearInterval(pollDepositInquiryRef.current);
        pollDepositInquiryRef.current = null;
      }
      return;
    }
    const poll = async () => {
      const started = depositPollStartedAtRef.current;
      if (started != null && Date.now() - started >= POLL_MAX_MS) {
        setDepositInquiryStatus('timeout');
        clearDepositIdempotencyScope();
        return;
      }
      try {
        // const raw = await apiClient.post(
        //   '/api/v1/psp/uwallet/deposit/inquire',
        //   { msg_trx_id: depositPspTxId }
        // );

        const response = await fetch(endpoints.psp.uwallet.depositInquire(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            authorization: `Bearer ${localStorage.getItem('client_token')}`,
          },
          body: JSON.stringify({ msg_trx_id: depositPspTxId }),
        });

        const raw = await readFetchJson(response);
        const res = unwrapApi<{
          crm_status?: string;
          status_description?: string;
          amount?: number;
          message?: string;
          error?: string;
        }>(raw);
        const apiErr = apiErrorMessage(res, raw);

        if (!response.ok) {
          setDepositError(apiErr || `Status check failed (${response.status}).`);
          setDepositInquiryStatus('failed');
          clearDepositIdempotencyScope();
          return;
        }

        const crmStatus = (res.crm_status ?? '').toLowerCase();
        if (crmStatus === 'completed') {
          setDepositInquiryStatus('completed');
          clearDepositIdempotencyScope();
          onSuccess();
          return;
        }
        if (crmStatus === 'failed' || crmStatus === 'timeout') {
          if (crmStatus === 'failed' && apiErr) {
            setDepositError(apiErr);
          }
          setDepositInquiryStatus(crmStatus === 'timeout' ? 'timeout' : 'failed');
          clearDepositIdempotencyScope();
          return;
        }
      } catch {
        if (depositPollStartedAtRef.current != null && Date.now() - depositPollStartedAtRef.current >= POLL_MAX_MS) {
          setDepositInquiryStatus('timeout');
          clearDepositIdempotencyScope();
        }
      }
    };
    poll();
    const id = setInterval(poll, POLL_INTERVAL_MS);
    pollDepositInquiryRef.current = id;
    return () => {
      if (pollDepositInquiryRef.current) {
        clearInterval(pollDepositInquiryRef.current);
        pollDepositInquiryRef.current = null;
      }
    };
  }, [depositPspTxId, depositInquiryStatus, onSuccess, clearDepositIdempotencyScope]);

  const dismissDepositResult = () => {
    clearDepositIdempotencyScope();
    setDepositPspTxId(null);
    setDepositInquiryStatus(null);
    setDepositError(null);
    depositPollStartedAtRef.current = null;
  };

  const handleWithdrawSubmit = async () => {
    setWithdrawError(null);
    setWithdrawSuccess(false);
    const num = parseFloat(withdrawAmount);
    if (isNaN(num) || num <= 0) {
      setWithdrawError('Enter a valid amount.');
      return;
    }
    if (approvedCliqAliases.length === 0) {
      setWithdrawError('Add a CliQ alias or number above and wait for finance approval first.');
      return;
    }
    const selected = approvedCliqAliases.find((a) => a.id === selectedCliqId);
    if (!selected) {
      setWithdrawError('Select an approved CliQ alias or number.');
      return;
    }
    const { alias_type: withdrawAliasType, alias_value: aliasValue } = mapCliqAliasToUwallet(selected);
    if (withdrawAliasType === 'MOBL' && !/^962\d{8,9}$/.test(aliasValue)) {
      setWithdrawError('Invalid mobile on file. Please contact support.');
      return;
    }
    if (!clientId) {
      setWithdrawError('Session expired. Please refresh and try again.');
      return;
    }
    setWithdrawLoading(true);
    const idemScope = uwalletWithdrawalIntentScope(clientId, withdrawAliasType, aliasValue, num);
    const idemKey = getOrCreatePaymentIdempotencyKey(idemScope);
    try {
      // const raw = await apiClient.post(
      //   '/api/v1/psp/uwallet/withdrawal',
      //   {
      //     client_id: clientId,
      //     amount: amountUsd(num),
      //     alias_type: withdrawAliasType,
      //     alias_value: aliasValue,
      //   },
      //   { headers: { [IDEMPOTENCY_HEADER]: idemKey } }
      // );

      const response = await fetch(endpoints.psp.uwallet.withdrawal(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${localStorage.getItem('client_token')}`,
          [IDEMPOTENCY_HEADER]: idemKey,
        },
        body: JSON.stringify({
          client_id: clientId,
          amount: amountUsd(num),
          alias_type: withdrawAliasType,
          alias_value: aliasValue,
        }),
      });

      const raw = await readFetchJson(response);
      const res = unwrapApi<{
        success?: boolean;
        duplicate?: boolean;
        message?: string;
        error?: string;
      }>(raw);
      const apiErr = apiErrorMessage(res, raw);

      if (!response.ok) {
        throw new Error(apiErr || `Withdrawal request failed (${response.status}).`);
      }

      const ok = res.success === true || isDuplicateSuccess(raw);
      if (!ok) {
        throw new Error(apiErr || 'Withdrawal request failed.');
      }
      clearPaymentIdempotencyKey(idemScope);
      setWithdrawSuccess(true);
      setWithdrawAmount('');
      onSuccess();
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : 'Withdrawal request failed.');
    } finally {
      setWithdrawLoading(false);
    }
  };

  if (mode === 'deposit') {
    const depositWaitingApproval = Boolean(depositPspTxId && depositInquiryStatus === 'pending');

    const flow1Block = depositPspTxId && depositInquiryStatus ? (
      <>
        {depositInquiryStatus === 'pending' && (
          <div className="flex items-start gap-3 rounded-md border border-sky-200 bg-sky-50 px-4 py-3 text-sky-950">
            <Spinner tone="sky" />
            <div className="min-w-0">
              <p className="mb-1 font-semibold">Waiting for approval</p>
              <p className="mb-0 text-sm text-sky-900/90">
                A CliQ payment request was sent to your banking app. Approve or reject it there. This page updates automatically (checking every few seconds). If nothing happens within 5 minutes, we will stop and you can try again.
              </p>
            </div>
          </div>
        )}
        {depositInquiryStatus === 'completed' && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950">
            <p className="mb-2 text-sm">
              <i className="fas fa-check-circle mr-2 text-emerald-600" />
              Payment approved. Your wallet was credited.
            </p>
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-md border border-emerald-600 bg-white px-3 py-1.5 text-sm font-medium text-emerald-700 shadow-sm hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
              onClick={dismissDepositResult}
            >
              Done
            </button>
          </div>
        )}
        {(depositInquiryStatus === 'failed' || depositInquiryStatus === 'timeout') && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-950">
            <p className="mb-2 text-sm">
              {depositInquiryStatus === 'timeout'
                ? 'We stopped waiting after 5 minutes. You can try a new payment request here, or confirm a transfer you already made using Option 2 when it is visible.'
                : depositError || 'Payment was rejected or failed on the banking app.'}
            </p>
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-md border border-red-600 bg-white px-3 py-1.5 text-sm font-medium text-red-700 shadow-sm hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
              onClick={dismissDepositResult}
            >
              Try again
            </button>
          </div>
        )}
      </>
    ) : (
      <>
        <div className="py-2.5 text-sm text-gray-600">
          Send a CliQ payment request to your banking app. Choose one of your finance-approved CliQ aliases or numbers, then enter the amount in USD; your wallet is credited in JOD.
        </div>
        {approvedCliqAliases.length === 0 && onAddCliqAlias && (
          <div className="mb-1">
            <button
              type="button"
              className="btn btn-outline-primary btn-sm"
              onClick={onAddCliqAlias}
            >
              <i className="fas fa-bolt me-1" aria-hidden />
              Add CliQ alias
            </button>
          </div>
        )}
        {depositError && (
          <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{depositError}</div>
        )}
        {approvedCliqAliases.length === 0 ? (
          <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            No approved CliQ aliases yet. Use <strong>Add CliQ alias</strong> above or at the top of the page, wait for finance approval, then select your alias here.
          </div>
        ) : (
          <div className="mb-3">
            <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="uwallet-deposit-cliq-pick">
              CliQ alias or number (approved)
            </label>
            <select
              id="uwallet-deposit-cliq-pick"
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              value={selectedCliqId}
              onChange={(e) => setSelectedCliqId(e.target.value)}
              aria-label="Select approved CliQ alias"
            >
              <option value="">— Select —</option>
              {approvedCliqAliases.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.aliasType === 'mobile' ? 'Mobile' : 'Alias'}: {a.aliasValue}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="mb-3 grid grid-cols-12 gap-3">
          <div className="col-span-12">
            <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="uwallet-deposit-amount">Amount (USD)</label>
            <input
              id="uwallet-deposit-amount"
              type="number"
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
              placeholder="0.00"
              min="0"
              step="0.01"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              disabled={approvedCliqAliases.length === 0}
              aria-label="Amount USD"
            />
          </div>
        </div>
        <button
          type="button"
          className="inline-flex items-center border-0 justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={handleDepositSubmit}
          disabled={
            depositLoading
            || !depositAmount
            || approvedCliqAliases.length === 0
            || !selectedCliqId
          }
        >
          {depositLoading ? (
            <>
              <Spinner tone="onDark" />
              Sending request...
            </>
          ) : (
            'Send payment request'
          )}
        </button>
      </>
    );

    const flow2Block = directSuccess ? (
      <div className="mb-0 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950">
        <p className="mb-1 font-semibold text-sm">
          <i className="fas fa-check-circle mr-2 text-emerald-600" />
          Payment verified
        </p>
        <p className="mb-0 text-sm text-emerald-900/90">Your payment was verified and your wallet was credited.</p>
        <button
          type="button"
          className="mt-2 inline-flex items-center justify-center rounded-md border border-emerald-600 bg-white px-3 py-1.5 text-sm font-medium text-emerald-700 shadow-sm hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          onClick={() => setDirectSuccess(false)}
        >
          Deposit again
        </button>
      </div>
    ) : (
      <>
        <p className="mb-3 text-sm text-gray-600 md:mb-0">
          <span className="font-semibold text-gray-800">I already paid</span>
          {' '}
          — If you sent money from your banking app to our CliQ alias <strong className="font-semibold text-gray-900">ARABTHERAP</strong>, enter the reference number from your receipt and the amount (USD). We verify with UWallet and credit your wallet when confirmed.
        </p>
        {directError && (
          <div className="mb-3 mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{directError}</div>
        )}
        <div className="mb-3 grid grid-cols-1 gap-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="uwallet-direct-ref">Reference number</label>
            <input
              id="uwallet-direct-ref"
              type="text"
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
              placeholder="e.g. MT-XXXXXXX"
              value={directRef}
              onChange={(e) => setDirectRef(e.target.value)}
              aria-label="UWallet reference number"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="uwallet-direct-amount">Amount (USD)</label>
            <input
              id="uwallet-direct-amount"
              type="number"
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
              placeholder="0.00"
              min="0"
              step="0.01"
              value={directAmount}
              onChange={(e) => setDirectAmount(e.target.value)}
              aria-label="Amount USD"
            />
          </div>
        </div>
        <button
          type="button"
          className="inline-flex items-center border-0 justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={handleDirectDepositSubmit}
          disabled={directLoading || !directAmount || !directRef.trim()}
        >
          {directLoading ? (
            <>
              <Spinner tone="onLight" />
              Verifying...
            </>
          ) : (
            'Confirm payment'
          )}
        </button>
      </>
    );

    return (
      <div className="uwallet-deposit-section mb-4">
        <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-4">
          <div className={depositWaitingApproval ? 'min-w-0 lg:col-span-2' : 'min-w-0'}>
            <div className="flex h-full min-h-0 flex-col rounded-lg border border-gray-200 bg-white shadow-sm">
              <div className="flex flex-1 flex-col p-4 sm:p-5">
                <h6 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Option 1 — CliQ payment request
                </h6>
                <div className="min-h-0 flex-1">{flow1Block}</div>
              </div>
            </div>
          </div>
          {!depositWaitingApproval && (
            <div className="min-w-0">
              <div className="flex h-full min-h-0 flex-col rounded-lg border border-blue-200 bg-white shadow-sm ring-1 ring-blue-100">
                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <h6 className="mb-3 text-xs font-semibold uppercase tracking-wide text-blue-700">
                    Option 2 — I already paid (direct)
                  </h6>
                  <div className="min-h-0 flex-1">{flow2Block}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="uwallet-withdraw-section mb-4">
      {withdrawSuccess ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950">
          <p className="mb-1 font-semibold text-sm">
            <i className="fas fa-check-circle mr-2 text-emerald-600" />
            Withdrawal request received
          </p>
          <p className="mb-0 text-sm text-emerald-900/90">
            Your withdrawal request has been received and is pending approval. Funds will be sent to your CliQ account once approved by our finance team. Your available balance has been updated.
          </p>
          <button
            type="button"
            className="mt-2 inline-flex items-center justify-center rounded-md border border-emerald-600 bg-white px-3 py-1.5 text-sm font-medium text-emerald-700 shadow-sm hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
            onClick={() => setWithdrawSuccess(false)}
          >
            Make another withdrawal
          </button>
        </div>
      ) : (
        <>
          <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
            <p className="text-sm text-gray-600 mb-0 min-w-0 flex-1">
              Withdraw to your CliQ. Requests are queued for finance approval, then sent to your CliQ alias or number.
            </p>
            {approvedCliqAliases.length === 0 && onAddCliqAlias && (
              <button
                type="button"
                className="btn btn-outline-primary btn-sm flex-shrink-0"
                onClick={onAddCliqAlias}
              >
                <i className="fas fa-bolt me-1" aria-hidden />
                Add CliQ alias
              </button>
            )}
          </div>
          {withdrawError && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{withdrawError}</div>
          )}
          {approvedCliqAliases.length === 0 ? (
            <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                No approved CliQ aliases yet. Use <strong>Add CliQ alias</strong> above or at the top of the page, wait for finance approval, then select your alias here.
              </div>
          ) : (
            <div className="mb-3">
              <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="uwallet-withdraw-cliq-pick">
                CliQ alias or number (approved)
              </label>
              <select
                id="uwallet-withdraw-cliq-pick"
                className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                value={selectedCliqId}
                onChange={(e) => setSelectedCliqId(e.target.value)}
                aria-label="Select approved CliQ alias"
              >
                <option value="">— Select —</option>
                {approvedCliqAliases.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.aliasType === 'mobile' ? 'Mobile' : 'Alias'}: {a.aliasValue}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-12">
              <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="uwallet-withdraw-amount">Amount (USD)</label>
              <input
                id="uwallet-withdraw-amount"
                type="number"
                className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
                placeholder="0.00"
                min="0"
                step="0.01"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                disabled={approvedCliqAliases.length === 0}
                aria-label="Amount USD"
              />
            </div>
          </div>
          <button
            type="button"
            className="inline-flex items-center border-0 justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={handleWithdrawSubmit}
            disabled={
              withdrawLoading
              || !withdrawAmount
              || approvedCliqAliases.length === 0
              || !selectedCliqId
            }
          >
            {withdrawLoading ? (
              <>
                <Spinner tone="onDark" />
                Submitting...
              </>
            ) : (
              'Submit withdrawal request'
            )}
          </button>
        </>
      )}
    </div>
  );
};

export default UWalletCliQ;
