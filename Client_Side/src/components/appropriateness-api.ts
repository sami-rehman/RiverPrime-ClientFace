import { api, endpoints } from '../api/index';
import { getFullUrl } from '../api/config';
import type { FormData, Question, ShowCondition } from './types';
import { getClientId } from '../hooks/useClientId';

// Option shape used in API questions
export interface AssessmentQuestionOption {
  value: string;
  label: string;
  score?: number;
}

// Question shape from GET .../assessment/check (aligned with API response)
export interface AssessmentTemplateQuestion {
  id: string;
  type: string;
  question: string;
  questionKey: string;
  placeholder?: string | null;
  helpText?: string | null;
  required: boolean;
  order: number;
  category: string;
  options?: AssessmentQuestionOption[] | null;
  showCondition?: ShowCondition | null;
  isActive?: boolean;
  templateId?: string;
  complianceTrigger?: unknown;
  maxLength?: number | null;
  minLength?: number | null;
  validationMessage?: string | null;
  validationRegex?: string | null;
  /** Same wizard step as parent question with this id (when showCondition allows this question to show). */
  parentQuestionId?: string | null;
}

export interface AssessmentTemplate {
  id: number;
  name: string;
  description?: string;
  header?: string;
  footer?: string;
  scoringEnabled: boolean;
  complianceEnabled: boolean;
  declinedThreshold?: number;
  limitedThreshold?: number;
  questions: AssessmentTemplateQuestion[];
}

// Legacy backend question shape (snake_case) for backward compatibility in converter
export interface BackendSubQuestion {
  key: string;
  text: string;
  description?: string;
  type: 'text' | 'date' | 'select' | 'radio' | 'multiselect';
  required: boolean;
  scoring: boolean;
  sub_category?: string;
  options?: AssessmentQuestionOption[];
}

export interface BackendQuestion {
  number: number;
  key: string;
  category: string;
  sub_category?: string;
  text: string;
  description?: string;
  type: 'text' | 'date' | 'select' | 'radio' | 'multiselect';
  required: boolean;
  scoring: boolean;
  max_score?: number;
  options?: AssessmentQuestionOption[];
  sub_questions?: BackendSubQuestion[];
}

/** One returned question from compliance (matches template questionKey) */
export interface ReturnedQuestionItem {
  returned_question_key: string;
  return_reason: string;
}

/** Answer row from GET .../assessments (aligned with API) */
export interface AssessmentAnswerRow {
  question_key: string;
  answer_value?: string | string[];
  answer_text?: string;
  answer_label?: string;
  question_type?: string;
}

/** Assessment payload from GET clients/{id}/assessments */
export interface AssessmentWithAnswers {
  assessment_id: number;
  template_id: number;
  template_name?: string;
  status?: string;
  submission_number?: number;
  answers: AssessmentAnswerRow[];
}

export interface ClientAssessmentsResponse {
  success?: boolean;
  client_id?: string;
  /** Single assessment (common shape) */
  assessment?: AssessmentWithAnswers;
  /** If API returns a list instead */
  assessments?: AssessmentWithAnswers[];
}

// GET /api/v1/clients/portal/auth/assessment/check response (aligned with API)
export interface CheckStatusResponse {
  /** e.g. "Assessment required to activate your account" */
  message?: string;
  required: boolean;
  /** Present when assessment already completed */
  completed?: boolean;
  status?: 'approved' | 'limited' | 'declined' | 'pending' | 'completed' | 'returned' | 'waived';
  completedAt?: string;
  score?: number;
  scorePercentage?: number;
  /** When declined and not yet allowed to resubmit */
  canResubmit?: boolean;
  resubmitDate?: string;
  daysRemaining?: number;
  /** Template when required === true */
  template?: AssessmentTemplate;
  /** When status is returned: copy answers from this prior submission except returned keys */
  previous_assessment_id?: number;
  /** When status is returned: highlight these questionKeys and show reasons */
  returned_questions?: ReturnedQuestionItem[];
}

/**
 * Prefill formData (question id → value) from prior assessment answers.
 * Skips question_keys in excludeQuestionKeys (returned questions — user must re-answer).
 */
export function buildPrefillFromAssessmentAnswers(
  questions: Question[],
  answers: AssessmentAnswerRow[] | undefined,
  excludeQuestionKeys: Set<string>
): FormData {
  const out: FormData = {};
  if (!answers?.length) return out;
  const byKey = new Map<string, Question>();
  for (const q of questions) {
    if (q.questionKey) byKey.set(q.questionKey, q);
  }
  for (const a of answers) {
    const key = a.question_key;
    if (!key || excludeQuestionKeys.has(key)) continue;
    const q = byKey.get(key);
    if (!q) continue;
    const raw = a.answer_value ?? a.answer_text ?? a.answer_label ?? '';
    if (
      q.type === 'multiselect' ||
      (q.type === 'checkbox' && (q.options?.length ?? 0) > 0)
    ) {
      if (Array.isArray(raw)) {
        out[q.id] = raw.map(String);
      } else if (typeof raw === 'string') {
        const s = raw.trim();
        if (s.startsWith('[')) {
          try {
            const parsed = JSON.parse(s) as unknown;
            out[q.id] = Array.isArray(parsed) ? parsed.map(String) : s.split(',').map((x) => x.trim()).filter(Boolean);
          } catch {
            out[q.id] = s.split(',').map((x) => x.trim()).filter(Boolean);
          }
        } else {
          out[q.id] = s.split(',').map((x) => x.trim()).filter(Boolean);
        }
      } else {
        out[q.id] = [];
      }
    } else {
      out[q.id] = typeof raw === 'string' ? raw : String(raw);
    }
  }
  return out;
}

/** Pick the assessment row matching previous submission and template */
export function selectAssessmentForPrefill(
  res: ClientAssessmentsResponse | null,
  previousAssessmentId: number | undefined,
  templateId: number | undefined
): AssessmentWithAnswers | null {
  if (previousAssessmentId == null || templateId == null) return null;
  const candidates: AssessmentWithAnswers[] = [];
  if (res?.assessment) candidates.push(res.assessment);
  if (res?.assessments?.length) candidates.push(...res.assessments);
  return (
    candidates.find(
      (a) => a.assessment_id === previousAssessmentId && a.template_id === templateId
    ) ?? null
  );
}

/**
 * GET prior assessment answers for prefill (e.g. after questionnaire returned).
 * Tries /api/v1/clients/{clientId}/assessments then /api/v1/clients/portal/auth/assessments
 */
export async function fetchClientAssessments(): Promise<ClientAssessmentsResponse | null> {
  const token = localStorage.getItem('client_token');
  if (!token) {
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }
  const clientId = getClientId();
  const paths = clientId ? [endpoints.clients.byId.assessments(clientId)] : [];
  paths.push(endpoints.portal.auth.assessments());

  let lastErr: Error | null = null;
  for (const path of paths) {
    try {
      const response = await api.get(path);
      if (!response.success) {
        lastErr = new Error(`Failed to fetch assessments: ${response.error}`);
        continue;
      }
      return response.data as Promise<ClientAssessmentsResponse>;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  if (lastErr) console.error(lastErr.message);
  return null;
}

// POST .../assessment/start response
export interface StartAssessmentResponse {
  success: boolean;
  assessmentId: number;
  message: string;
  submissionNumber: number;
  existingAnswers?: Record<string, string>;
}

export interface SubmitAssessmentResponse {
  success: boolean;
  message: string;
  assessment: {
    id: number;
    status: 'approved' | 'limited' | 'declined' | 'pending' | 'completed';
    totalScore: number;
    maxPossibleScore: number;
    scorePercentage: number;
    requiresReview: boolean;
    canAccessPortal: boolean;
    canResubmitAt: string | null;
    resubmitMessage?: string;
    restrictions?: string[];
    reviewMessage?: string;
    complianceFlags?: Array<{ flag: string; severity: string; message: string }>;
  };
}

export const checkAssessmentStatus = async (): Promise<CheckStatusResponse> => {
  const token = localStorage.getItem('client_token');
  
  if (!token) {
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  return api.get<CheckStatusResponse>(endpoints.portal.auth.assessment.check());
};

export const startAssessment = async (): Promise<StartAssessmentResponse> => {
  const token = localStorage.getItem('client_token');
  
  if (!token) {
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  return api.post<StartAssessmentResponse>(endpoints.portal.auth.assessment.start(), {});
};

export const submitAssessment = async (
  assessmentId: number,
  answers: Record<string, string | string[]>
): Promise<SubmitAssessmentResponse> => {
  const token = localStorage.getItem('client_token');
  
  if (!token) {
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  return api.post<SubmitAssessmentResponse>(
    endpoints.portal.auth.assessment.submit(String(assessmentId)),
    { answers }
  );
};

/** Accept legal agreements (e.g. risk disclaimer) after assessment submission */
export const acceptLegalAgreements = async (): Promise<{ success: boolean; message?: string }> => {
  const token = localStorage.getItem('client_token');

  if (!token) {
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  return api.post<{ success: boolean; message?: string }>(
    endpoints.portal.auth.legalAgreementsAccept(),
    { acceptLegalAgreements: true }
  );
};

/** Portal trading offer (GET /clients/portal/offers) */
export interface PortalOffer {
  offer_id: number;
  title: string;
  description: string;
  file_name: string;
  file_path: string;
  has_leverage_document: boolean;
  leverage_file_name?: string | null;
  leverage_file_url?: string | null;
  min_first_deposit: number | null;
  groups?: string[];
  is_selected: boolean;
  is_accepted: boolean;
}

export const fetchPortalOffers = async (): Promise<PortalOffer[]> => {
  const token = localStorage.getItem('client_token');
  if (!token) {
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }
  const data = await api.get<{
    success?: boolean;
    offers?: PortalOffer[];
    message?: string;
    error?: string;
  }>(endpoints.portal.offers.list());
  if (!data.success || !Array.isArray(data.offers)) {
    throw new Error(data.message || data.error || 'Invalid offers response');
  }
  return data.offers;
};

/**
 * Rich `offer` object returned on portal status (may live on `status.offer` or top-level `offer`).
 */
export interface PortalStatusOfferDetail {
  offer_id?: number;
  title?: string;
  description?: string;
  accepted?: boolean;
  accepted_at?: string | null;
  is_pending_selection?: boolean;
  min_first_deposit?: number | null;
  first_deposit_met?: boolean;
  first_deposit_required?: boolean;
  file_name?: string;
  file_path?: string;
  has_leverage_document?: boolean;
  leverage_file_name?: string | null;
  leverage_file_url?: string | null;
}

/**
 * Same rules as Layout’s “Create MT5 trading account” bar: non-null offer,
 * `is_pending_selection === true`, leverage accepted or no leverage doc, and
 * first-deposit satisfied when required.
 */
/** Offer chosen, pending selection flag set, and offer/leverage terms satisfied (ignores first deposit). */
export function portalOfferLeverageSelectionSatisfied(
  offer: PortalStatusOfferDetail | null | undefined
): boolean {
  if (offer == null) return false;
  if (offer.is_pending_selection !== true) return false;
  return offer.accepted === true || offer.has_leverage_document !== true;
}

export function portalOfferAllowsCreateTradingAccount(
  offer: PortalStatusOfferDetail | null | undefined
): boolean {
  if (!portalOfferLeverageSelectionSatisfied(offer)) return false;
  const o = offer!;
  const depositOk =
    o.first_deposit_required !== true || o.first_deposit_met === true;
  return depositOk;
}

/** Snapshot from GET /api/v1/clients/portal/status (MT5 creation gates + offer detail). */
export interface PortalClientStatusSnapshot {
  accept_legal_agreements?: boolean;
  /** When `null`, the client must select and accept an offer (see OfferSelectionPopup). */
  offer?: PortalStatusOfferDetail | null;
  offer_accepted?: boolean;
  leverage_accepted?: boolean;
  first_deposit_met?: boolean;
  min_first_deposit?: number;
}

/** Build absolute URL for offer/leverage files stored under `/uploads/...` (same as OfferSelectionPopup). */
export function portalStorageDocumentUrl(baseUrl: string, filePath: string): string {
  return getFullUrl(filePath, baseUrl);
}

export function portalStatusOfferDocumentUrl(
  baseUrl: string,
  offer: PortalStatusOfferDetail
): string | null {
  const p = offer.file_path?.trim();
  if (!p) return null;
  return portalStorageDocumentUrl(baseUrl, p);
}

export function portalStatusLeverageDocumentUrl(
  baseUrl: string,
  offer: PortalStatusOfferDetail
): string | null {
  if (!offer.has_leverage_document) return null;
  const u = offer.leverage_file_url?.trim();
  if (!u) return null;
  if (/^https?:\/\//i.test(u)) return u;
  return portalStorageDocumentUrl(baseUrl, u);
}

export async function fetchPortalClientStatus(): Promise<PortalClientStatusSnapshot | null> {
  const token = localStorage.getItem('client_token');
  if (!token) {
    window.location.href = '/login';
    return null;
  }
  const response = await api.get<{
    success?: boolean;
    status?: PortalClientStatusSnapshot | null;
    offer?: PortalStatusOfferDetail | null;
  }>(endpoints.portal.status());
  if (!response.success || !response.status) {
    return null;
  }
  const st: PortalClientStatusSnapshot = { ...response.status };
  if (response.offer != null && st.offer == null) {
    st.offer = response.offer;
  }
  return st;
}

export type CreatePortalTradingAccountSuccess = {
  success: true;
  message?: string;
  login?: number;
  group?: string;
  offer_title?: string;
};

export type CreatePortalTradingAccountFailure = {
  success: false;
  error: string;
  min_first_deposit?: number;
  first_deposit_met?: boolean;
};

export type CreatePortalTradingAccountResult =
  | CreatePortalTradingAccountSuccess
  | CreatePortalTradingAccountFailure;

/** POST /api/v1/clients/portal/accounts/create — no body; server uses accepted offer and leverage. */
export async function createPortalTradingAccount(): Promise<CreatePortalTradingAccountResult> {
  const token = localStorage.getItem('client_token');
  if (!token) {
    window.location.href = '/login';
    return { success: false, error: 'Unauthorized' };
  }
  const response = await api.post(endpoints.portal.accounts.create(), {});
  if (response.success) {
    const out: CreatePortalTradingAccountSuccess = {
      success: true,
      message: response.message,
      login: response.login,
      group: response.group,
      offer_title: response.offer_title,
    };
    return out;
  }
  const fail: CreatePortalTradingAccountFailure = {
    success: false,
    error: response.error || response.message || `Request failed (${response.status})`,
    min_first_deposit: response.min_first_deposit,
    first_deposit_met: response.first_deposit_met,
  };
  return fail;
}

export const acceptPortalOfferLeverage = async (
  offerId: number
): Promise<{ success: boolean; message?: string; acceptedAt?: string }> => {
  const token = localStorage.getItem('client_token');
  if (!token) {
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }
  return api.post<{ success: boolean; message?: string; acceptedAt?: string }>(
    endpoints.portal.offers.acceptLeverage(offerId),
    {}
  );
};