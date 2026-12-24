export type LocalizedText = Partial<Record<"en" | "am" | "om" | "ti" | "so", string>> & { default?: string };

export type FieldConstraint = {
  expression: string;
  severity: "hard" | "soft";
  messages?: LocalizedText;
};

export type FieldQuestionSchema = {
  id: string;
  name: string;
  type:
    | "text"
    | "integer"
    | "decimal"
    | "date"
    | "geopoint"
    | "cascading_select"
    | "select_one"
    | "select_multiple"
    | "repeat_group"
    | "note";
  label?: LocalizedText;
  relevant?: string;
  constraint?: FieldConstraint;
  required?: boolean;
  accuracyThreshold?: number;
  options?: Array<{ name: string; label?: LocalizedText; parentValue?: string }>;
  children?: FieldQuestionSchema[];
};

export type FieldFormSchema = {
  id: string;
  title: LocalizedText;
  revision: number | string;
  languages: string[];
  questions: FieldQuestionSchema[];
};

export type FieldAnswers = Record<string, unknown>;

const UNSAFE_EXPRESSION = /[`;{}]|import|require|process|constructor|prototype|\b(window|document|globalThis)\b/i;

function normalizeExpression(expression: string): string {
  return expression
    .trim()
    .replace(/\$\{([^}]+)\}/g, (_match, name: string) => `ctx["${name.trim()}"]`)
    .replace(/\bselected\(\s*ctx\["([^"]+)"]\s*,\s*['"]([^'"]+)['"]\s*\)/g, (_match, name: string, value: string) =>
      `(Array.isArray(ctx["${name}"]) ? ctx["${name}"].includes("${value}") : ctx["${name}"] === "${value}")`
    )
    .replace(/\band\b/gi, "&&")
    .replace(/\bor\b/gi, "||")
    .replace(/\bnot\b/gi, "!");
}

export function evaluateFieldExpression(expression: string, answers: FieldAnswers): boolean {
  if (!expression.trim()) return true;
  if (UNSAFE_EXPRESSION.test(expression)) return false;
  const normalized = normalizeExpression(expression);
  if (!/^[\w\s"'[\].(),!&|=<>:+\-*/?]*$/.test(normalized)) return false;

  try {
    const ctx = answers;
    const evaluator = new Function("ctx", `"use strict"; const result = (${normalized}); return Boolean(result);`);
    return evaluator(ctx) === true;
  } catch {
    return false;
  }
}

export function validateFieldConstraint(
  expression: string,
  answers: FieldAnswers,
  expectedValue: unknown
): boolean {
  const combined = expression
    .replace(/\bthis\b/g, String(expectedValue))
    .replace(/\$\{\w+\}/g, (match) => {
      const name = match.slice(2, -1);
      return JSON.stringify(answers[name] ?? null);
    });
  return evaluateFieldExpression(combined, answers);
}

export function getLocalizedText(text: LocalizedText | undefined, language: string): string {
  if (!text) return "";
  return text[language as keyof LocalizedText] || text.default || text.en || "";
}

export function shouldShowQuestion(question: FieldQuestionSchema, answers: FieldAnswers): boolean {
  return !question.relevant || evaluateFieldExpression(question.relevant, answers);
}
