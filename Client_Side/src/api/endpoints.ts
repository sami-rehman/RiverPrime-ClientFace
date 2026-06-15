import { API_PREFIX, getReactAppEnv } from './config';

function p(segments: string): string {
  const s = segments.startsWith('/') ? segments : `/${segments}`;
  return `${API_PREFIX}${s}`;
}

export const endpoints = {
  health: () => p('/health'),

  settings: {
    public: () => p('/settings/public'),
    authenticated: () => p('/settings'),
    companyBanks: (activeOnly: boolean = true) =>
      p(`/settings/company-banks?active_only=${activeOnly ? 'true' : 'false'}`),
  },

  register: {
    individual: () => p('/register'),
    corporate: () => p('/register-corporate'),
  },

  verification: {
    sendEmailOtp: () => p('/verification/send-email-otp'),
    verifyEmailOtp: () => p('/verification/verify-email-otp'),
    sendPhoneOtp: () => p('/verification/send-phone-otp'),
    verifyPhoneOtp: () => p('/verification/verify-phone-otp'),
    sendActionOtp: () => p('/verification/send-action-otp'),
    verifyActionOtp: () => p('/verification/verify-action-otp'),
  },

  kycAgreements: {
    public: (clientType: string, locale: 'en' | 'ar') =>
      p(`/kyc-agreements/${encodeURIComponent(clientType)}/${locale}/public`),
  },

  clients: {
    byId: {
      kycDocuments: (clientId: string) => p(`/clients/${encodeURIComponent(clientId)}/kyc/documents`),
      wallets: (clientId: string) => p(`/clients/${encodeURIComponent(clientId)}/wallets`),
      walletDeposit: (clientId: string) => p(`/clients/${encodeURIComponent(clientId)}/wallet/deposit`),
      walletWithdraw: (clientId: string) => p(`/clients/${encodeURIComponent(clientId)}/wallet/withdraw`),
      assessments: (clientId: string) => p(`/clients/${encodeURIComponent(clientId)}/assessments`),
    },
  },

  mt5: {
    changePassword: (accountId: string) => p(`/mt5/clients/${encodeURIComponent(accountId)}/change-password`),
    resetPassword: (accountId: string) => p(`/mt5/clients/${encodeURIComponent(accountId)}/reset-password`),
  },

  psp: {
    paytabsDeposit: () => p('/psp/paytabs/deposit'),
    hyperpayDeposit: () => p('/psp/hyperpay/deposit'),
    uwallet: {
      deposit: () => p('/psp/uwallet/deposit'),
      depositDirect: () => p('/psp/uwallet/deposit/direct'),
      depositInquire: () => p('/psp/uwallet/deposit/inquire'),
      withdrawal: () => p('/psp/uwallet/withdrawal'),
    },
    gate2pay: {
      clientProfileInfo: (clientId: string) =>
        p(`/psp/gate2pay/client/${encodeURIComponent(clientId)}/profile-info`),
      profileCreate: () => p('/psp/gate2pay/profile/create'),
      profileStatus: (clientId: string) =>
        p(`/psp/gate2pay/profile/status?client_id=${clientId}`),
      cards: (clientId: string) => p(`/psp/gate2pay/cards/${encodeURIComponent(clientId)}`),
      deposit: () => p('/psp/gate2pay/deposit'),
      withdrawal: () => p('/psp/gate2pay/withdrawal'),
      nationalities: () => p('/psp/gate2pay/nationalities'),
    },
    /** CliQ payment method (client-facing: CliQ only). */
    cliq: {
      deposit: () => p('/psp/cliq/deposit'),
      withdrawal: () => p('/psp/cliq/withdrawal'),
      depositInquire: () => p('/psp/cliq/deposit/inquire'),
      depositDirect: () => p('/psp/cliq/deposit/direct'),
    },
  },

  /** Authenticated client portal namespace */
  portal: {
    status: () => p('/clients/portal/status'),
    notifications: {
      list: () => p('/clients/portal/notifications'),
      acknowledge: (recipientId: string) =>
        p(`/clients/portal/notifications/${encodeURIComponent(recipientId)}/acknowledge`),
    },
    accounts: {
      create: () => p('/clients/portal/accounts/create'),
    },
    offers: {
      list: () => p('/clients/portal/offers'),
      acceptLeverage: (offerId: number) =>
        p(`/clients/portal/auth/offers/${encodeURIComponent(String(offerId))}/accept-leverage`),
    },
    profile: () => p('/clients/portal/profile'),
    /** GET/POST — client token; POST body: multipart field `photo` */
    profilePhoto: () => p('/clients/portal/profile/photo'),
    creditCards: {
      collection: () => p('/clients/portal/credit-cards'),
      byId: (id: string) => p(`/clients/portal/credit-cards/${encodeURIComponent(id)}`),
    },
    bankAccounts: {
      collection: () => p('/clients/portal/bank-accounts'),
      byId: (id: string) => p(`/clients/portal/bank-accounts/${encodeURIComponent(id)}`),
      uploadDocument: () => p('/clients/portal/bank-accounts/upload-document'),
    },
    depositsWithdrawals: {
      collection: () => p('/clients/portal/deposits-withdrawals'),
      wireTransfer: () => p('/clients/portal/deposits-withdrawals/wire-transfer'),
      history: (page: number, limit: number) =>
        p(`/clients/portal/deposits-withdrawals/history?page=${page}&limit=${limit}`),
      cancel: (transactionId: string) =>
        p(`/clients/portal/deposits-withdrawals/${encodeURIComponent(transactionId)}/cancel`),
    },
    cliqAliases: {
      collection: () => p('/clients/portal/cliq-aliases'),
      byId: (id: string) => p(`/clients/portal/cliq-aliases/${encodeURIComponent(id)}`),
    },
    wallet: () => p('/clients/portal/wallet'),
    dashboard: () => p('/clients/portal/dashboard'),
    wallets: () => p('/clients/portal/wallets'),

    auth: {
      login: () => p('/clients/portal/auth/login'),
      forgotPassword: () => p('/clients/portal/auth/forgot-password'),
      changePassword: () => p('/clients/portal/auth/change-password'),
      resetPassword: () => p('/clients/portal/auth/reset-password'),
      refresh: () => p('/clients/portal/auth/refresh'),
      profile: () => p('/clients/portal/auth/profile'),
      tradingAccounts: () => p('/clients/portal/auth/trading-accounts'),
      tradingAccountTrades: (accountId: string) =>
        p(`/clients/portal/auth/trading-accounts/${encodeURIComponent(accountId)}/trades`),
      documents: {
        list: () => p('/clients/portal/auth/documents'),
        upload: () => p('/clients/portal/auth/documents/upload'),
      },
      internalTransfers: {
        accounts: () => p('/clients/portal/auth/internal-transfers/accounts'),
        limits: () => p('/clients/portal/auth/internal-transfers/limits'),
        validate: () => p('/clients/portal/auth/internal-transfers/validate'),
        execute: () => p('/clients/portal/auth/internal-transfers/execute'),
        history: (currentPage: number, transfersPerPage: number) =>
          p(
            `/clients/portal/auth/internal-transfers/history?page=${currentPage}&per_page=${transfersPerPage}`
          ),
        byReference: (reference: string) =>
          p(`/clients/portal/auth/internal-transfers/${encodeURIComponent(reference)}`),
      },
      walletToAccountTransfer: () => p('/clients/portal/auth/walletToAccount/transfer'),
      accountToWalletTransfer: () => p('/clients/portal/auth/AccountToWallet/transfer'),
      assessments: () => p('/clients/portal/auth/assessments'),
      assessment: {
        check: () => p('/clients/portal/auth/assessment/check'),
        start: () => p('/clients/portal/auth/assessment/start'),
        submit: (assessmentId: string) =>
          p(`/clients/portal/auth/assessment/${encodeURIComponent(assessmentId)}/submit`),
      },
      legalAgreementsAccept: () => p('/clients/portal/auth/legal-agreements/accept'),
      questionnaireSubmit: (questionnaireId: string | number) =>
        p(
          `/clients/portal/auth/questionnaire/${encodeURIComponent(String(questionnaireId))}/submit`
        ),
    },
    support: {
      tickets: (queryString: string) => p(`/clients/portal/support/tickets?${queryString}`),
      ticketsRoot: () => p('/clients/portal/support/tickets'),
      ticketById: (ticketId: string | number) =>
        p(`/clients/portal/support/tickets/${encodeURIComponent(String(ticketId))}`),
      categories: () => p('/clients/portal/support/categories'),
      ticketNotes: (ticketId: string | number) =>
        p(`/clients/portal/support/tickets/${encodeURIComponent(String(ticketId))}/notes`),
      attachment: (ticketId: string | number, attachmentId: string | number) =>
        p(
          `/clients/portal/support/tickets/${encodeURIComponent(String(ticketId))}/attachments/${encodeURIComponent(String(attachmentId))}`
        ),
      attachmentDownload: (ticketId: string | number, attachmentId: string | number) =>
        p(
          `/clients/portal/support/tickets/${encodeURIComponent(String(ticketId))}/attachments/${encodeURIComponent(String(attachmentId))}/download`
        ),
    },
  },

  /** Shufti Pro endpoints */
   shuftiPro:  {
    clientId: getReactAppEnv('REACT_APP_SHUFTIPRO_CLIENT_ID'),
    secretKey: getReactAppEnv('REACT_APP_SHUFTIPRO_SECRET_KEY'),
    baseUrlShuftiPro: getReactAppEnv('REACT_APP_SHUFTIPRO_BASE_URL'),
    callbackUrl: getReactAppEnv('REACT_APP_SHUFTIPRO_CALLBACK_URL'),
  },
} as const;

export const ENDPOINTS = endpoints;
export const ep = endpoints;
export type Endpoints = typeof endpoints;
