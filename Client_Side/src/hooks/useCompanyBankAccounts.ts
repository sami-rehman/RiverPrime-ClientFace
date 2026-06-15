import { useState, useEffect } from 'react';
import { fetchCompanyBankAccounts } from '../utils/companyBankAccountsApi';

export function useCompanyBankAccounts() {
  const [accounts, setAccounts] = useState<Awaited<ReturnType<typeof fetchCompanyBankAccounts>>>(
    [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchCompanyBankAccounts();
        if (!cancelled) {
          setAccounts(data);
        }
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : 'Failed to load company bank accounts'
          );
          setAccounts([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { accounts, loading, error };
}
