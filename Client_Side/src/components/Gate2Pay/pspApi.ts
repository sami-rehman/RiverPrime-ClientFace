import { api, apiFetch } from '../../api/requestMethods';
import { endpoints } from '../../api/endpoints';

export interface PSPProfileInfo {
  client_id: string;
  has_profile: boolean;
  customer_id: string | null;
  profile_created_at: string | null;
  last_status_check: string | null;
  ready_for_profile_creation: boolean;
  missing_fields: string[];
}

export interface PSPCard {
  id: string;
  cardNumber: string;
}

export interface PSPProfileStatus {
  success: boolean;
  message: string;
  active: boolean;
  errors: Array<{
    code: number;
    description: string;
  }>;
}

export interface PSPDepositRequest {
  client_id: string;
  card_id: string;
  amount: number;
  currency: string;
  card_expiry: string;
  transaction_id?: string;
  otp?: string;
}

export interface PSPWithdrawalRequest {
  client_id: string;
  card_id: string;
  amount: number;
  currency: string;
  card_expiry: string;
}

export interface PSPCreateProfileRequest {
  client_id: string;
  gender: 'M' | 'F';
  birth_date: string;
  national_id_or_passport: string;
  card_type: string;
  nationality: string;
}

export interface PSPTransactionResponse {
  success: boolean;
  duplicate?: boolean;
  otp_required?: boolean;
  status?: string;
  transaction_id?: string;
  message?: string;
  reference_transaction?: string;
  card_last_four?: string;
  wallet_transaction_id?: number;
  new_balance?: number;
  error_code?: string;
  error_message?: string;
  missing_fields?: string[];
  hint?: string;
}

export interface PSPNationality {
  code: string;
  name: string;
}

/** Check if client has all required data to create PSP profile */
export async function checkProfileReadiness(clientId: string): Promise<PSPProfileInfo> {
  return api.get<PSPProfileInfo>(endpoints.psp.gate2pay.clientProfileInfo(clientId));
}

/** Create PSP profile for client */
export async function createPSPProfile(request: PSPCreateProfileRequest): Promise<PSPTransactionResponse> {
  return api.post<PSPTransactionResponse>(endpoints.psp.gate2pay.profileCreate(), request);
}

/* Check PSP profile status (active/inactive) */
export async function checkProfileStatus(clientId: string): Promise<PSPProfileStatus> {
  return api.get<PSPProfileStatus>(endpoints.psp.gate2pay.profileStatus(clientId));
}

/* Get client's registered cards */
export async function getClientCards(
  clientId: string,
): Promise<{ success: boolean; cards: PSPCard[]; error_code?: string; error_message?: string }> {
  return api.get(endpoints.psp.gate2pay.cards(clientId));
}

/* Process deposit (Step 1: optional OTP request, Step 2: submit OTP, or immediate success / duplicate). */
export async function processDeposit(
  request: PSPDepositRequest,
  idempotencyKey: string,
): Promise<PSPTransactionResponse> {
  const response = await apiFetch(endpoints.psp.gate2pay.deposit(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(request),
  });

  const data = (await response.json()) as PSPTransactionResponse;

  if (!response.ok) {
    const errorMessage =
      data.error_message ||
      (data as any).errorMessage ||
      data.message ||
      (data as any).error ||
      `HTTP ${response.status}`;
    const error: any = new Error(errorMessage);
    error.error_code = data.error_code || 'UNKNOWN';
    error.error_message = errorMessage;
    error.response_data = data;
    throw error;
  }

  if (data.success) {
    return data;
  }

  if (data.otp_required && data.transaction_id) {
    return data;
  }

  const errorMessage =
    (data as any).errorMessage ||
    data.error_message ||
    data.message ||
    (data as any).error ||
    'Deposit request failed';
  const error: any = new Error(errorMessage);
  error.error_code = data.error_code || 'UNKNOWN';
  error.error_message = errorMessage;
  error.response_data = data;
  throw error;
}

/* Process withdrawal */
export async function processWithdrawal(
  request: PSPWithdrawalRequest,
  idempotencyKey: string,
): Promise<PSPTransactionResponse> {
  const response = await apiFetch(endpoints.psp.gate2pay.withdrawal(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(request),
  });

  const data = (await response.json()) as PSPTransactionResponse;

  if (!response.ok || !data.success) {
    const errorMessage = data.error_message || data.message || (data as any).error || 'Withdrawal request failed';
    const errorCode = data.error_code || 'UNKNOWN';

    const error: any = new Error(errorMessage);
    error.error_code = errorCode;
    error.error_message = errorMessage;
    error.response_data = data;
    throw error;
  }

  return data;
}

/* Get list of nationalities for profile creation */
export async function getNationalities(): Promise<PSPNationality[]> {
  const data = await api.get<{ nationalities?: PSPNationality[] }>(endpoints.psp.gate2pay.nationalities());
  return data.nationalities || [];
}
