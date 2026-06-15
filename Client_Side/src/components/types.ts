/**
 * Type definitions for the Client Appropriateness Questionnaire
 * Based on BCO-F003-001_APPROPRIATNESS_QUESTIONNAIRE.xlsx
 */

// Question option with label, value, and score
export interface QuestionOption {
    value: string;
    label: string;
    score: number;
  }
  
  // Question types supported by the form
  export type QuestionType = 'text' | 'select' | 'radio' | 'checkbox' | 'multiselect' | 'date';
  
  /** When set, the question is shown only if this evaluates to true against another answer (by questionKey). */
  export type ShowConditionOperator = 'equals' | 'not_equals' | 'in' | 'not_in';

  export interface ShowCondition {
    operator: ShowConditionOperator;
    questionKey: string;
    value: string;
  }

  // Sub-question structure
  export interface SubQuestion {
    id: string;
    text: string;
    description?: string;
    type: QuestionType;
    required: boolean;
    subCategory?: string;
    options?: QuestionOption[];
  }
  
  // Individual question structure
  export interface Question {
    placeholder: string;
    helpText: string;
    id: string;
    questionNumber: number;
    category: string;
    subCategory: string;
    question: string;
    description?: string;
    type: QuestionType;
    options?: QuestionOption[];
    required: boolean;
    subQuestions?: SubQuestion[];
    isActive?: boolean;
    /** Stable key from API; used by showCondition to reference other questions */
    questionKey?: string;
    showCondition?: ShowCondition | null;
    /** When set, this question is shown on the same wizard step as the parent question with this id (if both are visible). */
    parentQuestionId?: string | null;
    /** Template/API row id when different from `id` (form keys); `parentQuestionId` may reference this value. */
    templateId?: string | null;
  }
  
  // Form data structure - maps question IDs to answers
  export interface FormData {
    [key: string]: string | string[];
  }
  
  // Eligibility status types (aligned with API assessment.status)
  export type EligibilityStatus = 'DECLINED' | 'LIMITED' | 'APPROVED' | 'PENDING' | 'COMPLETED';
  
  export interface EligibilityResult {
    totalScore: number;
    status: EligibilityStatus;
    message: string;
    leverage?: string;
    /** When status is 'declined', when client can resubmit (ISO date string) */
    canResubmitAt?: string | null;
    /** When status is 'declined', message e.g. "You can resubmit after 15 days." */
    resubmitMessage?: string;
    /** When status is 'limited', product/position restrictions */
    restrictions?: string[];
    /** When status is 'pending', compliance review message */
    reviewMessage?: string;
    /** Whether assessment is pending compliance review */
    requiresReview?: boolean;
    canAccessPortal?: boolean;
  }
  
  // Score thresholds for eligibility determination
  export interface ScoreThresholds {
    declined: { min: number; max: number };
    limited: { min: number; max: number };
    approved: { min: number; max: number };
  }
  
  // Constants for score ranges
  export const SCORE_THRESHOLDS: ScoreThresholds = {
    declined: { min: 0, max: 25 },
    limited: { min: 26, max: 70 },
    approved: { min: 71, max: 100 }
  };
  
  // Question categories (string allows API-driven categories e.g. "" for KYC)
  export type QuestionCategory = 
    | 'Personal Information'
    | 'Employment Information'
    | 'Financial Information'
    | 'Experience/ Risk Tolerance'
    | 'Knowledge'
    | (string & {});
  
  // Props for the main questionnaire component
  export interface QuestionnaireFormProps {
    onSubmit?: (result: EligibilityResult, formData: FormData) => void;
    onSectionChange?: (section: QuestionCategory) => void;
    initialData?: Partial<FormData>;
    customQuestions?: Question[];
  }
  
  // Props for individual question components
  export interface QuestionComponentProps {
    question: Question;
    value: string | string[];
    onChange: (value: string | string[]) => void;
  }
  
  // API submission payload structure
  export interface QuestionnaireSubmission {
    formData: FormData;
    eligibility: EligibilityResult;
    timestamp: string;
    userAgent?: string;
    ipAddress?: string;
  }
  
  // Response from backend API
  export interface APIResponse {
    success: boolean;
    submissionId?: string;
    message?: string;
    error?: string;
  }
  
  // Configuration options for the questionnaire
  export interface QuestionnaireConfig {
    enableAutoSave?: boolean;
    autoSaveInterval?: number;
    showProgressBar?: boolean;
    allowPartialSubmission?: boolean;
    customThresholds?: Partial<ScoreThresholds>;
    apiEndpoint?: string;
  }
  
  // Validation error structure
  export interface ValidationError {
    questionId: string;
    questionNumber: number;
    message: string;
  }
  
  // Form state for React component
  export interface QuestionnaireState {
    formData: FormData;
    currentSection: QuestionCategory;
    eligibilityResult: EligibilityResult | null;
    riskAcknowledged: boolean;
    showResults: boolean;
    validationErrors: ValidationError[];
    isSubmitting: boolean;
  }
  
  // Analytics event tracking
  export interface AnalyticsEvent {
    event: 'section_change' | 'question_answered' | 'form_submitted' | 'validation_error';
    data: Record<string, any>;
    timestamp: string;
  }
  
  // Export helper type guards
  export const isMultiselectQuestion = (question: Question): boolean => {
    return question.type === 'multiselect' || question.type === 'checkbox';
  };
  
  export const hasOptions = (question: Question): question is Question & { options: QuestionOption[] } => {
    return question.options !== undefined && question.options.length > 0;
  };
  
  // Score calculation utilities types
  export interface ScoreBreakdown {
    education: number;
    profession: number;
    otcKnowledge: number;
    instruments: number;
    tradingType: number;
    experience: number;
    knowledge: number;
    total: number;
  }
  
  // Eligibility messages constants
  export const ELIGIBILITY_MESSAGES = {
    DECLINED: 'Based on the information you have provided to us; we do not consider that trading in Forex and CFDs is appropriate for you. We recommend undergoing some education on leveraged Forex and CFD trading and opening a demo account in order to get a better understanding of our products. You may revisit our onboarding procedure in minimum 15 days.',
    LIMITED: 'Based on the information you have provided to us; we do not consider that trading in Forex and CFDs is appropriate for you. Should you wish to continue to open a trading account your leverage will be limited to 1:10. Upon you acquire experience, you may request upgrade. We recommend undergoing some education on leveraged Forex and CFD trading and opening a demo account in order to get a better understanding of our products.',
    APPROVED: 'You have successfully completed the appropriateness level. A live account is now available for funding. Please note that even knowledgeable and well experienced investors can experience losses as a result of trading in Forex and CFDs being complicated products.'
  } as const;
  
  // Risk warning text
  export const RISK_WARNING = 'CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage. The vast majority of retail investor accounts lose money when trading CFDs. You should consider whether you understand how CFDs work and whether you can afford to take the high risk of losing your money.' as const;