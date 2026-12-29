import { bin, deviation, quantileSorted } from "d3-array";
import {
  chiSquarePValue,
  fisherExact2x2,
  kruskalWallisTest,
  oneWayAnova,
  summarizeNumeric,
  tCritical95,
  welchTTest,
  type GroupTestResult,
} from "@/lib/biostatistics";
import type {
  BoxSummaryItem,
  D3PreparedFigure,
  ErrorBarItem,
  ViolinSummaryItem,
} from "@/lib/d3FigureData";
import {
  normalizeOptionText,
  type AnswerData,
  type QuestionData,
} from "@/app/researcher/studies/[id]/studyAnalysisHelpers";

export interface NormalizedQuestionResponse {
  id: string;
  respondentCode: string;
  collectionMethod: string;
  reviewStatus?: string | null;
  collectorName?: string | null;
  isGuest?: boolean;
  submittedAt: string;
  answers: AnswerData[];
}

export interface AnalyzedOptionRow {
  label: string;
  value: string;
  count: number;
  validPct: number;
  totalPct: number;
  cumulativePct: number;
  ci95LowPct: number;
  ci95HighPct: number;
}

export interface AnalyzedGridRow {
  rowId: string;
  rowText: string;
  rowValue: string;
  answeredCount: number;
  modeLabel: string | null;
  cells: Array<{
    optionText: string;
    optionValue: string;
    count: number;
    rowPct: number;
    totalPct: number;
  }>;
}

export interface NumericDeepStats {
  n: number;
  sum: number;
  mean: number;
  sd: number;
  variance: number;
  se: number;
  ci95Low: number;
  ci95High: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
  range: number;
  cvPct: number | null;
  skewness: number | null;
  percentiles: {
    p5: number;
    p10: number;
    p25: number;
    p50: number;
    p75: number;
    p90: number;
    p95: number;
  };
  lowFence: number;
  highFence: number;
  outliers: number[];
  discreteCounts: Array<{ value: number; count: number; pct: number }>;
}

export interface MultiChoiceCombination {
  labels: string[];
  labelText: string;
  count: number;
  pct: number;
}

export interface TextWordStat {
  word: string;
  count: number;
}

export interface TextDeepStats {
  nonEmptyCount: number;
  avgWords: number;
  minWords: number;
  maxWords: number;
  avgChars: number;
  topKeywords: TextWordStat[];
  fileExtensions: Array<{ ext: string; count: number }>;
  earliestDate: string | null;
  latestDate: string | null;
  hourBuckets: Array<{ label: string; count: number }>;
}

export interface QuestionEntryRow {
  responseId: string;
  respondentCode: string;
  collectionMethod: string;
  reviewStatus: string | null;
  collectorName: string | null;
  submittedAt: string;
  displayValue: string;
  numericValue: number | null;
  categories: string[];
  isMissing: boolean;
  isPreferNot: boolean;
}

export interface TimelineBucket {
  date: string;
  count: number;
  numericMean: number | null;
}

export interface QuestionAnalysisResult {
  question: QuestionData;
  kind: "numeric" | "categorical" | "multichoice" | "grid" | "text";
  totalResponses: number;
  answeredCount: number;
  missingCount: number;
  preferNotCount: number;
  responseRatePct: number;
  missingRatePct: number;
  uniqueCount: number;
  collectionBreakdown: Array<{ method: string; label: string; count: number; pct: number }>;
  reviewBreakdown: Array<{ status: string; count: number; pct: number }>;
  timeline: TimelineBucket[];
  numeric: NumericDeepStats | null;
  rawNumbers: number[];
  categorical: {
    totalSelections: number;
    modeLabels: string[];
    shannonEntropy: number | null;
    evenness: number | null;
    simpsonDiversity: number | null;
    rows: AnalyzedOptionRow[];
    avgSelectionsPerRespondent: number | null;
    combinations: MultiChoiceCombination[];
    coOccurrences: Array<{ a: string; b: string; count: number }>;
  } | null;
  grid: AnalyzedGridRow[] | null;
  textStats: TextDeepStats | null;
  entries: QuestionEntryRow[];
}

export type QuestionChartMode =
  | "bar"
  | "pie"
  | "hist"
  | "box"
  | "violin"
  | "ci_errorbar"
  | "timeline"
  | "grouped_bar"
  | "heatmap";

export interface QuestionStratificationResult {
  groupingQuestion: QuestionData;
  mode: "numeric_by_group" | "categorical_crosstab";
  numericTest?: GroupTestResult | null;
  numericGroups?: Array<{
    group: string;
    n: number;
    mean: number;
    sd: number;
    se: number;
    ciLow: number;
    ciHigh: number;
    median: number;
    q1: number;
    q3: number;
    iqr: number;
    min: number;
    max: number;
    values: number[];
  }>;
  crosstab?: {
    targetCategories: string[];
    groupCategories: string[];
    counts: Record<string, Record<string, number>>;
    rowTotals: Record<string, number>;
    colTotals: Record<string, number>;
    grandTotal: number;
    chiSquare: number | null;
    df: number | null;
    pValue: number | null;
    cramersV: number | null;
    lowExpectedWarning: boolean;
    testUsed: string;
  };
}

const MISSING_MARKERS = new Set([
  "PREFER_NOT_TO_ANSWER",
  "__PREFER_NOT_TO_ANSWER__",
]);

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "have", "has", "had",
  "are", "was", "were", "will", "would", "could", "should", "can", "not",
  "but", "you", "your", "they", "their", "them", "she", "her", "him", "his",
  "its", "our", "out", "about", "into", "over", "after", "before", "because",
  "when", "where", "which", "what", "who", "how", "why", "all", "any", "each",
  "more", "most", "some", "such", "very", "just", "than", "then", "also",
  "too", "only", "been", "being", "did", "does", "doing", "done", "there",
  "here", "other", "none", "yes", "prefer", "answer",
]);

export function wilsonConfidenceInterval(
  count: number,
  total: number,
  z = 1.959964
): { lowPct: number; highPct: number } {
  if (total <= 0 || count < 0) return { lowPct: 0, highPct: 0 };
  const p = count / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const radius =
    (z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total))) / denom;
  return {
    lowPct: Math.max(0, (center - radius) * 100),
    highPct: Math.min(100, (center + radius) * 100),
  };
}

export function normalizeFormResponses(
  rawResponses: Array<{
    id: string;
    respondentCode?: string;
    collectionMethod?: string;
    isGuest?: boolean;
    submittedAt: string | Date;
    answers: Record<string, { textValue: string | null; numberValue: number | null }>;
  }>
): NormalizedQuestionResponse[] {
  return rawResponses.map((r) => ({
    id: r.id,
    respondentCode: r.respondentCode || r.id,
    collectionMethod: r.collectionMethod || "SELF",
    isGuest: r.isGuest,
    submittedAt:
      r.submittedAt instanceof Date
        ? r.submittedAt.toISOString()
        : String(r.submittedAt || ""),
    answers: Object.entries(r.answers || {}).map(([questionId, val]) => ({
      questionId,
      textValue: val?.textValue ?? null,
      numberValue: val?.numberValue ?? null,
    })),
  }));
}

function classifyQuestionKind(
  q: QuestionData
): "numeric" | "categorical" | "multichoice" | "grid" | "text" {
  if (q.type === "NUMBER" || q.type === "LINEAR_SCALE") return "numeric";
  if (
    q.type === "MULTIPLE_CHOICE_GRID" ||
    q.type === "CHECKBOX_GRID"
  ) {
    return "grid";
  }
  if (q.type === "MULTIPLE_CHOICE") return "multichoice";
  if (
    q.type === "SINGLE_CHOICE" ||
    q.type === "DROPDOWN" ||
    q.type === "YES_NO" ||
    Boolean(q.options && q.options.length > 0)
  ) {
    return "categorical";
  }
  return "text";
}

function parseAnswerCategories(
  question: QuestionData,
  answer: AnswerData | undefined
): string[] {
  if (!answer) return [];
  if (Array.isArray(answer.selectedOptions) && answer.selectedOptions.length > 0) {
    return answer.selectedOptions
      .map((item) => normalizeOptionText(question, item))
      .filter((item): item is string => Boolean(item && !MISSING_MARKERS.has(item)));
  }

  const rawText = answer.textValue?.trim();
  if (!rawText || MISSING_MARKERS.has(rawText)) return [];

  if (question.type === "MULTIPLE_CHOICE") {
    let items: string[] = [];
    if (rawText.startsWith("[")) {
      try {
        const parsed = JSON.parse(rawText);
        if (Array.isArray(parsed)) items = parsed.map(String);
      } catch {
        items = [];
      }
    }
    if (items.length === 0) {
      // Handle comma-separated Tinat Form answers safely even if options contain text
      const optionLabels = (question.options || []).map((o) => o.text);
      if (optionLabels.length > 0 && rawText.includes(",")) {
        items = rawText.split(",").map((s) => s.trim()).filter(Boolean);
      } else {
        items = [rawText];
      }
    }
    return Array.from(
      new Set(
        items
          .map((item) => normalizeOptionText(question, item))
          .filter((item): item is string => Boolean(item && !MISSING_MARKERS.has(item)))
      )
    );
  }

  const norm = normalizeOptionText(question, rawText);
  return norm && !MISSING_MARKERS.has(norm) ? [norm] : [];
}

function extractNumericAnswer(answer: AnswerData | undefined): number | null {
  if (!answer) return null;
  if (typeof answer.numberValue === "number" && Number.isFinite(answer.numberValue)) {
    return answer.numberValue;
  }
  const text = answer.textValue?.trim();
  if (!text || MISSING_MARKERS.has(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseGridAnswer(answer: AnswerData | undefined): Record<string, unknown> | null {
  if (!answer) return null;
  const raw = answer.matrixAnswers ?? answer.textValue;
  if (!raw) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || MISSING_MARKERS.has(trimmed)) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
    return null;
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
}

function formatCollectionLabel(method: string, isGuest?: boolean): string {
  if (method === "FIELD_COLLECTED") return "Field Collected";
  if (isGuest === true) return "Guest Link";
  if (isGuest === false) return "Signed-in Link";
  return "Self-Submitted";
}

function buildNumericDeepStats(
  values: number[],
  question: QuestionData
): NumericDeepStats | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const summary = summarizeNumeric(sorted);
  const n = summary.n;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const variance = summary.sd * summary.sd;
  const se = n > 0 ? summary.sd / Math.sqrt(n) : 0;
  const tCrit = n > 1 ? tCritical95(n - 1) : 1.96;
  const ci95Low = summary.mean - tCrit * se;
  const ci95High = summary.mean + tCrit * se;
  const range = summary.max - summary.min;
  const cvPct =
    summary.mean !== 0 && n > 1
      ? (summary.sd / Math.abs(summary.mean)) * 100
      : null;

  let skewness: number | null = null;
  if (n >= 3 && summary.sd > 0) {
    const m3 =
      sorted.reduce((acc, v) => acc + Math.pow((v - summary.mean) / summary.sd, 3), 0);
    skewness = (n / ((n - 1) * (n - 2))) * m3;
  }

  const p = (q: number) => quantileSorted(sorted, q) ?? summary.median;
  const lowFence = summary.q1 - 1.5 * summary.iqr;
  const highFence = summary.q3 + 1.5 * summary.iqr;
  const outliers = sorted.filter((v) => v < lowFence || v > highFence);

  const countMap = new Map<number, number>();
  for (const v of sorted) {
    countMap.set(v, (countMap.get(v) ?? 0) + 1);
  }
  if (question.type === "LINEAR_SCALE") {
    const minScale = question.scaleMin ?? 1;
    const maxScale = question.scaleMax ?? 5;
    for (let v = minScale; v <= maxScale; v += 1) {
      if (!countMap.has(v)) countMap.set(v, 0);
    }
  }
  const discreteCounts = Array.from(countMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([value, count]) => ({
      value,
      count,
      pct: n > 0 ? (count / n) * 100 : 0,
    }));

  return {
    n,
    sum,
    mean: summary.mean,
    sd: summary.sd,
    variance,
    se,
    ci95Low,
    ci95High,
    median: summary.median,
    q1: summary.q1,
    q3: summary.q3,
    iqr: summary.iqr,
    min: summary.min,
    max: summary.max,
    range,
    cvPct,
    skewness,
    percentiles: {
      p5: p(0.05),
      p10: p(0.1),
      p25: summary.q1,
      p50: summary.median,
      p75: summary.q3,
      p90: p(0.9),
      p95: p(0.95),
    },
    lowFence,
    highFence,
    outliers,
    discreteCounts,
  };
}

function buildKernelDensity(
  values: number[]
): Array<{ value: number; density: number }> {
  const sorted = [...values].sort((a, b) => a - b);
  const minVal = sorted[0];
  const maxVal = sorted[sorted.length - 1];
  if (minVal === maxVal) {
    return [
      { value: minVal - 0.5, density: 0 },
      { value: minVal, density: 1 },
      { value: minVal + 0.5, density: 0 },
    ];
  }
  const sd = deviation(sorted) ?? (maxVal - minVal) / 4;
  const bandwidth = Math.max(
    (maxVal - minVal) * 0.08,
    1.06 * (sd || 1) * Math.pow(sorted.length, -0.2)
  );
  const steps = 28;
  const pad = bandwidth * 0.8;
  const start = minVal - pad;
  const end = maxVal + pad;
  const stepSize = (end - start) / steps;

  const rawCurve: Array<{ value: number; density: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = start + i * stepSize;
    let sum = 0;
    for (const v of sorted) {
      const u = (x - v) / bandwidth;
      if (Math.abs(u) <= 1) sum += 0.75 * (1 - u * u);
    }
    rawCurve.push({ value: x, density: sum / (sorted.length * bandwidth) });
  }
  const peak = Math.max(...rawCurve.map((pt) => pt.density), 1e-9);
  return rawCurve.map((pt) => ({ value: pt.value, density: pt.density / peak }));
}

function summarizeBoxItem(label: string, values: number[]): BoxSummaryItem | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const summary = summarizeNumeric(sorted);
  const lowFence = summary.q1 - 1.5 * summary.iqr;
  const highFence = summary.q3 + 1.5 * summary.iqr;
  const nonOutliers = sorted.filter((v) => v >= lowFence && v <= highFence);
  return {
    label,
    n: sorted.length,
    min: nonOutliers.length > 0 ? nonOutliers[0] : summary.min,
    q1: summary.q1,
    median: summary.median,
    q3: summary.q3,
    max: nonOutliers.length > 0 ? nonOutliers[nonOutliers.length - 1] : summary.max,
    mean: summary.mean,
    outliers: sorted.filter((v) => v < lowFence || v > highFence),
  };
}

export function analyzeSingleQuestion(
  question: QuestionData,
  responses: NormalizedQuestionResponse[]
): QuestionAnalysisResult {
  const kind = classifyQuestionKind(question);
  const totalResponses = responses.length;
  let answeredCount = 0;
  let missingCount = 0;
  let preferNotCount = 0;

  const uniqueValues = new Set<string>();
  const collectionMap = new Map<string, { label: string; count: number }>();
  const reviewMap = new Map<string, number>();
  const timelineMap = new Map<string, { count: number; nums: number[] }>();

  const rawNumbers: number[] = [];
  const optionCountMap = new Map<string, number>();
  const combinationMap = new Map<string, { labels: string[]; count: number }>();
  const coOccurrenceMap = new Map<string, { a: string; b: string; count: number }>();

  // Pre-seed defined options to keep order & include 0-count options
  const canonicalOptions: Array<{ label: string; value: string }> =
    question.type === "YES_NO"
      ? [
          { label: "Yes", value: "Yes" },
          { label: "No", value: "No" },
        ]
      : (question.options || []).map((o) => ({
          label: o.text,
          value: o.value || o.text,
        }));
  for (const opt of canonicalOptions) {
    optionCountMap.set(opt.label, 0);
  }

  const textEntries: string[] = [];
  const wordFreq = new Map<string, number>();
  const extFreq = new Map<string, number>();
  const dateValues: string[] = [];
  const hourMap = new Map<string, number>();
  const gridAnswersList: Array<{ parsed: Record<string, unknown> }> = [];
  const entries: QuestionEntryRow[] = [];

  for (const resp of responses) {
    const answer = resp.answers.find((a) => a.questionId === question.id);
    const rawText = answer?.textValue?.trim() ?? "";
    const isPreferNot = MISSING_MARKERS.has(rawText);

    const collLabel = formatCollectionLabel(resp.collectionMethod, resp.isGuest);
    const collKey = `${resp.collectionMethod}:${collLabel}`;
    const existingColl = collectionMap.get(collKey);
    if (existingColl) existingColl.count += 1;
    else collectionMap.set(collKey, { label: collLabel, count: 1 });

    if (resp.reviewStatus) {
      reviewMap.set(resp.reviewStatus, (reviewMap.get(resp.reviewStatus) ?? 0) + 1);
    }

    const dayKey = resp.submittedAt ? resp.submittedAt.slice(0, 10) : "Unknown";

    let isMissing = true;
    let displayValue = "—";
    let numericValue: number | null = null;
    let categories: string[] = [];

    if (isPreferNot) {
      preferNotCount += 1;
      missingCount += 1;
      displayValue = "Prefer not to answer";
    } else if (kind === "numeric") {
      const num = extractNumericAnswer(answer);
      if (num !== null) {
        isMissing = false;
        answeredCount += 1;
        numericValue = num;
        rawNumbers.push(num);
        displayValue = String(num);
        uniqueValues.add(displayValue);
      } else {
        missingCount += 1;
      }
    } else if (kind === "categorical" || kind === "multichoice") {
      categories = parseAnswerCategories(question, answer);
      if (categories.length > 0) {
        isMissing = false;
        answeredCount += 1;
        displayValue = categories.join(", ");
        uniqueValues.add(displayValue);
        for (const cat of categories) {
          optionCountMap.set(cat, (optionCountMap.get(cat) ?? 0) + 1);
        }
        if (kind === "multichoice") {
          const sortedCombo = [...categories].sort();
          const comboKey = sortedCombo.join(" + ");
          const prevCombo = combinationMap.get(comboKey);
          if (prevCombo) prevCombo.count += 1;
          else combinationMap.set(comboKey, { labels: sortedCombo, count: 1 });

          for (let i = 0; i < sortedCombo.length; i += 1) {
            for (let j = i + 1; j < sortedCombo.length; j += 1) {
              const pairKey = `${sortedCombo[i]}|||${sortedCombo[j]}`;
              const prevPair = coOccurrenceMap.get(pairKey);
              if (prevPair) prevPair.count += 1;
              else {
                coOccurrenceMap.set(pairKey, {
                  a: sortedCombo[i],
                  b: sortedCombo[j],
                  count: 1,
                });
              }
            }
          }
        }
      } else {
        missingCount += 1;
      }
    } else if (kind === "grid") {
      const parsed = parseGridAnswer(answer);
      if (parsed && Object.keys(parsed).length > 0) {
        isMissing = false;
        answeredCount += 1;
        gridAnswersList.push({ parsed });
        const summaryParts = (question.rows || [])
          .map((row) => {
            const val = parsed[row.value || row.id];
            if (val === undefined || val === null || val === "") return null;
            if (Array.isArray(val)) return `${row.text}: ${val.join(", ")}`;
            return `${row.text}: ${String(val)}`;
          })
          .filter(Boolean);
        displayValue = summaryParts.length > 0 ? summaryParts.join(" | ") : JSON.stringify(parsed);
        uniqueValues.add(displayValue);
      } else {
        missingCount += 1;
      }
    } else {
      const textVal =
        rawText ||
        (typeof answer?.numberValue === "number" && Number.isFinite(answer.numberValue)
          ? String(answer.numberValue)
          : "");
      if (textVal) {
        isMissing = false;
        answeredCount += 1;
        displayValue = textVal;
        textEntries.push(textVal);
        uniqueValues.add(textVal);

        if (question.type === "FILE_UPLOAD") {
          const cleanName = textVal.split("?")[0];
          const extMatch = cleanName.match(/\.([a-zA-Z0-9]{1,8})$/);
          const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : "file";
          extFreq.set(ext, (extFreq.get(ext) ?? 0) + 1);
        } else if (question.type === "DATE") {
          dateValues.push(textVal);
        } else if (question.type === "TIME") {
          const hhMatch = textVal.match(/^(\d{1,2})/);
          if (hhMatch) {
            const hr = `${hhMatch[1].padStart(2, "0")}:00`;
            hourMap.set(hr, (hourMap.get(hr) ?? 0) + 1);
          }
        } else {
          const words = textVal
            .toLowerCase()
            .replace(/[^a-z0-9\s'-]/g, " ")
            .split(/\s+/)
            .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
          for (const w of words) {
            wordFreq.set(w, (wordFreq.get(w) ?? 0) + 1);
          }
        }
      } else {
        missingCount += 1;
      }
    }

    if (!isMissing && dayKey !== "Unknown") {
      const bucket = timelineMap.get(dayKey) ?? { count: 0, nums: [] };
      bucket.count += 1;
      if (numericValue !== null) bucket.nums.push(numericValue);
      timelineMap.set(dayKey, bucket);
    }

    entries.push({
      responseId: resp.id,
      respondentCode: resp.respondentCode,
      collectionMethod: resp.collectionMethod,
      reviewStatus: resp.reviewStatus ?? null,
      collectorName: resp.collectorName ?? null,
      submittedAt: resp.submittedAt,
      displayValue,
      numericValue,
      categories,
      isMissing,
      isPreferNot,
    });
  }

  const timeline: TimelineBucket[] = Array.from(timelineMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, info]) => ({
      date,
      count: info.count,
      numericMean:
        info.nums.length > 0
          ? info.nums.reduce((s, n) => s + n, 0) / info.nums.length
          : null,
    }));

  const collectionBreakdown = Array.from(collectionMap.entries()).map(
    ([method, info]) => ({
      method,
      label: info.label,
      count: info.count,
      pct: totalResponses > 0 ? (info.count / totalResponses) * 100 : 0,
    })
  );

  const reviewBreakdown = Array.from(reviewMap.entries()).map(([status, count]) => ({
    status,
    count,
    pct: totalResponses > 0 ? (count / totalResponses) * 100 : 0,
  }));

  const numeric = kind === "numeric" ? buildNumericDeepStats(rawNumbers, question) : null;

  let categorical: QuestionAnalysisResult["categorical"] = null;
  if (kind === "categorical" || kind === "multichoice") {
    const totalSelections = Array.from(optionCountMap.values()).reduce((s, v) => s + v, 0);
    const denom = kind === "multichoice" ? answeredCount : answeredCount;
    let cumulative = 0;

    // Sort options: preserve canonical order if defined, else count desc
    const canonicalSet = new Set(canonicalOptions.map((o) => o.label));
    const orderedKeys = [
      ...canonicalOptions.map((o) => o.label),
      ...Array.from(optionCountMap.keys()).filter((k) => !canonicalSet.has(k)),
    ];

    const rows: AnalyzedOptionRow[] = orderedKeys.map((label) => {
      const count = optionCountMap.get(label) ?? 0;
      const validPct = denom > 0 ? (count / denom) * 100 : 0;
      const totalPct = totalResponses > 0 ? (count / totalResponses) * 100 : 0;
      cumulative += kind === "categorical" ? validPct : 0;
      const ci = wilsonConfidenceInterval(count, denom);
      const matchedOpt = canonicalOptions.find((o) => o.label === label);
      return {
        label,
        value: matchedOpt?.value || label,
        count,
        validPct,
        totalPct,
        cumulativePct: kind === "categorical" ? Math.min(100, cumulative) : totalSelections > 0 ? (count / totalSelections) * 100 : 0,
        ci95LowPct: ci.lowPct,
        ci95HighPct: ci.highPct,
      };
    });

    const maxCount = Math.max(...rows.map((r) => r.count), 0);
    const modeLabels =
      maxCount > 0 ? rows.filter((r) => r.count === maxCount).map((r) => r.label) : [];

    let shannonEntropy: number | null = null;
    let evenness: number | null = null;
    let simpsonDiversity: number | null = null;
    const positiveCounts = rows.filter((r) => r.count > 0);
    const totalBase = kind === "categorical" ? answeredCount : totalSelections;
    if (totalBase > 0 && positiveCounts.length > 0) {
      let h = 0;
      let sumP2 = 0;
      for (const r of positiveCounts) {
        const p = r.count / totalBase;
        h -= p * Math.log2(p);
        sumP2 += p * p;
      }
      shannonEntropy = h;
      evenness = rows.length > 1 ? h / Math.log2(rows.length) : 1;
      simpsonDiversity = 1 - sumP2;
    }

    const combinations: MultiChoiceCombination[] = Array.from(combinationMap.entries())
      .map(([labelText, info]) => ({
        labels: info.labels,
        labelText,
        count: info.count,
        pct: answeredCount > 0 ? (info.count / answeredCount) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const coOccurrences = Array.from(coOccurrenceMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    categorical = {
      totalSelections,
      modeLabels,
      shannonEntropy,
      evenness,
      simpsonDiversity,
      rows,
      avgSelectionsPerRespondent:
        kind === "multichoice" && answeredCount > 0
          ? totalSelections / answeredCount
          : null,
      combinations,
      coOccurrences,
    };
  }

  let grid: AnalyzedGridRow[] | null = null;
  if (kind === "grid") {
    const rows = question.rows || [];
    const cols = question.options || [];
    grid = rows.map((row) => {
      const rowKey = row.value || row.id;
      let rowAnswered = 0;
      const cellCounts = new Map<string, number>();
      for (const col of cols) {
        cellCounts.set(col.value || col.text, 0);
      }
      for (const gAns of gridAnswersList) {
        const rawCell = gAns.parsed[rowKey];
        if (rawCell === undefined || rawCell === null || rawCell === "") continue;
        if (question.type === "MULTIPLE_CHOICE_GRID") {
          const val = String(rawCell);
          rowAnswered += 1;
          cellCounts.set(val, (cellCounts.get(val) ?? 0) + 1);
        } else if (Array.isArray(rawCell) && rawCell.length > 0) {
          rowAnswered += 1;
          for (const item of rawCell) {
            const val = String(item);
            cellCounts.set(val, (cellCounts.get(val) ?? 0) + 1);
          }
        }
      }
      const cells = cols.map((col) => {
        const key = col.value || col.text;
        const count = cellCounts.get(key) ?? 0;
        return {
          optionText: col.text,
          optionValue: key,
          count,
          rowPct: rowAnswered > 0 ? (count / rowAnswered) * 100 : 0,
          totalPct: totalResponses > 0 ? (count / totalResponses) * 100 : 0,
        };
      });
      const maxCell = Math.max(...cells.map((c) => c.count), 0);
      const topCell = maxCell > 0 ? cells.find((c) => c.count === maxCell) : null;
      return {
        rowId: row.id,
        rowText: row.text,
        rowValue: rowKey,
        answeredCount: rowAnswered,
        modeLabel: topCell?.optionText ?? null,
        cells,
      };
    });
  }

  let textStats: TextDeepStats | null = null;
  if (kind === "text") {
    const wordCounts = textEntries.map((t) => t.trim().split(/\s+/).filter(Boolean).length);
    const charCounts = textEntries.map((t) => t.trim().length);
    const sortedDates = [...dateValues].sort((a, b) => a.localeCompare(b));
    textStats = {
      nonEmptyCount: textEntries.length,
      avgWords:
        wordCounts.length > 0
          ? wordCounts.reduce((s, w) => s + w, 0) / wordCounts.length
          : 0,
      minWords: wordCounts.length > 0 ? Math.min(...wordCounts) : 0,
      maxWords: wordCounts.length > 0 ? Math.max(...wordCounts) : 0,
      avgChars:
        charCounts.length > 0
          ? charCounts.reduce((s, c) => s + c, 0) / charCounts.length
          : 0,
      topKeywords: Array.from(wordFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([word, count]) => ({ word, count })),
      fileExtensions: Array.from(extFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([ext, count]) => ({ ext, count })),
      earliestDate: sortedDates[0] ?? null,
      latestDate: sortedDates[sortedDates.length - 1] ?? null,
      hourBuckets: Array.from(hourMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([label, count]) => ({ label, count })),
    };
  }

  return {
    question,
    kind,
    totalResponses,
    answeredCount,
    missingCount,
    preferNotCount,
    responseRatePct: totalResponses > 0 ? (answeredCount / totalResponses) * 100 : 0,
    missingRatePct: totalResponses > 0 ? (missingCount / totalResponses) * 100 : 0,
    uniqueCount: uniqueValues.size,
    collectionBreakdown,
    reviewBreakdown,
    timeline,
    numeric,
    rawNumbers,
    categorical,
    grid,
    textStats,
    entries,
  };
}

export function stratifyQuestionAnalysis(
  targetAnalysis: QuestionAnalysisResult,
  groupingQuestion: QuestionData,
  responses: NormalizedQuestionResponse[]
): QuestionStratificationResult {
  const groupingKind = classifyQuestionKind(groupingQuestion);
  const groupCategories: string[] = [];
  const groupCatSet = new Set<string>();

  const respGroupMap = new Map<string, string>();
  for (const resp of responses) {
    const gAns = resp.answers.find((a) => a.questionId === groupingQuestion.id);
    let cat: string | null = null;
    if (groupingKind === "categorical") {
      cat = parseAnswerCategories(groupingQuestion, gAns)[0] ?? null;
    } else if (groupingQuestion.type === "LINEAR_SCALE") {
      const n = extractNumericAnswer(gAns);
      cat = n !== null ? `Score ${n}` : null;
    } else {
      const txt = gAns?.textValue?.trim();
      if (txt && !MISSING_MARKERS.has(txt)) cat = txt;
    }
    if (cat) {
      respGroupMap.set(resp.id, cat);
      if (!groupCatSet.has(cat)) {
        groupCatSet.add(cat);
        groupCategories.push(cat);
      }
    }
  }

  // Prefer canonical order if grouping has options
  const canonicalGroupOrder = (groupingQuestion.options || [])
    .map((o) => o.text)
    .filter((label) => groupCatSet.has(label));
  const orderedGroups =
    canonicalGroupOrder.length > 0
      ? [
          ...canonicalGroupOrder,
          ...groupCategories.filter((g) => !canonicalGroupOrder.includes(g)),
        ]
      : groupCategories;

  if (targetAnalysis.kind === "numeric") {
    const groupedNums = new Map<string, number[]>();
    for (const entry of targetAnalysis.entries) {
      if (entry.numericValue === null) continue;
      const g = respGroupMap.get(entry.responseId);
      if (!g) continue;
      const arr = groupedNums.get(g) ?? [];
      arr.push(entry.numericValue);
      groupedNums.set(g, arr);
    }

    const numericGroups = orderedGroups
      .map((group) => {
        const vals = groupedNums.get(group) ?? [];
        if (vals.length === 0) return null;
        const summary = summarizeNumeric(vals);
        const se = summary.n > 0 ? summary.sd / Math.sqrt(summary.n) : 0;
        const tCrit = summary.n > 1 ? tCritical95(summary.n - 1) : 1.96;
        return {
          group,
          n: summary.n,
          mean: summary.mean,
          sd: summary.sd,
          se,
          ciLow: summary.mean - tCrit * se,
          ciHigh: summary.mean + tCrit * se,
          median: summary.median,
          q1: summary.q1,
          q3: summary.q3,
          iqr: summary.iqr,
          min: summary.min,
          max: summary.max,
          values: vals,
        };
      })
      .filter((g): g is NonNullable<typeof g> => Boolean(g));

    let numericTest: GroupTestResult | null = null;
    if (numericGroups.length === 2) {
      numericTest = welchTTest(
        { name: numericGroups[0].group, values: numericGroups[0].values },
        { name: numericGroups[1].group, values: numericGroups[1].values }
      );
    } else if (numericGroups.length >= 3) {
      const anova = oneWayAnova(
        numericGroups.map((g) => ({ name: g.group, values: g.values }))
      );
      numericTest = anova ?? kruskalWallisTest(
        numericGroups.map((g) => ({ name: g.group, values: g.values }))
      );
    }

    return {
      groupingQuestion,
      mode: "numeric_by_group",
      numericGroups,
      numericTest,
    };
  }

  // Categorical / multi-choice cross-tabulation
  const targetCategories: string[] =
    targetAnalysis.categorical?.rows.map((r) => r.label) ??
    Array.from(new Set(targetAnalysis.entries.flatMap((e) => e.categories)));

  const counts: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  for (const t of targetCategories) {
    counts[t] = {};
    rowTotals[t] = 0;
    for (const g of orderedGroups) counts[t][g] = 0;
  }
  for (const g of orderedGroups) colTotals[g] = 0;

  let grandTotal = 0;
  for (const entry of targetAnalysis.entries) {
    const g = respGroupMap.get(entry.responseId);
    if (!g || entry.isMissing || entry.categories.length === 0) continue;
    for (const t of entry.categories) {
      if (!counts[t]) {
        counts[t] = {};
        rowTotals[t] = 0;
        for (const grp of orderedGroups) counts[t][grp] = 0;
        targetCategories.push(t);
      }
      counts[t][g] = (counts[t][g] ?? 0) + 1;
      rowTotals[t] += 1;
      colTotals[g] += 1;
      grandTotal += 1;
    }
  }

  const activeRows = targetCategories.filter((t) => (rowTotals[t] ?? 0) > 0);
  const activeCols = orderedGroups.filter((g) => (colTotals[g] ?? 0) > 0);

  let chiSquare: number | null = null;
  let df: number | null = null;
  let pValue: number | null = null;
  let cramersV: number | null = null;
  let lowExpectedWarning = false;
  let testUsed = "Chi-square test of independence";

  if (activeRows.length >= 2 && activeCols.length >= 2 && grandTotal > 0) {
    let chi2 = 0;
    for (const r of activeRows) {
      for (const c of activeCols) {
        const obs = counts[r][c] ?? 0;
        const exp = (rowTotals[r] * colTotals[c]) / grandTotal;
        if (exp < 5) lowExpectedWarning = true;
        if (exp > 0) chi2 += ((obs - exp) ** 2) / exp;
      }
    }
    chiSquare = chi2;
    df = (activeRows.length - 1) * (activeCols.length - 1);
    const minDim = Math.min(activeRows.length - 1, activeCols.length - 1);
    cramersV = minDim > 0 ? Math.sqrt(chi2 / (grandTotal * minDim)) : 0;

    if (activeRows.length === 2 && activeCols.length === 2 && lowExpectedWarning) {
      testUsed = "Fisher's exact test (2x2)";
      pValue = fisherExact2x2(
        counts[activeRows[0]][activeCols[0]],
        counts[activeRows[0]][activeCols[1]],
        counts[activeRows[1]][activeCols[0]],
        counts[activeRows[1]][activeCols[1]]
      );
    } else {
      pValue = chiSquarePValue(chi2, df);
    }
  }

  return {
    groupingQuestion,
    mode: "categorical_crosstab",
    crosstab: {
      targetCategories: activeRows,
      groupCategories: activeCols,
      counts,
      rowTotals,
      colTotals,
      grandTotal,
      chiSquare,
      df,
      pValue,
      cramersV,
      lowExpectedWarning,
      testUsed,
    },
  };
}

export function getSupportedChartModes(
  analysis: QuestionAnalysisResult,
  stratification: QuestionStratificationResult | null
): Array<{ id: QuestionChartMode; label: string }> {
  if (stratification?.mode === "numeric_by_group" && (stratification.numericGroups?.length ?? 0) > 0) {
    return [
      { id: "box", label: "Grouped Box Plot" },
      { id: "violin", label: "Violin Distribution" },
      { id: "ci_errorbar", label: "Mean ± 95% CI" },
      { id: "hist", label: "Overall Histogram" },
      { id: "timeline", label: "Over Time" },
    ];
  }
  if (stratification?.mode === "categorical_crosstab" && (stratification.crosstab?.grandTotal ?? 0) > 0) {
    return [
      { id: "grouped_bar", label: "Grouped Bar" },
      { id: "heatmap", label: "Cross-Tab Heatmap" },
      { id: "bar", label: "Overall Bar" },
      { id: "pie", label: "Overall Donut" },
    ];
  }
  if (analysis.kind === "numeric") {
    const base: Array<{ id: QuestionChartMode; label: string }> = [
      { id: "hist", label: "Histogram" },
      { id: "box", label: "Box Plot" },
      { id: "violin", label: "Violin Plot" },
      { id: "ci_errorbar", label: "Mean ± 95% CI" },
    ];
    if (analysis.question.type === "LINEAR_SCALE") {
      base.unshift({ id: "bar", label: "Score Distribution" });
    }
    if (analysis.timeline.length >= 2) {
      base.push({ id: "timeline", label: "Over Time" });
    }
    return base;
  }
  if (analysis.kind === "categorical" || analysis.kind === "multichoice") {
    const base: Array<{ id: QuestionChartMode; label: string }> = [
      { id: "bar", label: "Bar Chart" },
      { id: "pie", label: "Donut Chart" },
    ];
    if (analysis.timeline.length >= 2) {
      base.push({ id: "timeline", label: "Over Time" });
    }
    return base;
  }
  if (analysis.kind === "grid") {
    return [
      { id: "heatmap", label: "Matrix Heatmap" },
      { id: "grouped_bar", label: "Grouped Bar" },
    ];
  }
  const modes: Array<{ id: QuestionChartMode; label: string }> = [
    { id: "bar", label: analysis.question.type === "TIME" ? "Hour Distribution" : "Top Keywords / Values" },
  ];
  if (analysis.timeline.length >= 2) {
    modes.push({ id: "timeline", label: "Responses Over Time" });
  }
  return modes;
}

export function buildQuestionD3Figure(
  analysis: QuestionAnalysisResult,
  chartMode: QuestionChartMode,
  stratification: QuestionStratificationResult | null
): D3PreparedFigure {
  const title = analysis.question.text;

  // 1. Stratified numeric figures
  if (stratification?.mode === "numeric_by_group" && stratification.numericGroups) {
    const groups = stratification.numericGroups;
    if (chartMode === "box" && groups.length > 0) {
      const items = groups
        .map((g) => summarizeBoxItem(g.group, g.values))
        .filter((item): item is BoxSummaryItem => Boolean(item));
      return {
        kind: "box",
        title,
        items,
        xLabel: stratification.groupingQuestion.text,
        yLabel: title,
      };
    }
    if (chartMode === "violin" && groups.length > 0) {
      const items: ViolinSummaryItem[] = groups.map((g) => ({
        label: g.group,
        n: g.n,
        min: g.min,
        q1: g.q1,
        median: g.median,
        q3: g.q3,
        max: g.max,
        mean: g.mean,
        density: buildKernelDensity(g.values),
      }));
      return {
        kind: "violin",
        title,
        items,
        xLabel: stratification.groupingQuestion.text,
        yLabel: title,
      };
    }
    if (chartMode === "ci_errorbar" && groups.length > 0) {
      const items: ErrorBarItem[] = groups.map((g) => ({
        label: g.group,
        n: g.n,
        mean: g.mean,
        sd: g.sd,
        se: g.se,
        ciLow: g.ciLow,
        ciHigh: g.ciHigh,
      }));
      return {
        kind: "ci_errorbar",
        title,
        items,
        overallMean: analysis.numeric?.mean ?? null,
        xLabel: stratification.groupingQuestion.text,
        yLabel: `Mean (${title})`,
      };
    }
  }

  // 2. Stratified categorical cross-tab figures
  if (stratification?.mode === "categorical_crosstab" && stratification.crosstab) {
    const ct = stratification.crosstab;
    if (chartMode === "grouped_bar" && ct.targetCategories.length > 0 && ct.groupCategories.length > 0) {
      return {
        kind: "grouped_bar",
        title,
        categories: ct.targetCategories,
        seriesNames: ct.groupCategories,
        rows: ct.targetCategories.map((cat) => ({
          category: cat,
          values: ct.groupCategories.reduce<Record<string, number>>((acc, grp) => {
            acc[grp] = ct.counts[cat]?.[grp] ?? 0;
            return acc;
          }, {}),
        })),
        xLabel: title,
        yLabel: "Responses",
      };
    }
    if (chartMode === "heatmap" && ct.targetCategories.length > 0 && ct.groupCategories.length > 0) {
      const cells: Array<{ x: string; y: string; value: number; formatted: string }> = [];
      let maxCell = 1;
      for (const t of ct.targetCategories) {
        for (const g of ct.groupCategories) {
          const val = ct.counts[t]?.[g] ?? 0;
          if (val > maxCell) maxCell = val;
          cells.push({ x: g, y: t, value: val, formatted: String(val) });
        }
      }
      return {
        kind: "heatmap",
        title,
        xLabels: ct.groupCategories,
        yLabels: ct.targetCategories,
        cells,
        isCorrelation: false,
        zMin: 0,
        zMax: maxCell,
        xLabel: stratification.groupingQuestion.text,
        yLabel: title,
      };
    }
  }

  // 3. Timeline
  if (chartMode === "timeline") {
    if (analysis.timeline.length === 0) {
      return { kind: "empty", title, reason: "No dated submissions yet." };
    }
    const useMean = analysis.kind === "numeric";
    return {
      kind: "area",
      title: useMean ? `${title} (Daily Mean)` : `${title} (Daily Responses)`,
      isArea: true,
      xMode: "category",
      xCategories: analysis.timeline.map((t) => t.date),
      series: [
        {
          name: useMean ? "Mean Value" : "Responses",
          points: analysis.timeline.map((t) => ({
            x: t.date,
            y: useMean ? Number((t.numericMean ?? 0).toFixed(2)) : t.count,
          })),
        },
      ],
      xLabel: "Date",
      yLabel: useMean ? "Mean" : "Count",
    };
  }

  // 4. Numeric question charts
  if (analysis.kind === "numeric") {
    if (!analysis.numeric || analysis.rawNumbers.length === 0) {
      return { kind: "empty", title, reason: "No numeric values recorded yet." };
    }
    const values = analysis.rawNumbers;

    if (chartMode === "bar") {
      return {
        kind: "bar",
        title,
        items: analysis.numeric.discreteCounts.map((item) => ({
          label: String(item.value),
          value: item.count,
          count: item.count,
        })),
        xLabel: "Responses",
        yLabel: "Score",
        isMean: false,
      };
    }
    if (chartMode === "box") {
      const item = summarizeBoxItem("All Responses", values);
      return item
        ? { kind: "box", title, items: [item], xLabel: "Cohort", yLabel: title }
        : { kind: "empty", title, reason: "Not enough numeric values." };
    }
    if (chartMode === "violin") {
      return {
        kind: "violin",
        title,
        items: [
          {
            label: "All Responses",
            n: analysis.numeric.n,
            min: analysis.numeric.min,
            q1: analysis.numeric.q1,
            median: analysis.numeric.median,
            q3: analysis.numeric.q3,
            max: analysis.numeric.max,
            mean: analysis.numeric.mean,
            density: buildKernelDensity(values),
          },
        ],
        xLabel: "Cohort",
        yLabel: title,
      };
    }
    if (chartMode === "ci_errorbar") {
      return {
        kind: "ci_errorbar",
        title,
        items: [
          {
            label: "All Responses",
            n: analysis.numeric.n,
            mean: analysis.numeric.mean,
            sd: analysis.numeric.sd,
            se: analysis.numeric.se,
            ciLow: analysis.numeric.ci95Low,
            ciHigh: analysis.numeric.ci95High,
          },
        ],
        overallMean: analysis.numeric.mean,
        xLabel: "Cohort",
        yLabel: title,
      };
    }

    // Histogram default
    const minVal = analysis.numeric.min;
    const maxVal = analysis.numeric.max;
    const binGen = bin<number, number>().thresholds(
      minVal === maxVal ? 1 : Math.min(14, Math.max(4, Math.ceil(Math.sqrt(values.length))))
    );
    const rawBins = binGen(values);
    const histBins = rawBins.map((b) => ({
      x0: b.x0 ?? minVal,
      x1: b.x1 ?? (b.x0 ?? minVal) + 1,
      count: b.length,
    }));
    if (histBins.length === 1 && histBins[0].x0 === histBins[0].x1) {
      histBins[0].x1 = histBins[0].x0 + 1;
    }
    return {
      kind: "hist",
      title,
      bins: histBins,
      mean: analysis.numeric.mean,
      median: analysis.numeric.median,
      total: analysis.numeric.n,
      xLabel: title,
      yLabel: "Frequency",
    };
  }

  // 5. Categorical / Multi-choice charts
  if (analysis.kind === "categorical" || analysis.kind === "multichoice") {
    const rows = analysis.categorical?.rows ?? [];
    const totalCount = rows.reduce((s, r) => s + r.count, 0);
    if (totalCount === 0) {
      return { kind: "empty", title, reason: "No category responses recorded yet." };
    }
    if (chartMode === "pie") {
      const slices = rows
        .filter((r) => r.count > 0)
        .map((r) => ({
          label: r.label,
          count: r.count,
          pct: totalCount > 0 ? (r.count / totalCount) * 100 : 0,
        }));
      return {
        kind: "pie",
        title,
        slices,
        total: totalCount,
        xLabel: title,
      };
    }
    return {
      kind: "bar",
      title,
      items: rows.map((r) => ({ label: r.label, value: r.count, count: r.count })),
      xLabel: analysis.kind === "multichoice" ? "Selections" : "Responses",
      yLabel: title,
      isMean: false,
    };
  }

  // 6. Grid charts
  if (analysis.kind === "grid") {
    const gridRows = analysis.grid ?? [];
    if (gridRows.length === 0 || analysis.answeredCount === 0) {
      return { kind: "empty", title, reason: "No grid responses recorded yet." };
    }
    const cols = gridRows[0]?.cells.map((c) => c.optionText) ?? [];
    const rowLabels = gridRows.map((r) => r.rowText);
    if (chartMode === "grouped_bar") {
      return {
        kind: "grouped_bar",
        title,
        categories: rowLabels,
        seriesNames: cols,
        rows: gridRows.map((r) => ({
          category: r.rowText,
          values: r.cells.reduce<Record<string, number>>((acc, c) => {
            acc[c.optionText] = c.count;
            return acc;
          }, {}),
        })),
        xLabel: "Grid Row",
        yLabel: "Count",
      };
    }
    const cells: Array<{ x: string; y: string; value: number; formatted: string }> = [];
    let zMax = 1;
    for (const r of gridRows) {
      for (const c of r.cells) {
        if (c.count > zMax) zMax = c.count;
        cells.push({ x: c.optionText, y: r.rowText, value: c.count, formatted: String(c.count) });
      }
    }
    return {
      kind: "heatmap",
      title,
      xLabels: cols,
      yLabels: rowLabels,
      cells,
      isCorrelation: false,
      zMin: 0,
      zMax,
      xLabel: "Option",
      yLabel: "Row",
    };
  }

  // 7. Text / Date / Time / File charts
  const ts = analysis.textStats;
  if (!ts || ts.nonEmptyCount === 0) {
    return { kind: "empty", title, reason: "No responses recorded yet." };
  }
  if (analysis.question.type === "TIME" && ts.hourBuckets.length > 0) {
    return {
      kind: "bar",
      title: `${title} (By Hour)`,
      items: ts.hourBuckets.map((b) => ({ label: b.label, value: b.count, count: b.count })),
      xLabel: "Responses",
      yLabel: "Hour",
      isMean: false,
    };
  }
  if (analysis.question.type === "FILE_UPLOAD" && ts.fileExtensions.length > 0) {
    return {
      kind: "bar",
      title: `${title} (File Types)`,
      items: ts.fileExtensions.map((f) => ({ label: f.ext, value: f.count, count: f.count })),
      xLabel: "Files",
      yLabel: "Extension",
      isMean: false,
    };
  }
  if (ts.topKeywords.length > 0) {
    return {
      kind: "bar",
      title: `${title} (Top Keywords)`,
      items: ts.topKeywords.map((k) => ({ label: k.word, value: k.count, count: k.count })),
      xLabel: "Mentions",
      yLabel: "Keyword",
      isMean: false,
    };
  }
  return {
    kind: "area",
    title: `${title} (Daily Responses)`,
    isArea: true,
    xMode: "category",
    xCategories: analysis.timeline.map((t) => t.date),
    series: [
      {
        name: "Responses",
        points: analysis.timeline.map((t) => ({ x: t.date, y: t.count })),
      },
    ],
    xLabel: "Date",
    yLabel: "Count",
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildQuestionCsv(analysis: QuestionAnalysisResult): string {
  const headers = [
    "Respondent Code",
    "Submitted At",
    "Collection Method",
    "Review Status",
    analysis.question.text,
  ];
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...analysis.entries.map((e) =>
      [
        e.respondentCode,
        e.submittedAt,
        e.collectionMethod,
        e.reviewStatus ?? "",
        e.isMissing && !e.isPreferNot ? "" : e.displayValue,
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];
  return lines.join("\n");
}

export function buildQuestionMarkdownSummary(
  analysis: QuestionAnalysisResult,
  sourceTitle: string
): string {
  const lines: string[] = [
    `# Question Analysis: ${analysis.question.text}`,
    `Source: ${sourceTitle}`,
    `Type: ${analysis.question.type}`,
    `Answered: ${analysis.answeredCount} / ${analysis.totalResponses} (${analysis.responseRatePct.toFixed(1)}%) | Missing: ${analysis.missingCount} (${analysis.missingRatePct.toFixed(1)}%)`,
    "",
  ];

  if (analysis.numeric) {
    const num = analysis.numeric;
    lines.push(
      `## Numeric Summary (n = ${num.n})`,
      `- Mean ± SD: ${num.mean.toFixed(2)} ± ${num.sd.toFixed(2)} (95% CI: ${num.ci95Low.toFixed(2)} to ${num.ci95High.toFixed(2)})`,
      `- Median (IQR): ${num.median.toFixed(2)} (${num.q1.toFixed(2)}–${num.q3.toFixed(2)}, IQR = ${num.iqr.toFixed(2)})`,
      `- Range: ${num.min} to ${num.max}`,
      `- Outliers (1.5×IQR): ${num.outliers.length}`
    );
  } else if (analysis.categorical) {
    lines.push(
      `## Distribution (${analysis.categorical.modeLabels.length > 0 ? `Mode: ${analysis.categorical.modeLabels.join(", ")}` : "No mode"})`,
      ...analysis.categorical.rows.map(
        (r) =>
          `- ${r.label}: ${r.count} (${r.validPct.toFixed(1)}%, 95% CI ${r.ci95LowPct.toFixed(1)}%–${r.ci95HighPct.toFixed(1)}%)`
      )
    );
  } else if (analysis.grid) {
    lines.push("## Grid Breakdown");
    for (const row of analysis.grid) {
      lines.push(
        `- ${row.rowText} (n=${row.answeredCount}): ` +
          row.cells.map((c) => `${c.optionText}: ${c.count} (${c.rowPct.toFixed(1)}%)`).join(", ")
      );
    }
  } else if (analysis.textStats) {
    lines.push(
      `## Text Summary (n = ${analysis.textStats.nonEmptyCount})`,
      `- Average length: ${analysis.textStats.avgWords.toFixed(1)} words (${analysis.textStats.avgChars.toFixed(0)} chars)`
    );
  }

  return lines.join("\n");
}
