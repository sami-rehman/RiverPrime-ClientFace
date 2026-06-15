import React, { useState, useEffect, useRef, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type {
  Question,
  SubQuestion,
  FormData,
  ShowCondition,
} from "./types";

import { normalizeShowCondition } from "./questionaire-utils";
import { COUNTRIES } from "../common/constants";
import { submitAssessment } from "../components/appropriateness-api";
import toast from 'react-hot-toast';

const ALL_COUNTRY_OPTIONS: { value: string; label: string }[] = COUNTRIES.map((c) => ({
  value: c.country,
  label: c.country,
}));

/** e.g. "Are you a tax resident in any other country?" — use full country list, not template’s short options. */
function isOtherTaxResidencyCountriesQuestion(
  questionText: string,
  questionKey?: string | null
): boolean {
  const blob = `${questionText} ${questionKey ?? ""}`.toLowerCase();
  return (
    (blob.includes("tax resident") && blob.includes("other country")) ||
    blob.includes("additional_countries")
  );
}

/** HTML id / htmlFor must not contain ASCII whitespace (e.g. "United Arab Emirates"). */
function optionInputDomId(fieldId: string, optionIndex: number): string {
  return `${fieldId}-opt-${optionIndex}`;
}

/** Returns ids of required sub-questions that are not yet answered */
function getMissingRequiredSubQuestions(formData: FormData, questionsList: Question[]): string[] {
  const missing: string[] = [];
  questionsList.forEach((q) => {
    (q.subQuestions || []).forEach((sq) => {
      if (!sq.required) return;
      const value = formData[sq.id];
      if (
        sq.type === "multiselect" ||
        (sq.type === "checkbox" &&
          (isOtherTaxResidencyCountriesQuestion(sq.text) || (sq.options?.length ?? 0) > 0))
      ) {
        if (!Array.isArray(value) || value.length === 0) missing.push(sq.id);
      } else {
        if (value === undefined || value === null || value === "") missing.push(sq.id);
      }
    });
  });
  return missing;
}

/** Returns true if all required questions and sub-questions in the list are answered */
function isQuestionListFullyAnswered(formData: FormData, questionsList: Question[]): boolean {
  for (const q of questionsList) {
    if (q.required) {
      const v = formData[q.id];
      if (v === undefined || v === null) return false;
      if (Array.isArray(v) && v.length === 0) return false;
      if (typeof v === "string" && String(v).trim() === "") return false;
    }
    for (const sq of q.subQuestions || []) {
      if (!sq.required) continue;
      const v = formData[sq.id];
      if (v === undefined || v === null) return false;
      if (Array.isArray(v) && v.length === 0) return false;
      if (typeof v === "string" && String(v).trim() === "") return false;
    }
  }
  return true;
}

/** Display YYYY-MM-DD as dd/mm/yyyy */
function formatIsoToDdMmYyyy(dateString: string): string {
  if (!dateString) return "";
  const [year, month, day] = dateString.split("-");
  if (!year || !month || !day) return dateString;
  return `${day}/${month}/${year}`;
}

/** Parse dd/mm/yyyy (or d/m/yyyy) to YYYY-MM-DD if valid calendar date */
function parseDdMmYyyyToIso(s: string): string | null {
  const trimmed = s.trim();
  const m = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const year = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Single value for comparing condition targets (select/radio/text; multiselect joined). */
function comparableAnswer(v: string | string[] | undefined | null): string {
  if (v == null) return "";
  if (Array.isArray(v))
    return v.map((x) => String(x).trim()).join(",");
  return String(v).trim();
}

function evaluateShowConditionMet(
  condition: ShowCondition,
  formData: FormData,
  allQuestions: Question[]
): boolean {
  const refQuestion =
    allQuestions.find((q) => q.questionKey === condition.questionKey) ??
    allQuestions.find((q) => q.id === condition.questionKey);
  if (!refQuestion) return true;

  const actual = comparableAnswer(formData[refQuestion.id]);
  const expected = condition.value.trim();

  switch (condition.operator) {
    case "equals":
      return actual === expected;
    case "not_equals":
      return actual !== expected;
    case "in": {
      const opts = expected
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return opts.includes(actual);
    }
    case "not_in": {
      const opts = expected
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return !opts.includes(actual);
    }
    default:
      return true;
  }
}

/** Renders when every showCondition (if any) is satisfied; missing/invalid condition → visible. */
function isQuestionVisible(
  q: Question,
  formData: FormData,
  allQuestions: Question[]
): boolean {
  const condition = normalizeShowCondition(q.showCondition);
  if (!condition) return true;
  return evaluateShowConditionMet(condition, formData, allQuestions);
}

/**
 * Wizard steps from visible questions in API order. Questions with `parentQuestionId` pointing at a
 * visible parent share that parent's step (walks up the chain to the topmost visible ancestor).
 */
function buildWizardSteps(visibleOrdered: Question[]): Question[][] {
  if (visibleOrdered.length === 0) return [];
  const visibleById = new Map<string, Question>();
  const visibleIds = new Set<string>();
  for (const q of visibleOrdered) {
    visibleById.set(q.id, q);
    visibleIds.add(q.id);
    const tid = q.templateId?.trim();
    if (tid) {
      visibleById.set(tid, q);
      visibleIds.add(tid);
    }
  }

  function stepRootId(q: Question): string {
    let cur: Question | undefined = q;
    const seen = new Set<string>();
    while (cur) {
      if (seen.has(cur.id)) return cur.id;
      seen.add(cur.id);
      const pid = cur.parentQuestionId?.trim();
      if (!pid || !visibleIds.has(pid)) return cur.id;
      cur = visibleById.get(pid);
    }
    return q.id;
  }

  const rootOrder: string[] = [];
  const groups = new Map<string, Question[]>();

  const indexById = new Map(visibleOrdered.map((q, i) => [q.id, i]));

  for (const q of visibleOrdered) {
    const rootId = stepRootId(q);
    if (!groups.has(rootId)) {
      groups.set(rootId, []);
      rootOrder.push(rootId);
    }
    groups.get(rootId)!.push(q);
  }

  return rootOrder.map((rid) => {
    const stepQs = groups.get(rid)!;
    stepQs.sort((a, b) => (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0));
    return stepQs;
  });
}

// Component
interface QuestionaireFirstLoginProps {
  questions: Question[];
  assessmentId: number;
  onClose?: () => void;
  /** Prior answers when resubmitting (excludes returned question keys from parent) */
  initialFormPrefill?: FormData;
  /** Map questionKey → compliance return reason (highlights those questions) */
  returnReasonByQuestionKey?: Record<string, string>;
  /** Returned flow: these question ids were prefilled from prior submission and cannot be edited */
  readOnlyPrefilledQuestionIds?: string[];
  /**
   * Returned resubmit: when non-empty, the wizard only shows these keys (`id`, `questionKey`, or `templateId`).
   * Other answers stay in `initialFormPrefill` / `formData` for submit but are not shown.
   */
  returnResubmitVisibleKeys?: string[];
}


const QuestionaireFirstLogin: React.FC<QuestionaireFirstLoginProps> = ({
  questions,
  assessmentId,
  onClose,
  initialFormPrefill,
  returnReasonByQuestionKey = {},
  readOnlyPrefilledQuestionIds = [],
  returnResubmitVisibleKeys,
}) => {
  const { t } = useTranslation("portal");
  const [formData, setFormData] = useState<FormData>(() => initialFormPrefill ?? {});
  const [showResults, setShowResults] = useState<boolean>(false);
  // Separate state for each declaration checkbox (each required before submit)
  const [declarationTradingAgreement, setDeclarationTradingAgreement] = useState<boolean>(false);
  const [declarationIndemnity, setDeclarationIndemnity] = useState<boolean>(false);
  const [declarationUpdateInfo, setDeclarationUpdateInfo] = useState<boolean>(false);
  const [declarationElectronicSignature, setDeclarationElectronicSignature] = useState<boolean>(false);
  const [questionnaireConfirmed, setQuestionnaireConfirmed] = useState<boolean>(false);
  const [subQuestionDropdowns, setSubQuestionDropdowns] = useState<Record<string, boolean>>({});
  /** 0 .. wizardSteps.length-1 = one step (may include parent + linked child questions); last step = declarations */
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  /** While a date question is focused, raw dd/mm/yyyy text lives here so users can type freely */
  const [dateFieldFocusId, setDateFieldFocusId] = useState<string | null>(null);
  const [dateDraftById, setDateDraftById] = useState<Record<string, string>>({});
  const formContentRef = useRef<HTMLDivElement>(null);

  /** Full active template — used to evaluate showCondition against the whole form */
  const fullActiveQuestions = useMemo(
    () => questions.filter((q) => q.isActive === true),
    [questions]
  );

  /** Visible under showCondition using full template (prefill supplies answers for hidden deps) */
  const fullVisibleActiveQuestions = useMemo(
    () =>
      fullActiveQuestions.filter((q) =>
        isQuestionVisible(q, formData, fullActiveQuestions)
      ),
    [fullActiveQuestions, formData]
  );

  const returnResubmitKeySet = useMemo(() => {
    if (!returnResubmitVisibleKeys?.length) return null;
    const s = new Set<string>();
    for (const k of returnResubmitVisibleKeys) {
      const t = k?.trim();
      if (t) s.add(t);
    }
    return s.size > 0 ? s : null;
  }, [returnResubmitVisibleKeys]);

  /**
   * Wizard steps + validation: full visible list, or only returned keys when resubmitting.
   * Returned rows are always included (ignore showCondition) so compliance items cannot disappear.
   */
  const visibleActiveQuestions = useMemo(() => {
    if (!returnResubmitKeySet) return fullVisibleActiveQuestions;
    return fullActiveQuestions.filter((q) => {
      if (returnResubmitKeySet.has(q.id)) return true;
      const qk = q.questionKey?.trim();
      if (qk && returnResubmitKeySet.has(qk)) return true;
      const tid = q.templateId?.trim();
      if (tid && returnResubmitKeySet.has(tid)) return true;
      return false;
    });
  }, [fullActiveQuestions, fullVisibleActiveQuestions, returnResubmitKeySet]);

  const readOnlyPrefilledIds = useMemo(
    () => new Set(readOnlyPrefilledQuestionIds),
    [readOnlyPrefilledQuestionIds]
  );

  const readOnlyControlClass =
    "bg-gray-100 text-gray-800 cursor-not-allowed border-gray-200";

  // Backend integration states
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleClose = () => {
    if (onClose) {
      onClose();
    }
  };

  // Scroll to top when returning to form from results
  useEffect(() => {
    if (!showResults && formContentRef.current) {
      formContentRef.current.scrollTop = 0;
    }
  }, [showResults]);

  // Success modal closes automatically after 30s (same behavior as Close)
  useEffect(() => {
    if (!showResults) return;
    const timer = window.setTimeout(() => {
      setShowResults(false);
      onClose?.();
    }, 30000);
    return () => window.clearTimeout(timer);
  }, [showResults, onClose]);

  /** True only when every required visible question and sub-question (main + sub) is answered and not empty */
  const allRequiredQuestionsAnswered = useMemo(() => {
    return isQuestionListFullyAnswered(formData, visibleActiveQuestions);
  }, [formData, visibleActiveQuestions]);

  // Handle form submission - call backend API
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Block submit if any required field is empty
    if (!allRequiredQuestionsAnswered) {
      toast.error(t("firstLoginQuestionnaire.toast.requiredFields"));
      return;
    }

    // Check all declaration checkboxes are confirmed
    if (!declarationTradingAgreement || !declarationIndemnity || !declarationUpdateInfo || !declarationElectronicSignature) {
      toast.error(t("firstLoginQuestionnaire.toast.declarations"));
      return;
    }

    // Check if questionnaire confirmation is checked
    if (!questionnaireConfirmed) {
      toast.error(t("firstLoginQuestionnaire.toast.confirmAnswers"));
      return;
    }

    try {
      setIsLoading(true);
      await submitAssessment(assessmentId, formData);
      setShowResults(true);
    } catch (error) {
      console.error("Failed to submit assessment:", error);
      toast.error(
        t("firstLoginQuestionnaire.toast.submitFailed", {
          message: error instanceof Error ? error.message : t("firstLoginQuestionnaire.toast.unknownError"),
        })
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Handle input change
  const handleChange = (questionId: string, value: string | string[]) => {
    if (readOnlyPrefilledIds.has(questionId)) return;
    setFormData((prev) => {
      const newData = {
        ...prev,
        [questionId]: value,
      };

      return newData;
    });
  };

  // Handle multiselect change
  const handleMultiselectChange = (
    questionId: string,
    optionValue: string,
    checked: boolean
  ) => {
    if (readOnlyPrefilledIds.has(questionId)) return;
    setFormData((prev) => {
      const currentValues = (prev[questionId] as string[]) || [];
      if (checked) {
        if (currentValues.includes(optionValue)) return prev;
        return { ...prev, [questionId]: [...currentValues, optionValue] };
      }
      return {
        ...prev,
        [questionId]: currentValues.filter((v) => v !== optionValue),
      };
    });
  };

  // Render question based on type
  const renderQuestion = (question: Question) => {
    const ro = readOnlyPrefilledIds.has(question.id);
    const renderMultiOptionChecklist = (opts: { value: string; label: string }[]) => (
      <div
        className="rounded-lg border border-gray-200 overflow-hidden max-h-[min(55vh,28rem)] overflow-y-auto bg-white shadow-sm"
        title={ro ? t("firstLoginQuestionnaire.readOnlyTitle") : undefined}
      >
        <div className="divide-y divide-gray-200">
          {opts.map((option, optIdx) => {
            const checkboxId = optionInputDomId(question.id, optIdx);
            const checked = ((formData[question.id] as string[]) || []).includes(option.value);
            return (
              <label
                key={`${question.id}-${option.value}`}
                htmlFor={checkboxId}
                className={`flex items-center gap-3 px-4 py-2 min-h-[2rem] ${
                  ro ? "cursor-not-allowed opacity-90" : "cursor-pointer"
                } ${checked ? "bg-slate-100" : "bg-white hover:bg-gray-50"}`}
              >
                <input
                  type="checkbox"
                  id={checkboxId}
                  value={option.value}
                  checked={checked}
                  onChange={(e) =>
                    handleMultiselectChange(question.id, option.value, e.target.checked)
                  }
                  disabled={ro}
                  className="w-4 h-4 shrink-0 text-slate-700 rounded border-gray-400 focus:ring-slate-500 disabled:cursor-not-allowed"
                  aria-label={option.label}
                />
                <span className="text-sm text-gray-900">{option.label}</span>
              </label>
            );
          })}
        </div>
      </div>
    );

    switch (question.type) {
      case "text":
        return (
          <input
            type="text"
            id={question.id}
            value={(formData[question.id] as string) || ""}
            onChange={(e) => handleChange(question.id, e.target.value)}
            placeholder={question?.placeholder || t("firstLoginQuestionnaire.placeholder")}
            readOnly={ro}
            title={ro ? t("firstLoginQuestionnaire.readOnlyTitle") : undefined}
            className={`w-full px-2 py-1 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${ro ? readOnlyControlClass : ""}`}
            required={question.required}
          />
        );

      case "date": {
        const dateValue = (formData[question.id] as string) || "";
        const isDateFocused = dateFieldFocusId === question.id;
        const displayValue = isDateFocused
          ? (dateDraftById[question.id] ?? (dateValue ? formatIsoToDdMmYyyy(dateValue) : ""))
          : dateValue
            ? formatIsoToDdMmYyyy(dateValue)
            : "";

        const openNativeDatePicker = () => {
          const el = document.getElementById(`${question.id}-native-date`) as HTMLInputElement | null;
          if (!el) return;
          if (typeof el.showPicker === "function") el.showPicker();
          else el.click();
        };

        return (
          <div className="flex gap-1 items-stretch">
            <input
              type="text"
              id={question.id}
              inputMode={ro ? undefined : "numeric"}
              autoComplete="off"
              placeholder="dd/mm/yyyy"
              value={displayValue}
              readOnly={ro}
              title={ro ? t("firstLoginQuestionnaire.readOnlyTitle") : undefined}
              onFocus={() => {
                if (ro) return;
                setDateFieldFocusId(question.id);
                setDateDraftById((prev) => ({
                  ...prev,
                  [question.id]: dateValue ? formatIsoToDdMmYyyy(dateValue) : "",
                }));
              }}
              onBlur={(e) => {
                if (ro) return;
                const draft = e.target.value.trim();
                setDateFieldFocusId((id) => (id === question.id ? null : id));
                setDateDraftById((prev) => {
                  const next = { ...prev };
                  delete next[question.id];
                  return next;
                });
                if (!draft) {
                  handleChange(question.id, "");
                  return;
                }
                const iso = parseDdMmYyyyToIso(draft);
                if (iso) handleChange(question.id, iso);
                else toast.error(t("firstLoginQuestionnaire.toast.validDate"));
              }}
              onChange={(e) =>
                setDateDraftById((prev) => ({ ...prev, [question.id]: e.target.value }))
              }
              className={`flex-1 min-w-0 px-2 py-1 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${ro ? readOnlyControlClass : "bg-white"}`}
              required={question.required}
            />
            <button
              type="button"
              className={`shrink-0 px-2 py-1 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${ro ? `${readOnlyControlClass} pointer-events-none opacity-90` : "bg-white hover:bg-gray-50"}`}
              onClick={openNativeDatePicker}
              disabled={ro}
              aria-label={t("firstLoginQuestionnaire.openCalendarAria")}
            >
              <i className="fas fa-calendar-alt text-gray-600" aria-hidden />
            </button>
            <input
              type="date"
              id={`${question.id}-native-date`}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              disabled={ro}
              value={dateValue}
              onChange={(e) => {
                const v = e.target.value;
                handleChange(question.id, v);
                if (dateFieldFocusId === question.id) {
                  setDateDraftById((prev) => ({
                    ...prev,
                    [question.id]: v ? formatIsoToDdMmYyyy(v) : "",
                  }));
                }
              }}
            />
          </div>
        );
      }

      case "select": {
        const qBlob = `${question.question} ${question.questionKey ?? ""}`.toLowerCase();
        const useCountryList =
          qBlob.includes("nationality") ||
          qBlob.includes("country of residence") ||
          isOtherTaxResidencyCountriesQuestion(question.question, question.questionKey);
        const selectOptions = useCountryList ? ALL_COUNTRY_OPTIONS : question.options ?? [];
        const selectValue = (formData[question.id] as string) || "";
        return (
          <div
            className="rounded-lg border border-gray-200 overflow-hidden max-h-[min(55vh,28rem)] overflow-y-auto bg-white shadow-sm"
            title={ro ? t("firstLoginQuestionnaire.readOnlyTitle") : undefined}
          >
            <div className="divide-y divide-gray-200">
              {selectOptions.map((option, optIdx) => {
                const oid = optionInputDomId(question.id, optIdx);
                const selected = selectValue === option.value;
                return (
                  <label
                    key={`${question.id}-${option.value}`}
                    htmlFor={oid}
                    className={`flex items-center gap-3 px-4 py-0 min-h-[2rem] ${
                      ro ? "cursor-not-allowed opacity-90" : "cursor-pointer"
                    } ${selected ? "bg-slate-100" : "bg-white hover:bg-gray-50"}`}
                  >
                    <input
                      type="radio"
                      id={oid}
                      name={question.id}
                      value={option.value}
                      checked={selected}
                      onChange={(e) => handleChange(question.id, e.target.value)}
                      disabled={ro}
                      className="w-4 h-4 shrink-0 text-slate-700 border-gray-400 focus:ring-slate-500 disabled:cursor-not-allowed"
                      required={question.required}
                      aria-label={option.label}
                    />
                    <span className="text-sm text-gray-900">{option.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      }

      case "radio":
        return (
          <div
            className="rounded-lg border border-gray-200 overflow-hidden max-h-[min(55vh,28rem)] overflow-y-auto bg-white shadow-sm"
            title={ro ? t("firstLoginQuestionnaire.readOnlyTitle") : undefined}
          >
            <div className="divide-y divide-gray-200">
              {question.options?.map((option, optIdx) => {
                const radioId = optionInputDomId(question.id, optIdx);
                const selected = formData[question.id] === option.value;
                return (
                  <label
                    key={`${question.id}-${option.value}`}
                    htmlFor={radioId}
                    className={`flex items-center gap-3 px-4 py-2 min-h-[2rem] ${
                      ro ? "cursor-not-allowed opacity-90" : "cursor-pointer"
                    } ${selected ? "bg-slate-100" : "bg-white hover:bg-gray-50"}`}
                  >
                    <input
                      type="radio"
                      id={radioId}
                      name={question.id}
                      value={option.value}
                      checked={selected}
                      onChange={(e) => handleChange(question.id, e.target.value)}
                      disabled={ro}
                      className="w-4 h-4 shrink-0 text-slate-700 border-gray-400 focus:ring-slate-500 disabled:cursor-not-allowed"
                      required={question.required}
                      aria-label={option.label}
                    />
                    <span className="text-sm text-gray-900">{option.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        );

      case "multiselect": {
        const msOpts = isOtherTaxResidencyCountriesQuestion(question.question, question.questionKey)
          ? ALL_COUNTRY_OPTIONS
          : question.options ?? [];
        return renderMultiOptionChecklist(msOpts);
      }

      case "checkbox":
        if (isOtherTaxResidencyCountriesQuestion(question.question, question.questionKey)) {
          return renderMultiOptionChecklist(ALL_COUNTRY_OPTIONS);
        }
        if (!(question.options && question.options.length > 0)) {
          return (
            <div
              className="rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm"
              title={ro ? t("firstLoginQuestionnaire.readOnlyTitle") : undefined}
            >
              <label
                className={`flex items-center gap-3 ${ro ? "cursor-not-allowed opacity-90" : "cursor-pointer"}`}
              >
                <input
                  type="checkbox"
                  id={`${question.id}-single`}
                  checked={String(formData[question.id] || "") === "true"}
                  onChange={(e) => handleChange(question.id, e.target.checked ? "true" : "")}
                  disabled={ro}
                  className="w-4 h-4 shrink-0 rounded border-gray-400 text-slate-700 focus:ring-slate-500 disabled:cursor-not-allowed"
                  required={question.required}
                  aria-label={question.question}
                />
              </label>
            </div>
          );
        }
        return renderMultiOptionChecklist(question.options);

      default:
        return null;
    }
  };

  // Render sub-questions dynamically
  const renderSubQuestion = (subQuestion: SubQuestion, parentQuestion: Question) => {
    const subQuestionId = subQuestion.id;
    const isDropdownOpen = subQuestionDropdowns[subQuestionId] || false;

    switch (subQuestion.type) {
      case "text":
        return (
          <div key={subQuestionId} className="mt-2">
            <label className="block text-sm font-medium text-gray-600 mb-0">
              {subQuestion.text}
              {subQuestion.required && <span className="text-red-500 ml-1">*</span>}
            </label>
            {/* {subQuestion.description && (
              <p className="text-xs text-gray-500 mb-1">{subQuestion.description}</p>
            )} */}
            <input
              type="text"
              id={subQuestionId}
              value={(formData[subQuestionId] as string) || ""}
              onChange={(e) => handleChange(subQuestionId, e.target.value)}
              placeholder={subQuestion.description || "Enter..."}
              className="w-full px-2 py-1 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required={subQuestion.required}
            />
          </div>
        );

      case "multiselect": {
        const options = isOtherTaxResidencyCountriesQuestion(subQuestion.text)
          ? COUNTRIES.map((c) => c.country)
          : subQuestion.options && subQuestion.options.length > 0
            ? subQuestion.options.map((opt) => opt.value)
            : COUNTRIES.map((c) => c.country);

        const selectedValues = (formData[subQuestionId] as string[]) || [];

        return (
          <div key={subQuestionId} className="mt-2 relative">
            <label className="block text-sm font-medium text-gray-600 mb-1">
              {subQuestion.text}
              {subQuestion.required && <span className="text-red-500 ml-1">*</span>}
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setSubQuestionDropdowns(prev => ({
                  ...prev,
                  [subQuestionId]: !prev[subQuestionId]
                }))}
                className="w-full px-2 py-1 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-left flex items-center justify-between"
              >
                <span className="text-gray-700 truncate">
                  {selectedValues.length === 0
                    ? "-- Select options --"
                    : selectedValues.length <= 3
                      ? selectedValues.join(", ")
                      : `${selectedValues.slice(0, 2).join(", ")} (+${selectedValues.length - 2} more)`}
                </span>
                <svg
                  className={`w-4 h-4 text-gray-500 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {isDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setSubQuestionDropdowns(prev => ({
                      ...prev,
                      [subQuestionId]: false
                    }))}
                  ></div>
                  <div className="absolute z-20 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                    {selectedValues.length > 0 && (
                      <div className="p-2 border-0">
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              [subQuestionId]: [],
                            }));
                          }}
                          className="text-xs bg-transparent border-0 text-red-600 hover:text-red-800 font-medium"
                        >
                          <i className="fa-solid fa-times fa-md me-1"></i> {t("firstLoginQuestionnaire.clearSelected")}
                        </button>
                      </div>
                    )}
                    <div className="p-2 space-y-1">
                      {options.map((option, optIdx) => {
                        const subCheckboxId = optionInputDomId(subQuestionId, optIdx);
                        return (
                          <label
                            key={`${subQuestionId}-${option}`}
                            htmlFor={subCheckboxId}
                            className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-1 rounded"
                          >
                            <input
                              type="checkbox"
                              id={subCheckboxId}
                              value={option}
                              checked={selectedValues.includes(option)}
                              onChange={(e) =>
                                handleMultiselectChange(
                                  subQuestionId,
                                  option,
                                  e.target.checked
                                )
                              }
                              className="w-3.5 h-3.5 text-blue-600 rounded"
                              aria-label={option}
                            />
                            <span className="text-sm text-gray-700">{option}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      }

      case "radio":
        return (
          <div key={subQuestionId} className="mt-4">
            <div className="text-sm font-medium text-gray-800 mb-2">
              {subQuestion.text}
              {subQuestion.required && <span className="text-red-500 ml-1">*</span>}
            </div>
            <div className="rounded-lg border border-gray-200 overflow-hidden max-h-[min(40vh,20rem)] overflow-y-auto bg-white shadow-sm">
              <div className="divide-y divide-gray-200">
                {(subQuestion.options ?? []).map((option, optIdx) => {
                  const rid = optionInputDomId(subQuestionId, optIdx);
                  const selected = formData[subQuestionId] === option.value;
                  return (
                    <label
                      key={`${subQuestionId}-${option.value}`}
                      htmlFor={rid}
                      className={`flex items-center gap-3 px-4 py-3 cursor-pointer ${
                        selected ? "bg-slate-100" : "bg-white hover:bg-gray-50"
                      }`}
                    >
                      <input
                        type="radio"
                        id={rid}
                        name={subQuestionId}
                        value={option.value}
                        checked={selected}
                        onChange={(e) => handleChange(subQuestionId, e.target.value)}
                        className="w-4 h-4 shrink-0 text-slate-700 border-gray-400 focus:ring-slate-500"
                        required={subQuestion.required}
                        aria-label={option.label}
                      />
                      <span className="text-sm text-gray-900">{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        );

      case "select": {
        const subLc = subQuestion.text.toLowerCase();
        const useCountryListSub =
          subLc.includes("nationality") ||
          subLc.includes("country of residence") ||
          isOtherTaxResidencyCountriesQuestion(subQuestion.text);
        const opts = useCountryListSub ? ALL_COUNTRY_OPTIONS : subQuestion.options ?? [];
        const selVal = (formData[subQuestionId] as string) || "";
        return (
          <div key={subQuestionId} className="mt-4">
            <div className="text-sm font-medium text-gray-800 mb-2">
              {subQuestion.text}
              {subQuestion.required && <span className="text-red-500 ml-1">*</span>}
            </div>
            <div className="rounded-lg border border-gray-200 overflow-hidden max-h-[min(40vh,20rem)] overflow-y-auto bg-white shadow-sm">
              <div className="divide-y divide-gray-200">
                {opts.map((option, optIdx) => {
                  const oid = optionInputDomId(subQuestionId, optIdx);
                  const selected = selVal === option.value;
                  return (
                    <label
                      key={`${subQuestionId}-${option.value}`}
                      htmlFor={oid}
                      className={`flex items-center gap-3 px-4 py-3 cursor-pointer ${
                        selected ? "bg-slate-100" : "bg-white hover:bg-gray-50"
                      }`}
                    >
                      <input
                        type="radio"
                        id={oid}
                        name={subQuestionId}
                        value={option.value}
                        checked={selected}
                        onChange={(e) => handleChange(subQuestionId, e.target.value)}
                        className="w-4 h-4 shrink-0 text-slate-700 border-gray-400 focus:ring-slate-500"
                        required={subQuestion.required}
                        aria-label={option.label}
                      />
                      <span className="text-sm text-gray-900">{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        );
      }

      case "date":
        return (
          <div key={subQuestionId} className="mt-4">
            <label className="block text-sm font-medium text-gray-800 mb-1" htmlFor={subQuestionId}>
              {subQuestion.text}
              {subQuestion.required && <span className="text-red-500 ml-1">*</span>}
            </label>
            <input
              type="date"
              id={subQuestionId}
              value={(formData[subQuestionId] as string) || ""}
              onChange={(e) => handleChange(subQuestionId, e.target.value)}
              className="w-full max-w-xs px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
              required={subQuestion.required}
            />
          </div>
        );

      case "checkbox": {
        const subCheckOpts = isOtherTaxResidencyCountriesQuestion(subQuestion.text)
          ? ALL_COUNTRY_OPTIONS
          : subQuestion.options && subQuestion.options.length > 0
            ? subQuestion.options
            : null;
        if (subCheckOpts && subCheckOpts.length > 0) {
          const selectedVals = (formData[subQuestionId] as string[]) || [];
          return (
            <div key={subQuestionId} className="mt-4">
              <div className="text-sm font-medium text-gray-800 mb-2">
                {subQuestion.text}
                {subQuestion.required && <span className="text-red-500 ml-1">*</span>}
              </div>
              <div className="rounded-lg border border-gray-200 overflow-hidden max-h-[min(40vh,20rem)] overflow-y-auto bg-white shadow-sm">
                <div className="divide-y divide-gray-200">
                  {subCheckOpts.map((option, optIdx) => {
                    const cid = optionInputDomId(subQuestionId, optIdx);
                    const checked = selectedVals.includes(option.value);
                    return (
                      <label
                        key={`${subQuestionId}-${option.value}`}
                        htmlFor={cid}
                        className={`flex items-center gap-3 px-4 py-3 cursor-pointer ${
                          checked ? "bg-slate-100" : "bg-white hover:bg-gray-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          id={cid}
                          value={option.value}
                          checked={checked}
                          onChange={(e) =>
                            handleMultiselectChange(subQuestionId, option.value, e.target.checked)
                          }
                          className="w-4 h-4 shrink-0 rounded border-gray-400 text-slate-700 focus:ring-slate-500"
                          aria-label={option.label}
                        />
                        <span className="text-sm text-gray-900">{option.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        }
        return (
          <div key={subQuestionId} className="mt-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                id={subQuestionId}
                checked={String(formData[subQuestionId] || "") === "true"}
                onChange={(e) => handleChange(subQuestionId, e.target.checked ? "true" : "")}
                className="w-4 h-4 text-slate-700 rounded border-gray-400 focus:ring-slate-500"
                required={subQuestion.required}
              />
              <span className="text-sm text-gray-900">{subQuestion.text}</span>
            </label>
          </div>
        );
      }

      default:
        return null;
    }
  };

  const wizardSteps = useMemo(
    () => buildWizardSteps(visibleActiveQuestions),
    [visibleActiveQuestions]
  );

  /** Last wizard step index (declarations only) */
  const declarationStepIndex = wizardSteps.length;
  const totalWizardSteps = declarationStepIndex + 1;
  const isDeclarationStep = currentStepIndex >= declarationStepIndex;
  const currentStepQuestions = !isDeclarationStep
    ? wizardSteps[currentStepIndex] ?? null
    : null;

  useEffect(() => {
    setCurrentStepIndex((i) => Math.min(i, declarationStepIndex));
  }, [declarationStepIndex]);

  useEffect(() => {
    if (formContentRef.current) formContentRef.current.scrollTop = 0;
  }, [currentStepIndex]);

  const isFirstStep = currentStepIndex <= 0;

  const goToPreviousStep = () => {
    setCurrentStepIndex((i) => Math.max(0, i - 1));
  };

  const goToNextStep = () => {
    if (isDeclarationStep) return;
    if (!currentStepQuestions?.length) return;
    if (!isQuestionListFullyAnswered(formData, currentStepQuestions)) {
      const missingSubs = getMissingRequiredSubQuestions(formData, currentStepQuestions);
      if (missingSubs.length > 0) {
        toast.error(t("firstLoginQuestionnaire.toast.stepMissingSubs"));
        return;
      }
      toast.error(t("firstLoginQuestionnaire.toast.stepIncomplete"));
      return;
    }
    setCurrentStepIndex((i) => Math.min(i + 1, declarationStepIndex));
  };

  // Show results screen
  if (showResults) {

    const handleCloseResults = () => {
      setShowResults(!showResults);
    };

    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
        <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl shadow-2xl">
          <div className="bg-white rounded-xl px-6 sm:p-8 relative ring-1 ring-black/5">
            <button
              type="button"
              onClick={() => {
                handleCloseResults();
                handleClose();
              }}
              className="absolute top-4 right-4 p-1.5 border-0 cursor-pointer  bg-transparent rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:ring-offset-2 transition-colors"
              aria-label={t("firstLoginQuestionnaire.closeAria")}
            >
              <i className="fas fa-times text-xl" aria-hidden />
            </button>
            <h2 className="text-xl font-bold text-center mb-4 text-gray-900 pr-10">
              {t("firstLoginQuestionnaire.successTitle")}
            </h2>
            <p className="text-sm text-gray-600 leading-relaxed mb-6">
              {t("firstLoginQuestionnaire.successBody")}
            </p>
            
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center p-3 sm:p-4">
      <div className="max-w-3xl w-full max-h-[min(92vh,880px)] flex flex-col shadow-2xl rounded-xl overflow-hidden ring-1 ring-black/5">
        <div className="bg-white flex flex-col h-full min-h-0 overflow-hidden max-h-[min(92vh,880px)]">
          {/* Header - Fixed */}
          <div className="flex-shrink-0 p-4 pb-3 border-b border-gray-200 relative bg-gray-100">
            <button
              onClick={handleClose}
              className="absolute top-3 right-3 text-gray-400 hover:text-red-600 border-none cursor-pointer p-1 rounded-full hover:bg-red-50"
              aria-label={t("firstLoginQuestionnaire.closeAria")}
              type="button"
            >
              <i className="fas fa-times" aria-hidden />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-center text-gray-800 pr-8">
              {t("firstLoginQuestionnaire.pageTitle")}
            </h1>
          </div>

          {/* One question per step; parent + nested sub-questions on the same screen */}
          <div ref={formContentRef} className="flex-1 overflow-y-auto px-4 sm:p-6 min-h-0 bg-gray-50/80">
            <form id="questionnaire-form" onSubmit={handleSubmit} className="flex flex-col min-h-full">
              {currentStepQuestions && currentStepQuestions.length > 0 && (
                <div
                  className={`max-w-xl mx-auto w-full rounded-xl bg-white px-5 sm:p-6 shadow-sm border ${
                    currentStepQuestions.some((q) => {
                      const qKey = q.questionKey ?? "";
                      return (
                        Boolean(qKey) &&
                        Object.prototype.hasOwnProperty.call(returnReasonByQuestionKey, qKey)
                      );
                    })
                      ? "border-orange-400 ring-2 ring-orange-200 bg-orange-50/30"
                      : "border-gray-200"
                  }`}
                >
                  <p className="text-sm text-gray-500 mb-2 tabular-nums">
                    {currentStepIndex + 1} / {totalWizardSteps}
                  </p>
                  {currentStepQuestions.map((question, qIdx) => (
                    <div
                      key={question.id}
                      className={qIdx > 0 ? "pt-3 border-t border-gray-200" : ""}
                    >
                      {question.subCategory ? (
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                          {question.subCategory}
                        </p>
                      ) : null}
                      {question.category?.trim() ? (
                        <p className="text-xs text-gray-400 mb-2">{question.category.trim()}</p>
                      ) : null}
                      <div className="flex items-start gap-2 flex-wrap mb-2">
                        <h2 className="text-lg sm:text-xl font-bold text-gray-900 leading-snug flex-1 min-w-0">
                          {question.question}
                          {question.required && (
                            <span className="text-red-500 font-bold ml-0.5">*</span>
                          )}
                        </h2>
                        {question.helpText ? (
                          <span
                            className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-gray-200 text-gray-600 shrink-0 cursor-help"
                            title={question.helpText}
                          >
                            <i className="fas fa-info-circle text-emerald-600" aria-hidden />
                          </span>
                        ) : null}
                      </div>
                      {(() => {
                        const qKey = question.questionKey ?? "";
                        const isReturnedHighlight =
                          Boolean(qKey) &&
                          Object.prototype.hasOwnProperty.call(returnReasonByQuestionKey, qKey);
                        const returnReason = isReturnedHighlight
                          ? returnReasonByQuestionKey[qKey]
                          : undefined;
                        return isReturnedHighlight ? (
                          <div
                            className="mb-2 text-xs font-medium text-orange-900 bg-orange-100/90 border border-orange-200 rounded-lg px-3 py-2"
                            role="status"
                          >
                            <span className="font-semibold text-orange-950">
                              {t("firstLoginQuestionnaire.returnedReason")}{" "}
                            </span>
                            {returnReason?.trim()
                              ? returnReason
                              : t("firstLoginQuestionnaire.returnedFallback")}
                          </div>
                        ) : null;
                      })()}
                      <div className="space-y-1">{renderQuestion(question)}</div>
                      {question.subQuestions && question.subQuestions.length > 0 ? (
                        <div className="mt-6 pt-5 border-t border-gray-200 space-y-2">
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                            {t("firstLoginQuestionnaire.additionalDetails")}
                          </p>
                          {question.subQuestions.map((subQuestion) =>
                            renderSubQuestion(subQuestion, question)
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              {/* Declaration & Acknowledgement — final wizard step */}
              {isDeclarationStep && (
                <div className="max-w-xl mx-auto w-full space-y-4">
                  <p className="text-sm text-gray-500 tabular-nums">
                    {declarationStepIndex + 1} / {totalWizardSteps}
                  </p>
                  <div className="bg-white px-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm">
                    <h3 className="text-base font-bold text-gray-900 mb-1 flex flex-wrap items-baseline gap-x-1 gap-y-0">
                      <span dir="ltr" lang="en">DECLARATION & ACKNOWLEDGEMENT</span>
                      <span className="font-normal text-gray-500" aria-hidden>|</span>
                      <span dir="rtl" lang="ar">إعلان وإقرار</span>
                    </h3>
                    {/* Declaration 1: Trading/Dealing Agreement */}
                    <div className="mb-2">  
                      <div className={`border border-gray-300 rounded-lg p-3 transition-colors ${declarationTradingAgreement ? "bg-green-50" : "bg-white"}`}>
                        <div className="text-sm text-gray-800 leading-relaxed mb-2">  
                          <span dir="ltr" lang="en" className="block">
                            Submitting my request to open an account electronically shall be considered as my explicit electronic consent to all the terms and conditions of the Trading/Dealing Agreement. It shall be deemed as my legally binding handwritten signature on the agreement and its annexes with Al-Salam Financial Investments Company. It also constitutes an acknowledgment that I have received all brochures and annexes, reviewed them, and agreed to their contents.
                            I also acknowledge that I have reviewed the mandatory guidance brochure issued by the Jordan Securities Commission, the types of accounts and their features, the Privacy Policy, the Investment Risk Warning, and all acknowledgment, review, and delivery forms, including but not limited to:
                            Terms of Trading/Dealing, deposit methods, the leverage acknowledgment issued by the Commission, all related declarations and undertakings, the Trading/Dealing Agreement and its annexes, the Prohibited Trading Annex, the Leverage Trading Acknowledgment, the Swap Policy (SWAPS), the Customer Complaints Annex, and the Execution Policy. I confirm that I fully understand, accept, and commit to all of the above.
                          </span>
                          <span dir="rtl" lang="ar" className="block mt-2 text-right">
                            يُعتبر تقديم طلبي لفتح حساب إلكترونياً بمثابة موافقة صريحة مني إلكترونياً على جميع بنود وشروط اتفاقية التداول/التعامل. ويُعتبر هذا بمثابة توقيعي الخطي الملزم قانوناً على الاتفاقية وملحقاتها مع شركة السلام للاستثمارات المالية. كما يُعدّ إقراراً باستلامي جميع الكتيبات والملحقات، ومراجعتها، وموافقتي على محتواها.
                            أقرّ أيضًا بأنني اطلعت على الكتيب الإرشادي الإلزامي الصادر عن هيئة الأوراق المالية الأردنية، وأنواع الحسابات وخصائصها، وسياسة الخصوصية، وتحذير مخاطر الاستثمار، وجميع نماذج الإقرار والمراجعة والتسليم، بما في ذلك على سبيل المثال لا الحصر:
                            شروط التداول، وطرق الإيداع، وإقرار الرافعة المالية الصادر عن الهيئة، وجميع الإقرارات والتعهدات ذات الصلة، واتفاقية التداول وملحقاتها، وملحق التداول المحظور، وإقرار تداول الرافعة المالية، وسياسة المقايضة، وملحق شكاوى العملاء، وسياسة التنفيذ. أؤكد أنني أفهم وأقبل وألتزم بكل ما سبق.
                          </span>
                        </div>
                        <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-gray-200">
                          <input
                            type="checkbox"
                            id="declaration-trading-agreement"
                            name="declarationTradingAgreement"
                            aria-label={t("firstLoginQuestionnaire.aria.tradingAgreement")}
                            checked={declarationTradingAgreement}
                            onChange={(e) => setDeclarationTradingAgreement(e.target.checked)}
                            className="mt-0.5 w-6 h-6 shrink-0 text-blue-600 rounded border-gray-400 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0"
                          />
                          <span className="text-base font-medium text-blue-600 leading-snug flex flex-wrap items-baseline gap-x-1">
                            <span dir="ltr" lang="en">Agree to the above</span>
                            <span className="text-blue-500/70" aria-hidden>|</span>
                            <span dir="rtl" lang="ar">موافق على المذكور أعلاه</span>
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Declaration 2: Indemnity */}
                    <div className="mb-2">
                      <div className={`border border-gray-300 rounded-lg p-3 transition-colors ${declarationIndemnity ? "bg-green-50" : "bg-white"}`}>
                        <div className="text-sm text-gray-800 leading-relaxed mb-2">
                          <span dir="ltr" lang="en" className="block">
                            All financial amounts deposited in the main trading account and/or sub-accounts represent funds owned by the account holder and/or the accounts and do not represent the interests of any other individual or company. The account holder and/or the accounts manage the funds that are deposited in such account and/or accounts with Al Salam Financial Investments Co. L.L.C., which are considered personal funds belonging to the account holder. The account holder and/or the accounts hereby acknowledge and agree to indemnify and hold harmless Al Salam Financial Investments Co. L.L.C. and/or its owners and/or employees and/or affiliated and/or allied companies from and against all claims, demands, actions, lawsuits, and all direct and indirect losses and/or other losses, liabilities, costs, expenses, and settlement amounts incurred by Al Salam Financial Investments Co. L.L.C., in relation to any claim arising or occurring as a result of declarations issued by the account holder and/or the accounts stated in this declaration. The effect of this declaration shall remain valid and  and/or re-sending of this document by the client to Al Salam Financial Investments Co. L.L.C. shall be deemed a request and/or signature and/or acknowledgment and/or written approval by the client of all contents thereof, without Al Salam Financial Investments Co. L.L.C. and/or any of its employees, representatives, allies, or partners bearing any responsibility whatsoever. This document is subject to the acceptance and approval of Al Salam Financial Investments Co. L.L.C.
                            The terms and conditions shall apply
                          </span>
                          <span dir="rtl" lang="ar" className="block mt-2 text-right">
                            جميـع المبالـغ الماليـة المودعـة فـي حسـاب التـداول الرئيسـي و/أو الحسـابات الفرعيـة ، تمثـل مبالـغ  مملوكــة لصاحــب الحســاب و/أو الحســابات والتــي لا تمثــل مصالــح لأي فــرد أو شــركة أخــرى يقــوم صاحــب الحســاب و/أو الحســابات بــادارة المبالــغ والتــي ســتكون مودعــة فــي هــذا الحســاب و/أو  الحســابات لــدى شــركة الــسلام للاســتثمارات الماليــة ذ.م.م والتــي تعتبــر مبالــغ شــخصية لصاحــب الحسـاب. يقـر ويوافـق صاحـب الحسـاب و/أو الحسـابات علـى تعويـض شـركة الـسلام للاسـتثمارات الماليـة ذ.م.م و/أو مالكيهـا و/أو موظفيهـا و/أو الشـركات التابعـة و/أو الحليفـة ودفـع الضـرر عنهـم مــن وضــد جميــع المطالبــات والطلبــات والدعــاوى وجميــع الخســائر المباشــرة وغيــر المباشــرة و/أو غيرهــا والمســؤوليات والتكاليــف والمصروفــات والمبالــغ المدفوعــة فــي التســويات التــي تتكبدهــا  شــركة الــسلام للاســتثمارات الماليــة ذ.م.م فيمــا يتعلــق بــاي مطالبــة تنشــأ أو تحــدث نتيجــة اقــرارات  صـدرت مـن صاحـب الحسـاب و/أو الحسـابات المذكـورة فـي هـذا الاقـرار، وسيسـتمر أثـر هـذا الاقـرار حتـى بعـد انهـاء العلاقـة التعاقديـة و/أو اغلاق الحسـاب و/أو الحسـابات الخاصـة بالعميـل. فـي حـال  و/أو ارســلت بواســطة الوســائل الالكترونيــة و/أو  كانــت هــذه الوثيقــة قــد تــم توقيعهــا وجاهيــا القنــوات الالكترونيــة ، فــان توقيــع و/أو ارســال و/أو اعــادة ارســال الوثيقــة مــن قبــل العميــل الــى شــركة الــسلام للاســتثمارات الماليــة ذ.م.م هــي بمثابــة طلــب و/أو توقيــع و/أواقــرار و/أو موافقــة خطيـة مـن قبـل العميـل علـى مـا جـاء فيهـا ودون تحمـل شـركة الـسلام للاسـتثمارات الماليـة ذ.م.م و/أو اي مــن موظفيهــا و/أو ممثليهــا و/أو حلفائهــا و/أو شــركائها ادنــى و/أو أي مســؤولية. هــذه الوثيقة خاضعة لقبول وموافقة شركة السلام للاستثمارات المالية ذ.م.م .
                            تطبق الشروط والأحكام
                          </span>
                        </div>
                        <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-gray-200">
                          <input
                            type="checkbox"
                            id="declaration-indemnity"
                            name="declarationIndemnity"
                            aria-label={t("firstLoginQuestionnaire.aria.indemnity")}
                            checked={declarationIndemnity}
                            onChange={(e) => setDeclarationIndemnity(e.target.checked)}
                            className="mt-0.5 w-6 h-6 shrink-0 text-blue-600 rounded border-gray-400 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0"
                          />
                          <span className="text-base font-medium text-blue-600 leading-snug flex flex-wrap items-baseline gap-x-1">
                            <span dir="ltr" lang="en">Agree to the above</span>
                            <span className="text-blue-500/70" aria-hidden>|</span>
                            <span dir="rtl" lang="ar">موافق على المذكور أعلاه</span>
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Declaration 3: Update information */}
                    <div className="mb-2">
                      <div className={`border border-gray-300 rounded-lg p-3 transition-colors ${declarationUpdateInfo ? "bg-green-50" : "bg-white"}`}>
                        <div className="text-sm text-gray-800 leading-relaxed mb-2">
                          <span dir="ltr" lang="en" className="block">
                            I agree to update Al Salam Inv in case of any change of changes to the information I have provided.
                          </span>
                          <span dir="rtl" lang="ar" className="block mt-2 text-right">
                            أوافق على اعلام شركة السلام للاستثمار في حال حدوث أي تغيير أو تغييرات في المعلومات التي قدمتها
                          </span>
                        </div>
                        <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-gray-200">
                          <input
                            type="checkbox"
                            id="declaration-update-info"
                            name="declarationUpdateInfo"
                            aria-label={t("firstLoginQuestionnaire.aria.updateInfo")}
                            checked={declarationUpdateInfo}
                            onChange={(e) => setDeclarationUpdateInfo(e.target.checked)}
                            className="mt-0.5 w-6 h-6 shrink-0 text-blue-600 rounded border-gray-400 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0"
                          />
                          <span className="text-base font-medium text-blue-600 leading-snug flex flex-wrap items-baseline gap-x-1">
                            <span dir="ltr" lang="en">Agree to the above</span>
                            <span className="text-blue-500/70" aria-hidden>|</span>
                            <span dir="rtl" lang="ar">موافق على المذكور أعلاه</span>
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Declaration 4: Electronic signature */}
                    <div className="mb-2">
                      <div className={`border border-gray-300 rounded-lg p-3 transition-colors ${declarationElectronicSignature ? "bg-green-50" : "bg-white"}`}>
                        <div className="text-sm text-gray-800 leading-relaxed mb-2">
                          <span dir="ltr" lang="en" className="block">
                            I understand I am signing the above agreements electronically and that my electronic signature is the legal equivalent of my manual signature on these agreements.
                          </span>
                          <span dir="rtl" lang="ar" className="block mt-2 text-right">
                            أُقرّ بأنني أوقع الاتفاقيات المذكورة أعلاه إلكترونيًا، وأن توقيعي الإلكتروني يُعدّ مُعادلاً قانونيًا لتوقيعي اليدوي على هذه الاتفاقيات.
                          </span>
                        </div>
                        <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-gray-200">
                          <input
                            type="checkbox"
                            id="declaration-electronic-signature"
                            name="declarationElectronicSignature"
                            aria-label={t("firstLoginQuestionnaire.aria.electronicSignature")}
                            checked={declarationElectronicSignature}
                            onChange={(e) => setDeclarationElectronicSignature(e.target.checked)}
                            className="mt-0.5 w-6 h-6 shrink-0 text-blue-600 rounded border-gray-400 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0"
                          />
                          <span className="text-base font-medium text-blue-600 leading-snug flex flex-wrap items-baseline gap-x-1">
                            <span dir="ltr" lang="en">Agree to the above</span>
                            <span className="text-blue-500/70" aria-hidden>|</span>
                            <span dir="rtl" lang="ar">موافق على المذكور أعلاه</span>
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Questionnaire confirmation - required before submit (body text separate from checkbox row like other declarations) */}
                    <div className="mb-2">
                      <div className={`border border-gray-300 rounded-lg p-3 transition-colors ${questionnaireConfirmed ? "bg-green-50" : "bg-white"}`}>
                        <div className="text-sm text-gray-800 leading-relaxed mb-2">
                          <span dir="ltr" lang="en" className="block">
                            I, the undersigned, hereby acknowledge and declare that all information and data provided by me in this form are true, accurate, and complete, and have been submitted voluntarily, of my own free will, and without any pressure, coercion, or influence from Al Salam for Financial Investments Co. or any of its employees.
                            <br /> I further acknowledge and agree to release and hold harmless Al Salam for Financial Investments Co. and/or any of its employees, including the Chairman, the General Manager, and/or any member of the Board of Directors, from any liability that may arise in the event that any of the information provided proves to be false, inaccurate, or incomplete. I also acknowledge that they bear no responsibility for verifying the validity or accuracy of such information.
                            <br /> In the event that any third party makes a claim and/or initiates any legal action or proceedings against the Company and/or any of the aforementioned persons as a result of false, inaccurate, or misleading information provided by me, I accept full legal responsibility and undertake to indemnify the Company and/or any of the aforementioned persons for any losses, damages, costs, or liabilities that may arise therefrom.
                          </span>
                          <span dir="rtl" lang="ar" className="block mt-2 text-right">
                            أنا الموقع أدناه، أقر وأتعهد بأن جميع المعلومات والبيانات المقدمة من قبلي في هذا النموذج صحيحة ودقيقة وكاملة، وقد تم تقديمها بإرادتي الحرة ودون أي ضغط أو إكراه أو تأثير من قبل شركة السلام للاستثمارات المالية أو أي من موظفيها. <br />
                            كما أقر بإعفاء شركة السلام للاستثمارات المالية و/أو أي من موظفيها، بما في ذلك رئيس مجلس الإدارة و/أو المدير العام و/أو أي من أعضاء مجلس الإدارة، من أي مسؤولية قد ترتب في حال تبيّن عدم صحة أو دقة أو اكتمال أي من هذه المعلومات، وأقر بأنهم غير مسؤولين عن التحقق من صحتها أو دقتها. <br />
                            وفي حال رجوع أي طرف ثالث و/أو إقامة أي دعوى أو اتخاذ أي إجراء قانوني ضد الشركة و/أو أي من الأشخاص المذكورين أعلاه نتيجة تقديم معلومات غير صحيحة أو غير دقيقة أو مضللة، فإنني أتحمل كامل المسؤولية القانونية، وأتعهد بتعويض الشركة و/أو أي من الأشخاص المذكورين أعلاه عن أي أضرار أو خسائر أو التزامات قد تنشأ عن ذلك.
                          </span>
                        </div>
                        <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-gray-200">
                          <input
                            type="checkbox"
                            id="questionnaire-confirmed"
                            name="questionnaireConfirmed"
                            aria-label={t("firstLoginQuestionnaire.aria.questionnaireConfirm")}
                            checked={questionnaireConfirmed}
                            onChange={(e) => setQuestionnaireConfirmed(e.target.checked)}
                            className="mt-0.5 w-6 h-6 shrink-0 text-blue-600 rounded border-gray-400 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0"
                          />
                          <span className="text-base font-medium text-blue-600 leading-snug flex flex-wrap items-baseline gap-x-1">
                            <span dir="ltr" lang="en">I confirm the above</span>
                            <span className="text-blue-500/70" aria-hidden>|</span>
                            <span dir="rtl" lang="ar">أؤكد صحة ما سبق</span>
                          </span>
                        </label>
                      </div>
                    </div>

                  </div>
                </div>
              )}
            </form>
          </div>

          {/* Footer — Back / Continue (wizard) or Submit (declarations) */}
          <div className="flex-shrink-0 px-4 py-3 border-t border-gray-200 bg-white rounded-b-xl">
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={goToPreviousStep}
                disabled={isFirstStep}
                className="px-5 py-2.5 text-sm font-semibold rounded-lg border-0 bg-gray-200 text-gray-900 hover:bg-gray-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                {t("firstLoginQuestionnaire.back")}
              </button>
              {!isDeclarationStep ? (
                <button
                  type="button"
                  onClick={goToNextStep}
                  className="px-5 py-2.5 text-sm font-semibold rounded-lg border-0 bg-yellow-400 text-gray-900 hover:bg-yellow-500 transition-colors"
                >
                  {t("firstLoginQuestionnaire.continue")}
                </button>
              ) : (
                <button
                  type="submit"
                  form="questionnaire-form"
                  disabled={
                    isLoading ||
                    !allRequiredQuestionsAnswered ||
                    !declarationTradingAgreement ||
                    !declarationIndemnity ||
                    !declarationUpdateInfo ||
                    !declarationElectronicSignature ||
                    !questionnaireConfirmed
                  }
                  className="px-6 py-2.5 border-0 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold text-sm transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {isLoading && (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" aria-hidden />
                  )}
                  {isLoading ? t("firstLoginQuestionnaire.submitting") : t("firstLoginQuestionnaire.submitAssessment")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuestionaireFirstLogin;
