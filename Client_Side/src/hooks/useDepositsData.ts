import { useState, useEffect, useCallback } from 'react';
import {
  BankAccount,
  CreditCard,
  TransactionHistory,
} from '../utils/bankAccountService';
import type { CliqAlias } from '../utils/cliqAliasService';
import { fetchDepositsPageData } from '../utils/depositsPageDataFetch';

export function useDepositsData() {
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [creditCards, setCreditCards] = useState<CreditCard[]>([]);
  const [cliqAliases, setCliqAliases] = useState<CliqAlias[]>([]);
  const [transactions, setTransactions] = useState<TransactionHistory[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setDataLoading(true);
    setError(null);
    try {
      const { bankAccounts: b, creditCards: c, cliqAliases: q, transactions: t } = await fetchDepositsPageData(true);
      setBankAccounts(b);
      setCreditCards(c);
      setCliqAliases(q);
      setTransactions(t);
    } catch (err) {
      console.error('Error loading data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setDataLoading(true);
      setError(null);
      try {
        const { bankAccounts: b, creditCards: c, cliqAliases: q, transactions: t } = await fetchDepositsPageData(false);
        if (!cancelled) {
          setBankAccounts(b);
          setCreditCards(c);
          setCliqAliases(q);
          setTransactions(t);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Error loading data:', err);
          setError(err instanceof Error ? err.message : 'Failed to load data');
        }
      } finally {
        if (!cancelled) {
          setDataLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const prependTransaction = useCallback((transaction: TransactionHistory) => {
    setTransactions((prev) => [transaction, ...prev]);
  }, []);

  return {
    bankAccounts,
    setBankAccounts,
    creditCards,
    cliqAliases,
    setCliqAliases,
    transactions,
    setTransactions,
    prependTransaction,
    dataLoading,
    error,
    loadData,
  };
}
