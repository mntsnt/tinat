export const FORM_SKIP_OPERATORS = [
  "EQUALS",
  "NOT_EQUALS",
  "CONTAINS",
  "GREATER_THAN",
  "LESS_THAN_OR_EQUAL",
] as const;

export type FormSkipOperator = (typeof FORM_SKIP_OPERATORS)[number];

export interface FormSkipRule {
  dependsOnOrder: number; // 0-based Question.order of a strictly earlier question
  operator: FormSkipOperator;
  value: string;
}

export interface EvaluableFormQuestion {
  id: string;
  order: number;
  type: string;
  relevant?: string | null;
}

const VALID_OPERATOR_SET = new Set<string>(FORM_SKIP_OPERATORS);

export const FORM_SKIP_OPERATOR_LABELS: Record<FormSkipOperator, string> = {
  EQUALS: "equals",
  NOT_EQUALS: "is not",
  CONTAINS: "contains",
  GREATER_THAN: "is greater than",
  LESS_THAN_OR_EQUAL: "is at most",
};

/**
 * Validates and normalizes a raw skip rule object for a question at `questionOrder`.
 * Strictly enforces `0 <= dependsOnOrder < questionOrder` so cycles cannot exist.
 */
export function normalizeFormSkipRule(
  raw: unknown,
  questionOrder: number
): FormSkipRule | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!Number.isInteger(questionOrder) || questionOrder <= 0) return null;

  const obj = raw as Record<string, unknown>;
  const depRaw =
    typeof obj.dependsOnOrder === "number"
      ? obj.dependsOnOrder
      : typeof obj.questionIndex === "number"
        ? obj.questionIndex
        : Number.NaN;

  if (!Number.isInteger(depRaw) || depRaw < 0 || depRaw >= questionOrder) {
    return null;
  }

  const rawOp = typeof obj.operator === "string" ? obj.operator.trim().toUpperCase() : "";
  if (!VALID_OPERATOR_SET.has(rawOp)) return null;

  const value =
    typeof obj.value === "string"
      ? obj.value.trim().slice(0, 200)
      : typeof obj.value === "number" && Number.isFinite(obj.value)
        ? String(obj.value)
        : typeof obj.value === "boolean"
          ? obj.value
            ? "Yes"
            : "No"
          : "";

  if (!value) return null;

  return {
    dependsOnOrder: depRaw,
    operator: rawOp as FormSkipOperator,
    value,
  };
}

/**
 * Serializes a skip rule into the existing `Question.relevant` String column.
 */
export function serializeFormSkipRule(
  raw: unknown,
  questionOrder: number
): string | null {
  const rule = normalizeFormSkipRule(raw, questionOrder);
  if (!rule) return null;
  return JSON.stringify({
    v: 1,
    dependsOnOrder: rule.dependsOnOrder,
    operator: rule.operator,
    value: rule.value,
  });
}

/**
 * Parses a Tinat Form skip rule stored in `Question.relevant`.
 * Returns null for empty strings, non-JSON XLSForm expressions, or invalid rules.
 */
export function parseFormSkipRule(
  relevant: string | null | undefined,
  questionOrder?: number
): FormSkipRule | null {
  if (!relevant || typeof relevant !== "string") return null;
  const trimmed = relevant.trim();
  if (!trimmed.startsWith("{")) return null;

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (parsed.v !== 1) return null;
    if (typeof questionOrder === "number") {
      return normalizeFormSkipRule(parsed, questionOrder);
    }
    const dep = parsed.dependsOnOrder;
    if (typeof dep !== "number" || !Number.isInteger(dep) || dep < 0) return null;
    return normalizeFormSkipRule(parsed, dep + 1);
  } catch {
    return null;
  }
}

function isEmptyAnswer(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Evaluates a single skip rule against a respondent's answer to the referenced question.
 */
export function evaluateFormSkipRule(
  rule: FormSkipRule,
  answerValue: unknown
): boolean {
  const target = rule.value.trim().toLowerCase();

  if (isEmptyAnswer(answerValue)) {
    // An unanswered parent question never reveals a conditional follow-up.
    return false;
  }

  const normalizedList: string[] = Array.isArray(answerValue)
    ? answerValue.map((item) => String(item).trim().toLowerCase()).filter(Boolean)
    : [];
  const normalizedScalar = Array.isArray(answerValue)
    ? normalizedList.join(", ")
    : typeof answerValue === "boolean"
      ? answerValue
        ? "yes"
        : "no"
      : String(answerValue).trim().toLowerCase();

  switch (rule.operator) {
    case "EQUALS":
      if (Array.isArray(answerValue)) {
        return normalizedList.includes(target);
      }
      return normalizedScalar === target;

    case "NOT_EQUALS":
      if (Array.isArray(answerValue)) {
        return !normalizedList.includes(target);
      }
      return normalizedScalar !== target;

    case "CONTAINS":
      if (Array.isArray(answerValue)) {
        return normalizedList.some((item) => item.includes(target));
      }
      return normalizedScalar.includes(target);

    case "GREATER_THAN": {
      const a = Number(normalizedScalar);
      const b = Number(target);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      return a > b;
    }

    case "LESS_THAN_OR_EQUAL": {
      const a = Number(normalizedScalar);
      const b = Number(target);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      return a <= b;
    }

    default:
      return false;
  }
}

/**
 * Returns the subset of ordered form questions visible for the given answers.
 * Handles chained conditions (e.g., Q1 -> Q2 -> Q3): if Q2 is hidden, Q3 is hidden too.
 */
export function getVisibleFormQuestions<T extends EvaluableFormQuestion>(
  questions: T[],
  answers: Record<string, unknown>
): T[] {
  const ordered = [...questions].sort((a, b) => a.order - b.order);
  const byOrder = new Map<number, T>();
  const visibleIds = new Set<string>();
  const visible: T[] = [];

  for (const q of ordered) {
    byOrder.set(q.order, q);
    const rule = parseFormSkipRule(q.relevant, q.order);
    if (!rule) {
      visibleIds.add(q.id);
      visible.push(q);
      continue;
    }

    const parent = byOrder.get(rule.dependsOnOrder);
    if (!parent || !visibleIds.has(parent.id)) {
      continue;
    }

    if (evaluateFormSkipRule(rule, answers[parent.id])) {
      visibleIds.add(q.id);
      visible.push(q);
    }
  }

  return visible;
}

/**
 * Formats a concise human-readable summary like `Show if Q2 equals "Yes"`.
 */
export function formatSkipRuleSummary(rule: FormSkipRule): string {
  return `Show if Q${rule.dependsOnOrder + 1} ${FORM_SKIP_OPERATOR_LABELS[rule.operator]} "${rule.value}"`;
}
