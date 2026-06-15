import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Wallet } from '../components/DepositsAndWithdrawal/types';
import { fetchClientWallets } from '../utils/clientWalletsFetch';

function walletKey(w: Wallet): number | undefined {
  return w.wallet_id ?? w.id;
}

function defaultActiveId(walletList: Wallet[]): number | null {
  if (walletList.length === 0) return null;
  return walletKey(walletList[0]) ?? null;
}

export function useWallets(clientId: string) {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [activeWalletId, setActiveWalletId] = useState<number | null>(null);

  const loadWallets = useCallback(
    async (force: boolean, isStale?: () => boolean) => {
      try {
        const walletList = await fetchClientWallets(clientId, force);
        console.log('amiwallets', walletList);
        if (isStale?.()) return;
        setWallets(walletList);
        if (walletList.length > 0) {
          setActiveWalletId((prev) => prev ?? defaultActiveId(walletList));
        }
      } catch (e) {
        if (!isStale?.()) {
          console.error('Failed to fetch wallets', e);
        }
      }
    },
    [clientId]
  );

  useEffect(() => {
    let cancelled = false;
    void loadWallets(false, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadWallets]);

  const fetchWallets = useCallback(() => loadWallets(true), [loadWallets]);

  const selectedWallet = useMemo(
    () => wallets.find((w) => walletKey(w) === activeWalletId) ?? wallets[0],
    [wallets, activeWalletId]
  );

  const formatWalletBalance = useCallback((w: Wallet) => {
    const sym = w.currency === 'JOD' ? 'JOD ' : '$';
    return `${sym}${Number(w.balance).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }, []);

  return {
    wallets,
    setWallets,
    activeWalletId,
    setActiveWalletId,
    fetchWallets,
    selectedWallet,
    formatWalletBalance,
  };
}
