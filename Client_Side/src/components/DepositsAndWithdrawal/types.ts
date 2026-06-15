/** Wallet from clients/.../wallets API */
export interface Wallet {
  id?: number;
  wallet_id?: number;
  client_id?: string;
  balance: number;
  available_balance?: number;
  reserved_balance?: number;
  currency: string;
  can_deposit_external?: boolean;
  can_transfer_internal?: boolean;
  can_withdraw_external?: boolean;
  freeze_type?: string;
  freeze_reason?: string | null;
  frozen_at?: string | null;
  frozen_by_id?: number | null;
  is_external_frozen?: boolean;
  is_frozen?: boolean;
  is_fully_frozen?: boolean;
  is_internal_frozen?: boolean;
  created_at?: string;
  updated_at?: string;
}

export type DepositMethod = 'gate2pay' | 'mastercard' | 'bankwire' | 'cliq' | 'cliq_gate2pay';
export type WithdrawalMethod = 'gate2pay' | 'bank' | 'paycheque' | 'cliq' | 'cliq_gate2pay';
export type CurrencyOption = 'USD' | 'JOD';
