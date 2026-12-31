import { summarizeNumeric } from "../biostatistics";
import {
  formatSkipRuleSummary,
  getVisibleFormQuestions,
  parseFormSkipRule,
} from "../forms/skipLogic";

export interface AuditQuestionInput {
  id: string;
  order: number;
  text: string;
  type: string;
  required: boolean;
  relevant?: string | null;
  options?: Array<{ text: string }>;
}

export interface AuditResponseInput {
  id: string;
  answers: Array<{
    questionId: string;
    textValue: string | null;
    numberValue: number | null;
  }>;
}

export interface AuditStudyInput {
  title: string;
  questions: AuditQuestionInput[];
  responses: AuditResponseInput[];
}

export interface DataQualityFinding {
  category: "missingness" | "wording" | "distribution" | "skip_logic";
  severity: "info" | "warning" | "high";
  questionRef: string;
  message: string;
}

export interface DataQualityAuditResult {
  findings: DataQualityFinding[];
  flagCount: number;
  contextBlock: string;
}

const LEADING_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(don't|do not|wouldn't|shouldn't|isn't)\s+you\s+(agree|think|believe)\b/i, reason: "Leading phrasing nudging agreement" },
  { pattern: /\b(clearly|obviously|surely|of course|everyone knows)\b/i, reason: "Loaded/presumptive word" },
  { pattern: /\b(always|never)\b/i, reason: "Absolute qualifier can bias responses" },
  { pattern: /\bhow (much|satisfied|happy) (do|are) you\b.*\b(amazing|great|excellent|terrible|bad)\b/i, reason: "Emotionally loaded descriptor" },
];

const DOUBLE_BARRELED_PATTERN =
  /\b(satisfied|happy|easy|comfortable|likely|often|aware|support|agree|use|access|experience|feel|think)\b[^?.]{2,40}\band\b[^?.]{2,40}\b(satisfied|happy|easy|comfortable|likely|often|aware|support|agree|use|access|experience|feel|think|recommend|reliable|affordable|accessible|safe|effective|helpful)\b/i;

function computeSkewness(values: number[]): number {
  const n = values.length;
  if (n < 5) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1);
  const sd = Math.sqrt(variance);
  if (sd === 0) return 0;
  const m3 = values.reduce((s, v) => s + ((v - mean) / sd) ** 3, 0);
  return (n / ((n - 1) * (n - 2))) * m3;
}

function isEmptyAnswer(
  ans: { textValue: string | null; numberValue: number | null } | undefined
): boolean {
  if (!ans) return true;
  if (typeof ans.numberValue === "number" && Number.isFinite(ans.numberValue)) return false;
  return !ans.textValue || ans.textValue.trim() === "";
}

/**
 * Deterministic Data Quality, Wording Bias, Skewness, and Skip-Logic Auditor.
 */
export function runDataQualityAudit(study: AuditStudyInput): DataQualityAuditResult {
  const ordered = [...study.questions].sort((a, b) => a.order - b.order);
  const findings: DataQualityFinding[] = [];
  const totalResponses = study.responses.length;

  // Build per-response answer map and visible question set (respecting skip logic!)
  const visibleCounts = new Map<string, number>();
  const answeredCounts = new Map<string, number>();
  const numericValues = new Map<string, number[]>();

  for (const q of ordered) {
    visibleCounts.set(q.id, 0);
    answeredCounts.set(q.id, 0);
    numericValues.set(q.id, []);
  }

  for (const resp of study.responses) {
    const rawMap: Record<string, unknown> = {};
    const ansMap = new Map<string, { textValue: string | null; numberValue: number | null }>();
    for (const ans of resp.answers) {
      ansMap.set(ans.questionId, { textValue: ans.textValue, numberValue: ans.numberValue });
      if (typeof ans.numberValue === "number" && Number.isFinite(ans.numberValue)) {
        rawMap[ans.questionId] = ans.numberValue;
      } else if (ans.textValue) {
        rawMap[ans.questionId] = ans.textValue;
      }
    }

    const visibleSet = new Set(getVisibleFormQuestions(ordered, rawMap).map((q) => q.id));

    for (const q of ordered) {
      if (!visibleSet.has(q.id)) continue;
      visibleCounts.set(q.id, (visibleCounts.get(q.id) || 0) + 1);
      const ans = ansMap.get(q.id);
      if (!isEmptyAnswer(ans)) {
        answeredCounts.set(q.id, (answeredCounts.get(q.id) || 0) + 1);
        if (q.type === "NUMBER" || q.type === "LINEAR_SCALE") {
          const num =
            typeof ans?.numberValue === "number" && Number.isFinite(ans.numberValue)
              ? ans.numberValue
              : ans?.textValue
                ? Number(ans.textValue)
                : Number.NaN;
          if (Number.isFinite(num)) {
            numericValues.get(q.id)?.push(num);
          }
        }
      }
    }
  }

  for (const q of ordered) {
    const qRef = `Q${q.order + 1}`;
    const stem = q.text.trim();

    // 1. Wording & bias checks
    for (const { pattern, reason } of LEADING_PATTERNS) {
      if (pattern.test(stem)) {
        findings.push({
          category: "wording",
          severity: "warning",
          questionRef: qRef,
          message: `${reason}: "${stem.slice(0, 72)}"`,
        });
        break;
      }
    }

    if (DOUBLE_BARRELED_PATTERN.test(stem)) {
      findings.push({
        category: "wording",
        severity: "warning",
        questionRef: qRef,
        message: `Possible double-barreled question (asks two ideas at once): "${stem.slice(0, 72)}"`,
      });
    }

    if (stem.length > 180) {
      findings.push({
        category: "wording",
        severity: "info",
        questionRef: qRef,
        message: `Long question stem (${stem.length} chars) — consider shortening to reduce respondent fatigue.`,
      });
    }

    if (
      ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"].includes(q.type) &&
      Array.isArray(q.options) &&
      q.options.length === 1
    ) {
      findings.push({
        category: "wording",
        severity: "high",
        questionRef: qRef,
        message: `Only 1 answer option defined — add mutually exclusive choices.`,
      });
    }

    // 2. Skip-logic coverage audit
    const skipRule = parseFormSkipRule(q.relevant, q.order);
    if (skipRule && totalResponses > 0) {
      const shownCount = visibleCounts.get(q.id) || 0;
      if (shownCount === 0) {
        findings.push({
          category: "skip_logic",
          severity: "warning",
          questionRef: qRef,
          message: `Branch "${formatSkipRuleSummary(skipRule)}" has 0 triggered responses out of ${totalResponses}.`,
        });
      } else if (shownCount < 5) {
        findings.push({
          category: "skip_logic",
          severity: "info",
          questionRef: qRef,
          message: `Low-response branch (${shownCount}/${totalResponses} shown) for "${formatSkipRuleSummary(skipRule)}" — subgroup analysis will be underpowered.`,
        });
      }
    }

    // 3. Missingness audit (only counting respondents who were actually shown this question!)
    const eligible = visibleCounts.get(q.id) || 0;
    const answered = answeredCounts.get(q.id) || 0;
    if (eligible >= 3) {
      const missing = eligible - answered;
      const missingPct = (missing / eligible) * 100;
      if (missingPct >= 30) {
        findings.push({
          category: "missingness",
          severity: "high",
          questionRef: qRef,
          message: `High missingness: ${missing}/${eligible} eligible respondents (${missingPct.toFixed(1)}%) skipped this item.`,
        });
      } else if (missingPct >= 15) {
        findings.push({
          category: "missingness",
          severity: "warning",
          questionRef: qRef,
          message: `Moderate missingness: ${missing}/${eligible} eligible respondents (${missingPct.toFixed(1)}%) left this blank.`,
        });
      }
    }

    // 4. Numeric skewness, outliers, and constant fields
    const vals = numericValues.get(q.id) || [];
    if (vals.length >= 5) {
      const summary = summarizeNumeric(vals);
      if (summary.sd === 0) {
        findings.push({
          category: "distribution",
          severity: "warning",
          questionRef: qRef,
          message: `Zero variance (every answer is ${summary.mean}) — cannot be used in regression or group tests.`,
        });
      } else {
        const skew = computeSkewness(vals);
        const lowerFence = summary.q1 - 1.5 * summary.iqr;
        const upperFence = summary.q3 + 1.5 * summary.iqr;
        const outliers = vals.filter((v) => v < lowerFence || v > upperFence);

        if (Math.abs(skew) >= 1.0) {
          findings.push({
            category: "distribution",
            severity: "warning",
            questionRef: qRef,
            message: `Skewed numeric field (skewness = ${skew.toFixed(2)}, M = ${summary.mean.toFixed(2)}, Mdn = ${summary.median.toFixed(2)}) — prefer median (IQR) and non-parametric tests (Mann-Whitney / Kruskal-Wallis).`,
          });
        }

        if (outliers.length > 0) {
          findings.push({
            category: "distribution",
            severity: "info",
            questionRef: qRef,
            message: `${outliers.length} potential IQR outlier${outliers.length === 1 ? "" : "s"} detected (range ${summary.min}–${summary.max}, IQR ${summary.q1.toFixed(2)}–${summary.q3.toFixed(2)}). Check for data-entry typos before exporting to SPSS/R/Stata.`,
          });
        }
      }
    }
  }

  const lines = [
    `DETERMINISTIC DATA QUALITY & BIAS AUDIT (${totalResponses} responses, ${ordered.length} questions):`,
    findings.length === 0
      ? "No missingness, wording bias, skewness, outlier, or unused skip-logic flags were detected."
      : "Cite these exact computed flags when advising the researcher on cleaning, wording improvements, or statistical test choices:",
    ...findings.map((f) => `- [${f.severity.toUpperCase()} · ${f.category}] ${f.questionRef}: ${f.message}`),
  ];

  return {
    findings,
    flagCount: findings.length,
    contextBlock: lines.join("\n"),
  };
}

export function shouldRunDataQualityAudit(content: string): boolean {
  return /\b(audit|quality|bias|missing|missingness|skew|skewed|outlier|leading|double[- ]barreled|wording|skip[- ]logic|branch|clean|cleaning|spss|stata|export|before exporting|validate|check my)\b/i.test(
    content
  );
}
