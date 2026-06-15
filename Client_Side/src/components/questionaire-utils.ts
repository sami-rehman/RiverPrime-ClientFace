import type {
  BackendQuestion,
  AssessmentTemplateQuestion,
} from './appropriateness-api';
import type { Question, ShowCondition } from './types';

const SHOW_CONDITION_OPERATORS: ShowCondition['operator'][] = [
  'equals',
  'not_equals',
  'in',
  'not_in',
];

export function normalizeShowCondition(raw: unknown): ShowCondition | undefined {
  if (raw == null || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const operator = o.operator;
  const questionKey = o.questionKey;
  if (typeof operator !== 'string' || typeof questionKey !== 'string') return undefined;
  if (!SHOW_CONDITION_OPERATORS.includes(operator as ShowCondition['operator'])) return undefined;
  const value = o.value;
  const valueStr =
    value === null || value === undefined ? '' : String(value);
  return {
    operator: operator as ShowCondition['operator'],
    questionKey,
    value: valueStr,
  };
}

function isApiQuestion(
  q: BackendQuestion | AssessmentTemplateQuestion
): q is AssessmentTemplateQuestion {
  return 'questionKey' in q && 'order' in q;
}

export const convertBackendQuestions = (
  backendQuestions: (BackendQuestion | AssessmentTemplateQuestion)[]
): Question[] => {
  return backendQuestions.map((bq) => {
    if (isApiQuestion(bq)) {
      const options = bq.options
        ?.filter((opt) => opt.value !== '' || opt.label !== '')
        ?.map((opt) => ({
          value: opt.value,
          label: opt.label,
          score: opt.score ?? 0,
        }));
      const rawParent =
        bq.parentQuestionId ??
        (bq as { parent_question_id?: string | number | null }).parent_question_id;
      const parentQuestionId =
        rawParent === null || rawParent === undefined || rawParent === ''
          ? undefined
          : String(rawParent).trim() || undefined;

      const templateIdRaw = bq.id;
      const templateId =
        templateIdRaw != null && String(templateIdRaw).trim() !== ''
          ? String(templateIdRaw).trim()
          : undefined;

      return {
        id: bq.questionKey,
        questionNumber: bq.order,
        category: bq.category ?? '',
        subCategory: bq.category ?? '',
        question: bq.question,
        description: bq.helpText ?? undefined,
        type: bq.type as Question['type'],
        required: bq.required,
        options: options?.length ? options : undefined,
        placeholder: '',
        helpText: bq.helpText ?? '',
        questionKey: bq.questionKey,
        isActive: bq.isActive,
        showCondition: normalizeShowCondition(bq.showCondition),
        parentQuestionId,
        templateId,
      };
    }
    const legacyRawParent = (bq as { parent_question_id?: string | number | null; parentQuestionId?: string | number | null })
      .parent_question_id ?? (bq as { parentQuestionId?: string | number | null }).parentQuestionId;
    const legacyParentQuestionId =
      legacyRawParent === null || legacyRawParent === undefined || legacyRawParent === ''
        ? undefined
        : String(legacyRawParent).trim() || undefined;

    return {
      id: bq.key,
      questionNumber: bq.number,
      category: bq.category,
      subCategory: bq.sub_category || bq.text.split(' ').slice(0, 3).join(' '),
      question: bq.text,
      description: bq.description,
      type: bq.type as Question['type'],
      required: bq.required,
      options: bq.options?.map((opt) => ({
        value: opt.value,
        label: opt.label,
        score: opt.score ?? 0,
      })),
      placeholder: '',
      helpText: bq.description ?? '',
      parentQuestionId: legacyParentQuestionId,
      templateId: bq.key,
      subQuestions: bq.sub_questions?.map((sq) => ({
        id: sq.key,
        text: sq.text,
        description: sq.description,
        type: sq.type,
        required: sq.required,
        subCategory: sq.sub_category,
        options: sq.options?.map((opt) => ({
          value: opt.value,
          label: opt.label,
          score: opt.score ?? 0,
        })),
      })),
    };
  });
};
