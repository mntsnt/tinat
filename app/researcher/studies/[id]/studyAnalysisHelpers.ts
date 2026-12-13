export interface QuestionOptionData {
  id: string;
  text: string;
  value?: string;
  order: number;
}

export interface QuestionData {
  id: string;
  text: string;
  type: string;
  order: number;
  required?: boolean;
  options?: QuestionOptionData[];
  rows?: Array<{ id: string; text: string; value?: string; order: number }>;
  scaleMin?: number | null;
  scaleMax?: number | null;
  scaleMinLabel?: string | null;
  scaleMaxLabel?: string | null;
}

export interface AnswerData {
  questionId: string;
  textValue?: string | null;
  numberValue?: number | null;
  selectedOptions?: string[];
  matrixAnswers?: unknown;
}

export interface ResponseItem {
  id: string;
  respondentCode?: string;
  collectionMethod?: string;
  submittedAt: string | Date;
  answers: AnswerData[];
}

export type RecodeRule =
  | {
      id: string;
      name: string;
      sourceQuestionId: string;
      kind: "numeric_bins";
      bins: Array<{ label: string; min: number | null; max: number | null }>;
    }
  | {
      id: string;
      name: string;
      sourceQuestionId: string;
      kind: "category_map";
      mapping: Record<string, string>;
      fallbackLabel: string;
    };

export type FilterOperator =
  | "equals"
  | "not_equals"
  | "gte"
  | "lte"
  | "contains"
  | "is_present"
  | "is_missing";

export interface CohortFilterRule {
  id: string;
  questionId: string;
  operator: FilterOperator;
  value: string;
}

export interface AnalysisVariable {
  id: string;
  code: string;
  label: string;
  kind: "categorical" | "numeric" | "text" | "multichoice";
  categories?: string[];
  isRecoded?: boolean;
  sourceQuestion?: QuestionData;
  recodeRule?: RecodeRule;
}

export interface ResponseQualityAudit {
  flaggedIds: Set<string>;
  missingRequiredIds: Set<string>;
  duplicateSignatureIds: Set<string>;
  outlierResponseIds: Set<string>;
  reasonsByResponseId: Map<string, string[]>;
  outlierCountsByQuestion: Map<string, number>;
}

/** Resolves a question option stored value/text to its canonical display text */
export function normalizeOptionText(question: QuestionData | undefined, raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!question) return trimmed;
  const matched = question.options?.find((o) => o.text === trimmed || o.value === trimmed);
  if (matched) return matched.text;
  if (question.type === "YES_NO") {
    if (trimmed.toLowerCase() === "yes") return "Yes";
    if (trimmed.toLowerCase() === "no") return "No";
  }
  return trimmed;
}

export function extractNumericValue(ans: AnswerData | undefined): number | null {
  if (!ans) return null;
  if (typeof ans.numberValue === "number" && Number.isFinite(ans.numberValue)) {
    return ans.numberValue;
  }
  if (ans.textValue && ans.textValue.trim() !== "") {
    const parsed = Number(ans.textValue.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function extractMultiChoiceValues(ans: AnswerData | undefined, question: QuestionData | undefined): string[] {
  if (!ans) return [];
  let list: string[] = [];
  if (Array.isArray(ans.selectedOptions)) {
    list = ans.selectedOptions;
  } else if (ans.textValue) {
    try {
      const parsed = JSON.parse(ans.textValue);
      if (Array.isArray(parsed)) list = parsed.map(String);
      else list = [ans.textValue];
    } catch {
      list = ans.textValue.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return list
    .map((item) => normalizeOptionText(question, item))
    .filter((v): v is string => Boolean(v));
}

export function getQuestionCategories(q: QuestionData): string[] {
  if (q.options && q.options.length > 0) return q.options.map((o) => o.text);
  if (q.type === "YES_NO") return ["Yes", "No"];
  return [];
}

export function isCategoricalQuestion(q: QuestionData): boolean {
  return (
    q.type === "SINGLE_CHOICE" ||
    q.type === "YES_NO" ||
    q.type === "DROPDOWN" ||
    (q.type !== "MULTIPLE_CHOICE" && Boolean(q.options && q.options.length > 0))
  );
}

export function isNumericQuestion(q: QuestionData): boolean {
  return q.type === "NUMBER" || q.type === "LINEAR_SCALE";
}

export function buildAnalysisVariables(
  questions: QuestionData[],
  recodes: RecodeRule[]
): AnalysisVariable[] {
  const baseVars: AnalysisVariable[] = questions.map((q, idx) => {
    const kind: AnalysisVariable["kind"] = isNumericQuestion(q)
      ? "numeric"
      : q.type === "MULTIPLE_CHOICE"
      ? "multichoice"
      : isCategoricalQuestion(q)
      ? "categorical"
      : "text";

    return {
      id: q.id,
      code: `Q${idx + 1}`,
      label: q.text,
      kind,
      categories: kind === "categorical" || kind === "multichoice" ? getQuestionCategories(q) : undefined,
      sourceQuestion: q,
    };
  });

  const recodedVars: AnalysisVariable[] = recodes.map((rule, idx) => {
    const categories =
      rule.kind === "numeric_bins"
        ? rule.bins.map((b) => b.label)
        : Array.from(
            new Set([
              ...Object.values(rule.mapping).filter(Boolean),
              ...(rule.fallbackLabel ? [rule.fallbackLabel] : []),
            ])
          );
    return {
      id: rule.id,
      code: `R${idx + 1}`,
      label: rule.name,
      kind: "categorical",
      categories,
      isRecoded: true,
      recodeRule: rule,
    };
  });

  return [...baseVars, ...recodedVars];
}

export function resolveVariableCategoricalValue(
  response: ResponseItem,
  variable: AnalysisVariable,
  questions: QuestionData[]
): string | null {
  if (variable.isRecoded && variable.recodeRule) {
    const rule = variable.recodeRule;
    const srcQ = questions.find((q) => q.id === rule.sourceQuestionId);
    const ans = response.answers.find((a) => a.questionId === rule.sourceQuestionId);
    if (!ans) return null;

    if (rule.kind === "numeric_bins") {
      const num = extractNumericValue(ans);
      if (num === null) return null;
      const bin = rule.bins.find((b) => {
        const minOk = b.min === null || num >= b.min;
        const maxOk = b.max === null || num < b.max;
        return minOk && maxOk;
      });
      return bin ? bin.label : null;
    }

    const rawCat = normalizeOptionText(srcQ, ans.textValue);
    if (!rawCat) return null;
    return rule.mapping[rawCat] || rule.fallbackLabel || rawCat;
  }

  const q = variable.sourceQuestion || questions.find((item) => item.id === variable.id);
  const ans = response.answers.find((a) => a.questionId === variable.id);
  return normalizeOptionText(q, ans?.textValue);
}

export function resolveVariableNumericValue(
  response: ResponseItem,
  variable: AnalysisVariable
): number | null {
  if (variable.isRecoded) return null;
  const ans = response.answers.find((a) => a.questionId === variable.id);
  return extractNumericValue(ans);
}

export function evaluateFilterRule(
  response: ResponseItem,
  rule: CohortFilterRule,
  questions: QuestionData[]
): boolean {
  const q = questions.find((item) => item.id === rule.questionId);
  if (!q) return true;
  const ans = response.answers.find((a) => a.questionId === rule.questionId);
  const normText = normalizeOptionText(q, ans?.textValue);
  const numVal = extractNumericValue(ans);
  const hasValue =
    Boolean(normText) ||
    numVal !== null ||
    extractMultiChoiceValues(ans, q).length > 0;

  switch (rule.operator) {
    case "is_present":
      return hasValue;
    case "is_missing":
      return !hasValue;
    case "equals": {
      if (!rule.value) return true;
      if (q.type === "MULTIPLE_CHOICE") {
        return extractMultiChoiceValues(ans, q).includes(rule.value);
      }
      if (normText !== null) return normText === rule.value;
      if (numVal !== null) return String(numVal) === rule.value.trim();
      return false;
    }
    case "not_equals": {
      if (!rule.value) return true;
      if (q.type === "MULTIPLE_CHOICE") {
        return !extractMultiChoiceValues(ans, q).includes(rule.value);
      }
      if (normText !== null) return normText !== rule.value;
      if (numVal !== null) return String(numVal) !== rule.value.trim();
      return true;
    }
    case "gte": {
      const target = Number(rule.value);
      if (!Number.isFinite(target) || numVal === null) return false;
      return numVal >= target;
    }
    case "lte": {
      const target = Number(rule.value);
      if (!Number.isFinite(target) || numVal === null) return false;
      return numVal <= target;
    }
    case "contains": {
      if (!rule.value) return true;
      return (normText || "").toLowerCase().includes(rule.value.trim().toLowerCase());
    }
    default:
      return true;
  }
}

export function auditResponseQuality(
  questions: QuestionData[],
  responses: ResponseItem[]
): ResponseQualityAudit {
  const flaggedIds = new Set<string>();
  const missingRequiredIds = new Set<string>();
  const duplicateSignatureIds = new Set<string>();
  const outlierResponseIds = new Set<string>();
  const reasonsByResponseId = new Map<string, string[]>();
  const outlierCountsByQuestion = new Map<string, number>();

  const addReason = (respId: string, reason: string) => {
    flaggedIds.add(respId);
    const prev = reasonsByResponseId.get(respId) || [];
    if (!prev.includes(reason)) {
      reasonsByResponseId.set(respId, [...prev, reason]);
    }
  };

  // 1. Missing required questions
  const requiredQuestions = questions.filter((q) => q.required !== false);
  responses.forEach((resp) => {
    let missingCount = 0;
    requiredQuestions.forEach((q) => {
      const ans = resp.answers.find((a) => a.questionId === q.id);
      const hasVal =
        Boolean(ans?.textValue?.trim()) ||
        (typeof ans?.numberValue === "number" && Number.isFinite(ans.numberValue)) ||
        (Array.isArray(ans?.selectedOptions) && ans.selectedOptions.length > 0);
      if (!hasVal) missingCount++;
    });
    if (missingCount > 0) {
      missingRequiredIds.add(resp.id);
      addReason(resp.id, `${missingCount} missing required item(s)`);
    }
  });

  // 2. Duplicate answer signatures (when >= 3 questions answered)
  const signatureCounts = new Map<string, string[]>();
  responses.forEach((resp) => {
    if (questions.length < 3 || resp.answers.length < 2) return;
    const sig = questions
      .map((q) => {
        const a = resp.answers.find((ans) => ans.questionId === q.id);
        return `${q.id}:${a?.textValue ?? ""}:${a?.numberValue ?? ""}`;
      })
      .join("|");
    const ids = signatureCounts.get(sig) || [];
    ids.push(resp.id);
    signatureCounts.set(sig, ids);
  });
  signatureCounts.forEach((ids) => {
    if (ids.length > 1) {
      ids.slice(1).forEach((id) => {
        duplicateSignatureIds.add(id);
        addReason(id, "Duplicate answer pattern");
      });
    }
  });

  // 3. IQR numeric outliers on continuous NUMBER questions
  questions
    .filter((q) => q.type === "NUMBER")
    .forEach((q) => {
      const pairs = responses
        .map((r) => ({ id: r.id, val: extractNumericValue(r.answers.find((a) => a.questionId === q.id)) }))
        .filter((item): item is { id: string; val: number } => item.val !== null);
      if (pairs.length < 6) return;
      const sorted = pairs.map((p) => p.val).sort((a, b) => a - b);
      const q1 = sorted[Math.floor((sorted.length - 1) * 0.25)];
      const q3 = sorted[Math.floor((sorted.length - 1) * 0.75)];
      const iqr = q3 - q1;
      if (iqr <= 0) return;
      const lo = q1 - 1.5 * iqr;
      const hi = q3 + 1.5 * iqr;
      let count = 0;
      pairs.forEach((p) => {
        if (p.val < lo || p.val > hi) {
          count++;
          outlierResponseIds.add(p.id);
          addReason(p.id, `Outlier on "${q.text.slice(0, 28)}" (${p.val})`);
        }
      });
      if (count > 0) outlierCountsByQuestion.set(q.id, count);
    });

  return {
    flaggedIds,
    missingRequiredIds,
    duplicateSignatureIds,
    outlierResponseIds,
    reasonsByResponseId,
    outlierCountsByQuestion,
  };
}
