"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import {
  BarChart3,
  Filter,
  Download,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  X,
  FileText,
  Plus,
  ShieldCheck,
  Tags,
  BookOpen,
  MoreHorizontal,
  ChevronDown,
} from "lucide-react";
import { useToast } from "@/app/components/ui/Toast";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { StudyCustomExportModal } from "../../../components/studies/StudyCustomExportModal";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/Card";
import { QuestionChartCard, PALETTE } from "./QuestionChartCard";
import { StudyCleaningAndTable1Panel } from "./StudyCleaningAndTable1Panel";
import { StudyInferentialPanel } from "./StudyInferentialPanel";
import { chiSquarePValue, fisherExact2x2, normalCdf } from "@/lib/biostatistics";
import {
  AnswerData,
  CohortFilterRule,
  FilterOperator,
  QuestionData,
  RecodeRule,
  ResponseItem,
  auditResponseQuality,
  buildAnalysisVariables,
  evaluateFilterRule,
  getQuestionCategories,
  normalizeOptionText,
  resolveVariableCategoricalValue,
  resolveVariableNumericValue,
} from "./studyAnalysisHelpers";
import {
  loadStudyOperationalization,
  parseNumericBinsSpec,
  saveStudyOperationalization,
  type VariableOperationalization,
} from "@/lib/operationalization";

export type { QuestionData, AnswerData, ResponseItem };

interface DataVisualizationStudioProps {
  studyId: string;
  studyTitle: string;
  questions: QuestionData[];
  responses: ResponseItem[];
  participantTarget?: number;
}

const FIGURE_EXPORT_ESCAPE = (str: string) =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

type CategoricalStats = {
  type: "categorical" | "multichoice";
  items: Array<{ label: string; count: number; percent: number; color: string }>;
  totalAnswers: number;
};

type LikertStats = {
  type: "likert";
  items: Array<{ score: number; count: number; percent: number; color: string }>;
  mean: string;
  stdDev: string;
  minLabel: string;
  maxLabel: string;
  totalAnswers: number;
};

type NumberStats = {
  type: "number";
  min: number;
  max: number;
  mean: string;
  median: number;
  values: number[];
  totalAnswers: number;
};

type EmptyStats = {
  type: "empty" | "text";
  totalAnswers: number;
};

type QuestionStats = CategoricalStats | LikertStats | NumberStats | EmptyStats;

type ContingencySuccess = {
  insufficient: false;
  rowLabel: string;
  colLabel: string;
  matrix: Record<string, Record<string, number>>;
  rowValues: string[];
  colValues: string[];
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  validCount: number;
  chiSquare: number;
  df: number;
  pValue: number;
  fisherPValue: number | null;
  hasLowExpected: boolean;
  cramersV: number;
  isSignificant: boolean;
  oddsRatio: { value: number; ciLower: number; ciUpper: number } | null;
  relativeRisk: number | null;
};

type ContingencyInsufficient = {
  insufficient: true;
  rowLabel: string;
  colLabel: string;
  matrix: Record<string, Record<string, number>>;
  rowValues: string[];
  colValues: string[];
  validCount: number;
};

type ContingencyData = ContingencySuccess | ContingencyInsufficient;

function NumericDistributionChart({ values }: { values: number[] }) {
  const [chartType, setChartType] = useState<"histogram" | "box">("histogram");

  const histogram = useMemo(() => {
    const min = values[0];
    const max = values[values.length - 1];
    const binCount = min === max ? 1 : Math.min(10, Math.max(3, Math.ceil(Math.sqrt(values.length))));
    const binWidth = binCount === 1 ? 0 : (max - min) / binCount;
    const bins = Array.from({ length: binCount }, (_, index) => ({
      start: min + index * binWidth,
      end: index === binCount - 1 ? max : min + (index + 1) * binWidth,
      count: 0,
    }));

    values.forEach((value) => {
      const index = binWidth === 0 ? 0 : Math.min(binCount - 1, Math.floor((value - min) / binWidth));
      bins[index].count++;
    });

    return bins;
  }, [values]);

  const boxSummary = useMemo(() => {
    const quantile = (probability: number) => {
      const position = (values.length - 1) * probability;
      const lower = Math.floor(position);
      const upper = Math.ceil(position);
      return values[lower] + (values[upper] - values[lower]) * (position - lower);
    };
    const q1 = quantile(0.25);
    const median = quantile(0.5);
    const q3 = quantile(0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;
    const lowerWhisker = values.find((value) => value >= lowerFence) ?? values[0];
    const upperWhisker = [...values].reverse().find((value) => value <= upperFence) ?? values[values.length - 1];

    const outliers = values.filter((value) => value < lowerWhisker || value > upperWhisker);
    return { q1, median, q3, lowerWhisker, upperWhisker, outliers };
  }, [values]);

  const min = values[0];
  const max = values[values.length - 1];
  const range = max - min;
  const x = (value: number) => 32 + (range === 0 ? 0.5 : (value - min) / range) * 536;
  const maxFrequency = Math.max(...histogram.map((item) => item.count), 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-xs font-semibold text-foreground">Numeric distribution</h4>
        <div className="flex rounded-lg border border-border bg-muted/50 p-0.5 text-[11px]">
          {(["histogram", "box"] as const).map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={chartType === type}
              onClick={() => setChartType(type)}
              className={`rounded-md px-2 py-1 capitalize ${
                chartType === type
                  ? "bg-background font-semibold text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {type === "box" ? "Box plot" : type}
            </button>
          ))}
        </div>
      </div>

      {chartType === "histogram" ? (
        <svg
          role="img"
          aria-label={`Histogram of ${values.length} numeric responses`}
          viewBox="0 0 600 220"
          className="h-52 w-full text-muted-foreground"
        >
          <line x1="42" y1="180" x2="588" y2="180" stroke="currentColor" strokeOpacity="0.35" />
          {histogram.map((bin, index) => {
            const slotWidth = 546 / histogram.length;
            const barHeight = (bin.count / maxFrequency) * 145;
            return (
              <g key={index}>
                <title>{`${bin.start.toPrecision(4)} to ${bin.end.toPrecision(4)}: ${bin.count} responses`}</title>
                <rect
                  x={42 + index * slotWidth + 2}
                  y={180 - barHeight}
                  width={Math.max(1, slotWidth - 4)}
                  height={barHeight}
                  rx="3"
                  fill="#10b981"
                />
              </g>
            );
          })}
          <text x="42" y="202" fontSize="11" fill="currentColor">{min}</text>
          <text x="588" y="202" textAnchor="end" fontSize="11" fill="currentColor">{max}</text>
          <text x="12" y="34" fontSize="10" fill="currentColor">Count</text>
        </svg>
      ) : range === 0 ? (
        <p className="rounded-lg border border-border bg-muted/30 p-4 text-center text-xs text-muted-foreground">
          All {values.length} responses have the same value ({min}); a box plot is not informative without variation.
        </p>
      ) : (
        <svg
          role="img"
          aria-label={`Box plot of ${values.length} numeric responses`}
          viewBox="0 0 600 100"
          className="h-32 w-full text-muted-foreground"
        >
          <line x1={x(boxSummary.lowerWhisker)} y1="48" x2={x(boxSummary.upperWhisker)} y2="48" stroke="#10b981" strokeWidth="2" />
          <line x1={x(boxSummary.lowerWhisker)} y1="34" x2={x(boxSummary.lowerWhisker)} y2="62" stroke="#10b981" strokeWidth="2" />
          <line x1={x(boxSummary.upperWhisker)} y1="34" x2={x(boxSummary.upperWhisker)} y2="62" stroke="#10b981" strokeWidth="2" />
          <rect
            x={x(boxSummary.q1)}
            y="28"
            width={Math.max(2, x(boxSummary.q3) - x(boxSummary.q1))}
            height="40"
            rx="3"
            fill="#10b981"
            fillOpacity="0.25"
            stroke="#10b981"
            strokeWidth="2"
          />
          <line x1={x(boxSummary.median)} y1="28" x2={x(boxSummary.median)} y2="68" stroke="#10b981" strokeWidth="3" />
          {boxSummary.outliers.map((value, index) => (
            <circle key={`${value}-${index}`} cx={x(value)} cy={48 + (index % 2 === 0 ? -5 : 5)} r="3" fill="#f97316">
              <title>{`Potential outlier: ${value}`}</title>
            </circle>
          ))}
          {[min, boxSummary.q1, boxSummary.median, boxSummary.q3, max].map((value, index) => (
            <text key={`${value}-${index}`} x={x(value)} y="90" textAnchor="middle" fontSize="10" fill="currentColor">
              {Number(value.toFixed(2))}
            </text>
          ))}
        </svg>
      )}
      <p className="text-[11px] text-muted-foreground">
        {chartType === "histogram"
          ? "Bars show the number of responses within each value range."
          : "Box shows the interquartile range; whiskers extend to the most extreme values within 1.5×IQR."}
      </p>
    </div>
  );
}

function ResponseVolumeChart({ data }: { data: Array<{ date: string; count: number }> }) {
  if (data.length < 2) return null;

  const width = 640;
  const height = 220;
  const left = 44;
  const right = 16;
  const top = 16;
  const bottom = 34;
  const maxCount = Math.max(...data.map((point) => point.count), 1);
  const points = data.map((point, index) => ({
    ...point,
    x: left + (index / (data.length - 1)) * (width - left - right),
    y: height - bottom - (point.count / maxCount) * (height - top - bottom),
  }));
  const line = points.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Responses over time</CardTitle>
      </CardHeader>
      <CardContent>
        <svg
          role="img"
          aria-label="Daily submitted response counts over time"
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full text-muted-foreground"
        >
          {[0, 0.5, 1].map((fraction) => {
            const y = height - bottom - fraction * (height - top - bottom);
            return (
              <g key={fraction}>
                <line x1={left} y1={y} x2={width - right} y2={y} stroke="currentColor" strokeOpacity="0.15" />
                <text x={left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="currentColor">
                  {Math.round(maxCount * fraction)}
                </text>
              </g>
            );
          })}
          <polyline points={line} fill="none" stroke="#10b981" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((point) => (
            <circle key={point.date} cx={point.x} cy={point.y} r="4" fill="#10b981">
              <title>{`${point.date}: ${point.count} responses`}</title>
            </circle>
          ))}
          <text x={left} y={height - 8} fontSize="10" fill="currentColor">{data[0].date}</text>
          <text x={width - right} y={height - 8} textAnchor="end" fontSize="10" fill="currentColor">{data[data.length - 1].date}</text>
        </svg>
        <p className="text-[11px] text-muted-foreground">Daily response counts for the current cohort filter.</p>
      </CardContent>
    </Card>
  );
}

export function DataVisualizationStudio({
  studyId,
  studyTitle,
  questions,
  responses,
  participantTarget = 50,
}: DataVisualizationStudioProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [activeTab, setActiveTab] = useState<
    "charts" | "table1" | "contingency" | "groups" | "regression" | "simulation"
  >("charts");
  const [metricDisplay, setMetricDisplay] = useState<"percent" | "count">("percent");

  // ── Global Filtering, Cleaning & Variable Recoding ─────────────────────────
  const [filterQuestionId, setFilterQuestionId] = useState<string | null>(null);
  const [filterValue, setFilterValue] = useState<string | null>(null);
  const [filterRules, setFilterRules] = useState<CohortFilterRule[]>([]);
  const [filterLogic, setFilterLogic] = useState<"AND" | "OR">("AND");
  const [showFilterBuilder, setShowFilterBuilder] = useState(false);

  const [excludeFlagged, setExcludeFlagged] = useState(false);
  const [excludeIncomplete, setExcludeIncomplete] = useState(false);
  const [manualExcludedIds, setManualExcludedIds] = useState<Set<string>>(new Set());
  const [spssExporting, setSpssExporting] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showMoreMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowMoreMenu(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMoreMenu]);

  const [recodes, setRecodes] = useState<RecodeRule[]>([]);
  const [variableMeta, setVariableMeta] = useState<Record<string, VariableOperationalization>>({});
  const [operationalizationHydrated, setOperationalizationHydrated] = useState(false);
  const [showRecoder, setShowRecoder] = useState(false);
  const [recodeSourceId, setRecodeSourceId] = useState<string>(questions[0]?.id || "");
  const [recodeName, setRecodeName] = useState<string>("");
  const [recodeCutoff, setRecodeCutoff] = useState<string>("");
  const [recodeBinsSpec, setRecodeBinsSpec] = useState<string>("");
  const [recodePositiveCats, setRecodePositiveCats] = useState<string[]>([]);
  const [recodePositiveLabel, setRecodePositiveLabel] = useState<string>("");
  const [recodeReferenceLabel, setRecodeReferenceLabel] = useState<string>("");
  const [operationalizationMode, setOperationalizationMode] = useState<"recode" | "score">("recode");
  const [scoreQuestionIds, setScoreQuestionIds] = useState<string[]>([]);
  const [reverseScoreQuestionIds, setReverseScoreQuestionIds] = useState<string[]>([]);
  const [scoreMethod, setScoreMethod] = useState<"sum" | "mean">("mean");

  useEffect(() => {
    const stored = loadStudyOperationalization(studyId);
    setVariableMeta(stored.variableMeta);
    setRecodes(stored.recodes);
    setOperationalizationHydrated(true);
  }, [studyId]);

  useEffect(() => {
    if (!operationalizationHydrated) return;
    saveStudyOperationalization(studyId, { variableMeta, recodes });
  }, [studyId, variableMeta, recodes, operationalizationHydrated]);

  const variables = useMemo(
    () => buildAnalysisVariables(questions, recodes, variableMeta),
    [questions, recodes, variableMeta]
  );

  const operationalizedExportScores = useMemo(
    () =>
      recodes
        .filter(
          (rule): rule is Extract<RecodeRule, { kind: "composite_score" }> =>
            rule.kind === "composite_score"
        )
        .map((rule) => ({
          name: rule.name,
          sourceQuestionIds: rule.sourceQuestionIds,
          method: rule.method,
          reverseQuestionIds: rule.reverseQuestionIds,
        })),
    [recodes]
  );

  const qualityAudit = useMemo(
    () => auditResponseQuality(questions, responses),
    [questions, responses]
  );

  const categoricalVars = useMemo(
    () => variables.filter((v) => v.kind === "categorical" && (v.categories?.length || 0) >= 2),
    [variables]
  );

  const [rowVarId, setRowVarId] = useState<string>(categoricalVars[0]?.id || "");
  const [colVarId, setColVarId] = useState<string>(
    categoricalVars[1]?.id || categoricalVars[0]?.id || ""
  );

  // Power Simulation State
  const [effectSize, setEffectSize] = useState<number>(0.5);
  const [alphaLevel, setAlphaLevel] = useState<number>(0.05);
  const [targetPower, setTargetPower] = useState<number>(0.8);

  const containerRef = useRef<HTMLDivElement>(null);

  // Compute cleaned + filtered responses
  const filteredResponses = useMemo(() => {
    return responses.filter((resp) => {
      if (manualExcludedIds.has(resp.id)) return false;
      if (excludeIncomplete && qualityAudit.missingRequiredIds.has(resp.id)) return false;
      if (excludeFlagged && qualityAudit.flaggedIds.has(resp.id)) return false;

      if (filterQuestionId && filterValue) {
        const targetQ = questions.find((q) => q.id === filterQuestionId);
        const ans = resp.answers.find((a) => a.questionId === filterQuestionId);
        const normVal = normalizeOptionText(targetQ, ans?.textValue);
        let matched = normVal === filterValue;
        if (!matched && Array.isArray(ans?.selectedOptions)) {
          matched = ans.selectedOptions.some((o) => normalizeOptionText(targetQ, o) === filterValue);
        }
        if (!matched && ans?.textValue) {
          try {
            const parsed = JSON.parse(ans.textValue);
            if (Array.isArray(parsed)) {
              matched = parsed.some((o) => normalizeOptionText(targetQ, String(o)) === filterValue);
            }
          } catch {}
        }
        if (!matched) return false;
      }

      if (filterRules.length > 0) {
        const results = filterRules.map((rule) => evaluateFilterRule(resp, rule, questions));
        const ok = filterLogic === "AND" ? results.every(Boolean) : results.some(Boolean);
        if (!ok) return false;
      }

      return true;
    });
  }, [
    responses,
    manualExcludedIds,
    excludeIncomplete,
    excludeFlagged,
    qualityAudit,
    filterQuestionId,
    filterValue,
    filterRules,
    filterLogic,
    questions,
  ]);

  const totalN = filteredResponses.length;
  const rawN = responses.length;

  const responseTrend = useMemo(() => {
    const counts = new Map<string, number>();
    filteredResponses.forEach((response) => {
      const submittedAt =
        response.submittedAt instanceof Date
          ? response.submittedAt
          : new Date(response.submittedAt);
      if (Number.isNaN(submittedAt.getTime())) return;
      const date = submittedAt.toISOString().slice(0, 10);
      counts.set(date, (counts.get(date) || 0) + 1);
    });
    const dates = Array.from(counts.keys()).sort();
    if (dates.length === 0) return [];

    const firstDay = Date.parse(`${dates[0]}T00:00:00Z`);
    const lastDay = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`);
    const dailyCounts: Array<{ date: string; count: number }> = [];
    for (let day = firstDay; day <= lastDay; day += 24 * 60 * 60 * 1000) {
      const date = new Date(day).toISOString().slice(0, 10);
      dailyCounts.push({ date, count: counts.get(date) || 0 });
    }
    return dailyCounts;
  }, [filteredResponses]);

  function getQuestionStats(q: QuestionData): QuestionStats {
    const rawAnswers = filteredResponses
      .map((r) => r.answers.find((a) => a.questionId === q.id))
      .filter(Boolean);

    if (q.type === "SINGLE_CHOICE" || q.type === "YES_NO" || q.type === "DROPDOWN") {
      const counts: Record<string, number> = {};
      if (q.options && q.options.length > 0) {
        q.options.forEach((opt) => (counts[opt.text] = 0));
      } else if (q.type === "YES_NO") {
        counts["Yes"] = 0;
        counts["No"] = 0;
      }

      let validAnswered = 0;
      rawAnswers.forEach((ans) => {
        const key = normalizeOptionText(q, ans?.textValue);
        if (!key) return;
        counts[key] = (counts[key] || 0) + 1;
        validAnswered++;
      });

      const items = Object.entries(counts).map(([label, count], idx) => ({
        label,
        count,
        percent: validAnswered > 0 ? Math.round((count / validAnswered) * 100) : 0,
        color: PALETTE[idx % PALETTE.length],
      }));

      return { type: "categorical", items, totalAnswers: validAnswered };
    }

    if (q.type === "MULTIPLE_CHOICE") {
      const counts: Record<string, number> = {};
      if (q.options) {
        q.options.forEach((opt) => (counts[opt.text] = 0));
      }

      rawAnswers.forEach((ans) => {
        if (!ans) return;
        let selectedList: string[] = [];
        if (Array.isArray(ans.selectedOptions)) {
          selectedList = ans.selectedOptions;
        } else if (ans.textValue) {
          try {
            const parsed = JSON.parse(ans.textValue);
            if (Array.isArray(parsed)) selectedList = parsed;
            else selectedList = [ans.textValue];
          } catch {
            selectedList = ans.textValue.split(",").map((s) => s.trim());
          }
        }

        selectedList.forEach((itemVal) => {
          const key = normalizeOptionText(q, itemVal);
          if (key) counts[key] = (counts[key] || 0) + 1;
        });
      });

      const items = Object.entries(counts).map(([label, count], idx) => ({
        label,
        count,
        percent: rawAnswers.length > 0 ? Math.round((count / rawAnswers.length) * 100) : 0,
        color: PALETTE[idx % PALETTE.length],
      }));

      return { type: "multichoice", items, totalAnswers: rawAnswers.length };
    }

    if (q.type === "LINEAR_SCALE") {
      const min = q.scaleMin || 1;
      const max = q.scaleMax || 5;
      const counts: Record<number, number> = {};
      for (let i = min; i <= max; i++) counts[i] = 0;

      const numbers: number[] = [];
      rawAnswers.forEach((ans) => {
        if (typeof ans?.numberValue === "number") {
          counts[ans.numberValue] = (counts[ans.numberValue] || 0) + 1;
          numbers.push(ans.numberValue);
        }
      });

      const mean = numbers.length > 0 ? numbers.reduce((a, b) => a + b, 0) / numbers.length : 0;
      const stdDev =
        numbers.length > 1
          ? Math.sqrt(numbers.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (numbers.length - 1))
          : 0;

      const items = Object.entries(counts).map(([scoreStr, count], idx) => ({
        score: parseInt(scoreStr, 10),
        count,
        percent: numbers.length > 0 ? Math.round((count / numbers.length) * 100) : 0,
        color: PALETTE[idx % PALETTE.length],
      }));

      return {
        type: "likert",
        items,
        mean: mean.toFixed(2),
        stdDev: stdDev.toFixed(2),
        minLabel: q.scaleMinLabel || "Low",
        maxLabel: q.scaleMaxLabel || "High",
        totalAnswers: numbers.length,
      };
    }

    if (q.type === "NUMBER") {
      const numbers = rawAnswers
        .map((a) => a?.numberValue)
        .filter((n): n is number => typeof n === "number")
        .sort((a, b) => a - b);

      if (numbers.length === 0) return { type: "empty", totalAnswers: 0 };

      const min = numbers[0];
      const max = numbers[numbers.length - 1];
      const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
      const median =
        numbers.length % 2 === 0
          ? (numbers[numbers.length / 2 - 1] + numbers[numbers.length / 2]) / 2
          : numbers[Math.floor(numbers.length / 2)];

      return {
        type: "number",
        min,
        max,
        mean: mean.toFixed(1),
        median,
        values: numbers,
        totalAnswers: numbers.length,
      };
    }

    return { type: "text", totalAnswers: rawAnswers.length };
  }

  // Enhanced Cross-Tabulation & Chi-Square / Fisher Exact (supports recoded variables!)
  const contingencyResult = useMemo<ContingencyData | null>(() => {
    const rowVar = categoricalVars.find((v) => v.id === rowVarId);
    const colVar = categoricalVars.find((v) => v.id === colVarId);
    if (!rowVar || !colVar || rowVar.id === colVar.id) return null;

    const rowValues = rowVar.categories || [];
    const colValues = colVar.categories || [];
    if (rowValues.length === 0 || colValues.length === 0) return null;

    const matrix: Record<string, Record<string, number>> = {};
    rowValues.forEach((r) => {
      matrix[r] = {};
      colValues.forEach((c) => {
        matrix[r][c] = 0;
      });
    });

    let validCount = 0;
    filteredResponses.forEach((resp) => {
      const rVal = resolveVariableCategoricalValue(resp, rowVar, questions);
      const cVal = resolveVariableCategoricalValue(resp, colVar, questions);
      if (rVal && cVal && matrix[rVal] && matrix[rVal][cVal] !== undefined) {
        matrix[rVal][cVal]++;
        validCount++;
      }
    });

    if (validCount < 5) {
      return {
        insufficient: true,
        rowLabel: `${rowVar.code}: ${rowVar.label}`,
        colLabel: `${colVar.code}: ${colVar.label}`,
        matrix,
        rowValues,
        colValues,
        validCount,
      };
    }

    const rawRowTotals: Record<string, number> = {};
    const rawColTotals: Record<string, number> = {};
    rowValues.forEach((r) => (rawRowTotals[r] = 0));
    colValues.forEach((c) => (rawColTotals[c] = 0));

    rowValues.forEach((r) => {
      colValues.forEach((c) => {
        const val = matrix[r][c];
        rawRowTotals[r] += val;
        rawColTotals[c] += val;
      });
    });

    // Exclude empty rows/columns so df, Cramér's V, and p-values are not inflated
    const activeRowValues = rowValues.filter((r) => rawRowTotals[r] > 0);
    const activeColValues = colValues.filter((c) => rawColTotals[c] > 0);

    if (activeRowValues.length < 2 || activeColValues.length < 2) {
      return {
        insufficient: true,
        rowLabel: `${rowVar.code}: ${rowVar.label}`,
        colLabel: `${colVar.code}: ${colVar.label}`,
        matrix,
        rowValues: activeRowValues,
        colValues: activeColValues,
        validCount,
      };
    }

    const rowTotals: Record<string, number> = {};
    const colTotals: Record<string, number> = {};
    activeRowValues.forEach((r) => (rowTotals[r] = rawRowTotals[r]));
    activeColValues.forEach((c) => (colTotals[c] = rawColTotals[c]));

    let chiSquare = 0;
    let hasLowExpected = false;
    activeRowValues.forEach((r) => {
      activeColValues.forEach((c) => {
        const expected = (rowTotals[r] * colTotals[c]) / validCount;
        if (expected < 5) hasLowExpected = true;
        if (expected > 0) {
          const diff = matrix[r][c] - expected;
          chiSquare += (diff * diff) / expected;
        }
      });
    });

    const df = Math.max(1, (activeRowValues.length - 1) * (activeColValues.length - 1));
    const pValue = chiSquarePValue(chiSquare, df);
    const minDim = Math.max(1, Math.min(activeRowValues.length - 1, activeColValues.length - 1));
    const cramersV = Math.sqrt(chiSquare / (validCount * minDim));

    let oddsRatio: { value: number; ciLower: number; ciUpper: number } | null = null;
    let relativeRisk: number | null = null;
    let fisherPValue: number | null = null;

    if (activeRowValues.length === 2 && activeColValues.length === 2) {
      const a = matrix[activeRowValues[0]][activeColValues[0]];
      const b = matrix[activeRowValues[0]][activeColValues[1]];
      const c = matrix[activeRowValues[1]][activeColValues[0]];
      const d = matrix[activeRowValues[1]][activeColValues[1]];
      fisherPValue = parseFloat(fisherExact2x2(a, b, c, d).toFixed(4));
      if (a > 0 && b > 0 && c > 0 && d > 0) {
        const or = (a * d) / (b * c);
        const logOr = Math.log(or);
        const se = Math.sqrt(1 / a + 1 / b + 1 / c + 1 / d);
        oddsRatio = {
          value: parseFloat(or.toFixed(2)),
          ciLower: parseFloat(Math.exp(logOr - 1.96 * se).toFixed(2)),
          ciUpper: parseFloat(Math.exp(logOr + 1.96 * se).toFixed(2)),
        };
      }
      if (a + b > 0 && c + d > 0 && c > 0) {
        relativeRisk = parseFloat(((a / (a + b)) / (c / (c + d))).toFixed(2));
      }
    }

    const effectiveP =
      activeRowValues.length === 2 && activeColValues.length === 2 && hasLowExpected && fisherPValue !== null
        ? fisherPValue
        : pValue;

    return {
      insufficient: false,
      rowLabel: `${rowVar.code}: ${rowVar.label}`,
      colLabel: `${colVar.code}: ${colVar.label}`,
      matrix,
      rowValues: activeRowValues,
      colValues: activeColValues,
      rowTotals,
      colTotals,
      validCount,
      chiSquare: parseFloat(chiSquare.toFixed(2)),
      df,
      pValue: parseFloat(pValue.toFixed(4)),
      fisherPValue,
      hasLowExpected,
      cramersV: parseFloat(cramersV.toFixed(3)),
      isSignificant: effectiveP < 0.05,
      oddsRatio,
      relativeRisk,
    };
  }, [rowVarId, colVarId, categoricalVars, questions, filteredResponses]);

  const powerCurveData = useMemo(() => {
    const points: Array<{ n: number; power: number }> = [];
    const zAlpha = alphaLevel === 0.01 ? 2.576 : alphaLevel === 0.05 ? 1.96 : 1.645;

    for (let n = 10; n <= 250; n += 10) {
      const zBeta = effectSize * Math.sqrt(n / 4) - zAlpha;
      const power = normalCdf(zBeta);
      points.push({ n, power: Math.max(0, Math.min(1, power)) });
    }

    const currentZBeta = effectSize * Math.sqrt(totalN / 4) - zAlpha;
    const currentPower = Math.max(0, Math.min(1, normalCdf(currentZBeta)));
    const zTargetBeta =
      targetPower === 0.95 ? 1.645 : targetPower === 0.9 ? 1.282 : targetPower === 0.8 ? 0.842 : 0.524;
    const requiredN = Math.ceil(4 * Math.pow((zAlpha + zTargetBeta) / effectSize, 2));

    return { points, currentPower, requiredN };
  }, [effectSize, alphaLevel, targetPower, totalN]);

  const handleExportSvg = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const cardsHtml = questions
      .map((q, idx) => {
        const stats = getQuestionStats(q);
        if (stats.type === "empty" || stats.type === "text") return "";

        let bodyHtml = "";
        if (stats.type === "categorical" || stats.type === "multichoice") {
          bodyHtml = stats.items
            .map(
              (item) => `
              <div class="bar-row">
                <div class="bar-meta">
                  <span>${FIGURE_EXPORT_ESCAPE(item.label)}</span>
                  <span class="mono">${item.count} (${item.percent}%)</span>
                </div>
                <div class="track"><div class="fill" style="width:${Math.max(2, item.percent)}%;background:${item.color}"></div></div>
              </div>`
            )
            .join("");
        } else if (stats.type === "likert") {
          bodyHtml = `
            <div class="stat-line">Mean ${stats.mean} &middot; SD ${stats.stdDev} &middot; Scale ${q.scaleMin || 1}–${q.scaleMax || 5}</div>
            ${stats.items
              .map(
                (item) => `
                <div class="bar-row">
                  <div class="bar-meta">
                    <span>Score ${item.score}</span>
                    <span class="mono">${item.count} (${item.percent}%)</span>
                  </div>
                  <div class="track"><div class="fill" style="width:${Math.max(2, item.percent)}%;background:#047857"></div></div>
                </div>`
              )
              .join("")}`;
        } else if (stats.type === "number") {
          bodyHtml = `
            <div class="stat-line">
              Mean <strong>${stats.mean}</strong> &middot; Median <strong>${stats.median}</strong> &middot; Min ${stats.min} &middot; Max ${stats.max}
            </div>`;
        }

        return `
          <div class="card">
            <div class="q-meta">Q${idx + 1} &middot; n = ${stats.totalAnswers}</div>
            <div class="q-title">${FIGURE_EXPORT_ESCAPE(q.text)}</div>
            ${bodyHtml}
          </div>`;
      })
      .filter(Boolean)
      .join("");

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${FIGURE_EXPORT_ESCAPE(studyTitle)} — Figures</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .hdr { border-bottom: 1.5px solid #047857; padding-bottom: 10px; margin-bottom: 18px; }
    .brand { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #047857; }
    h1 { font-size: 18px; margin: 4px 0; }
    .sub { font-size: 11.5px; color: #64748b; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px; page-break-inside: avoid; break-inside: avoid; }
    .q-meta { font-size: 10.5px; color: #64748b; font-family: ui-monospace, monospace; margin-bottom: 3px; }
    .q-title { font-size: 13px; font-weight: 600; margin-bottom: 10px; }
    .stat-line { font-size: 11.5px; color: #334155; margin-bottom: 8px; }
    .bar-row { margin-bottom: 7px; }
    .bar-meta { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 3px; }
    .mono { font-family: ui-monospace, monospace; color: #475569; }
    .track { height: 6px; width: 100%; background: #f1f5f9; border-radius: 99px; overflow: hidden; }
    .fill { height: 100%; border-radius: 99px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div class="brand">Tinat Study Analysis</div>
    <h1>${FIGURE_EXPORT_ESCAPE(studyTitle)}</h1>
    <div class="sub">Analyzed Sample N = ${totalN} &middot; Generated ${new Date().toLocaleDateString()}</div>
  </div>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 300);
  };

  const handleCopyThesisAbstract = () => {
    let summaryText = `METHODOLOGY & SAMPLE SUMMARY\n`;
    summaryText += `Study Title: "${studyTitle}"\n`;
    summaryText += `Analyzed Sample Size: N = ${totalN} participants.\n`;
    summaryText += `Data Collection Protocol: Responses gathered and analyzed on Tinat research platform with verified participant consent.\n\n`;
    summaryText += `PRIMARY VARIABLE DISTRIBUTIONS:\n`;

    questions.slice(0, 4).forEach((q, idx) => {
      summaryText += `${idx + 1}. ${q.text}\n`;
      const stats = getQuestionStats(q);
      if (stats.type === "categorical" || stats.type === "multichoice") {
        stats.items.slice(0, 3).forEach((item) => {
          summaryText += `   - ${item.label}: n = ${item.count} (${item.percent}%)\n`;
        });
      } else if (stats.type === "likert") {
        summaryText += `   - Mean Score: ${stats.mean} (SD = ${stats.stdDev})\n`;
      } else if (stats.type === "number") {
        summaryText += `   - Mean: ${stats.mean}, Median: ${stats.median} (Range ${stats.min}–${stats.max})\n`;
      }
    });

    navigator.clipboard.writeText(summaryText);
    toastSuccess("Thesis Abstract Copied!", "Academic results summary copied to clipboard.");
  };

  const handleCreateRecode = () => {
    const srcQ = questions.find((q) => q.id === recodeSourceId);
    if (!srcQ || !recodeName.trim()) return;

    if (srcQ.type === "NUMBER" || srcQ.type === "LINEAR_SCALE") {
      const parsedBins = parseNumericBinsSpec(recodeBinsSpec, recodeCutoff);
      if (parsedBins.length < 2) {
        toastError(
          "Invalid numeric cutoff",
          "Enter at least two ranges (e.g. <25, 25-44, >=45 or Inadequate: <7, Adequate: >=7) or a numeric threshold."
        );
        return;
      }
      setRecodes((prev) => [
        ...prev,
        {
          id: `recode_${Date.now()}`,
          name: recodeName.trim(),
          sourceQuestionId: srcQ.id,
          kind: "numeric_bins",
          bins: parsedBins,
        },
      ]);
    } else {
      const positiveLabel = recodePositiveLabel.trim() || "Target / Positive";
      const referenceLabel = recodeReferenceLabel.trim() || "Reference / Other";
      const cats = getQuestionCategories(srcQ);
      const mapping: Record<string, string> = {};
      cats.forEach((c) => {
        mapping[c] = recodePositiveCats.includes(c) ? positiveLabel : referenceLabel;
      });
      setRecodes((prev) => [
        ...prev,
        {
          id: `recode_${Date.now()}`,
          name: recodeName.trim(),
          sourceQuestionId: srcQ.id,
          kind: "category_map",
          mapping,
          fallbackLabel: referenceLabel,
        },
      ]);
    }
    setRecodeName("");
    setRecodeCutoff("");
    setRecodeBinsSpec("");
    setRecodePositiveCats([]);
    setRecodePositiveLabel("");
    setRecodeReferenceLabel("");
    setShowRecoder(false);
    toastSuccess("Derived variable created", "Now available in Distributions, Table 1, Cross-Tabs, Group Tests, and Logistic Regression.");
  };

  const handleCreateCompositeScore = () => {
    const selectedIds = [...new Set(scoreQuestionIds)];
    if (recodeName.trim().length === 0 || selectedIds.length < 2) {
      toastError("Choose a name and at least two numeric questions to build a score.");
      return;
    }
    if (selectedIds.length > 20) {
      toastError("A score can use at most 20 source questions.");
      return;
    }
    if (recodes.filter((rule) => rule.kind === "composite_score").length >= 50) {
      toastError("A study can include at most 50 operationalized score variables.");
      return;
    }

    const selectedQuestions = selectedIds.map((id) =>
      questions.find((question) => question.id === id)
    );
    if (
      selectedQuestions.some(
        (question) =>
          !question ||
          (question.type !== "NUMBER" && question.type !== "LINEAR_SCALE")
      )
    ) {
      toastError("Composite scores can only use numeric or linear-scale questions.");
      return;
    }

    const validReverseIds = reverseScoreQuestionIds.filter((id) =>
      selectedQuestions.some(
        (question) => question?.id === id && question.type === "LINEAR_SCALE"
      )
    );
    const reverseRanges = Object.fromEntries(
      selectedQuestions
        .filter(
          (question): question is QuestionData =>
            Boolean(question && validReverseIds.includes(question.id))
        )
        .map((question) => [
          question.id,
          { min: question.scaleMin ?? 1, max: question.scaleMax ?? 5 },
        ])
    );

    const newRule: RecodeRule = {
      id: `score_${Date.now()}`,
      name: recodeName.trim(),
      kind: "composite_score",
      sourceQuestionIds: selectedIds,
      method: scoreMethod,
      reverseQuestionIds: validReverseIds,
      reverseRanges,
    };
    setRecodes((prev) => [...prev, newRule]);
    setRecodeName("");
    setScoreQuestionIds([]);
    setReverseScoreQuestionIds([]);
    setShowRecoder(false);
    toastSuccess(
      "Operationalized score created",
      "The score is available in Table 1, group tests, regression, and SPSS export. It is missing if any source item is unanswered."
    );
  };

  const handleExportSpss = async () => {
    if (filteredResponses.length === 0) {
      toastError("No responses in the current analysis cohort to export.");
      return;
    }

    setSpssExporting(true);
    try {
      const response = await fetch(`/api/studies/${studyId}/export/spss`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          includedResponseIds: filteredResponses.map((item) => item.id),
          operationalizedScores: operationalizedExportScores,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(payload?.error || "Could not export the SPSS dataset.");
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `${studyTitle
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "tinat-study"}-cleaned.sav`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      toastSuccess(
        "SPSS dataset downloaded",
        `${filteredResponses.length} responses from the current analysis cohort.`
      );
    } catch (error) {
      toastError(
        "SPSS export failed",
        error instanceof Error ? error.message : "Could not export the SPSS dataset."
      );
    } finally {
      setSpssExporting(false);
    }
  };

  const recodeSourceQ = questions.find((q) => q.id === recodeSourceId);

  return (
    <div className="space-y-5">
      {/* ── Minimal Studio Header & Navigation ──────────────────── */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-lg font-bold tracking-tight text-foreground">Analysis</h3>
            <span className="text-xs font-mono text-muted-foreground">
              N = {totalN}{totalN !== rawN ? ` / ${rawN}` : ""}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowFilterBuilder((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                filterRules.length > 0 || showFilterBuilder
                  ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              Filter{filterRules.length > 0 ? ` (${filterRules.length})` : ""}
            </button>

            <button
              type="button"
              onClick={() => setShowRecoder((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                recodes.length > 0 || showRecoder
                  ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Tags className="h-3.5 w-3.5" />
              Recode / Score{recodes.length > 0 ? ` (${recodes.length})` : ""}
            </button>

            <StudyCustomExportModal
              studyId={studyId}
              studyTitle={studyTitle}
              questions={questions.map((q) => ({
                id: q.id,
                text: q.text,
                type: q.type,
              }))}
              responses={responses.map((r) => ({
                id: r.id,
                respondentCode: r.respondentCode || r.id,
                submittedAt:
                  typeof r.submittedAt === "string"
                    ? r.submittedAt
                    : r.submittedAt.toISOString(),
                answers: r.answers.map((a) => ({
                  questionId: a.questionId,
                  textValue: a.textValue ?? null,
                  numberValue: a.numberValue ?? null,
                })),
              }))}
              initialSelectedResponseIds={filteredResponses.map((r) => r.id)}
              operationalizedScores={operationalizedExportScores}
              buttonLabel="Custom Export"
              buttonClassName="h-8"
            />

            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={showMoreMenu}
                onClick={() => setShowMoreMenu((v) => !v)}
                className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                  excludeIncomplete || excludeFlagged
                    ? "border-amber-600 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
                <span>More</span>
                {(excludeIncomplete || excludeFlagged) && (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                )}
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>

              {showMoreMenu && (
                <div
                  role="menu"
                  aria-label="More analysis actions"
                  className="absolute right-0 z-40 mt-1.5 w-60 overflow-hidden rounded-md border border-border bg-card py-1 shadow-lg"
                >
                  {(qualityAudit.missingRequiredIds.size > 0 || qualityAudit.flaggedIds.size > 0) && (
                    <>
                      <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Cohort Quality
                      </p>
                      {qualityAudit.missingRequiredIds.size > 0 && (
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={excludeIncomplete}
                          onClick={() => {
                            setExcludeIncomplete((value) => !value);
                            setShowMoreMenu(false);
                          }}
                          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted ${
                            excludeIncomplete
                              ? "font-semibold text-amber-700 dark:text-amber-300"
                              : "text-foreground"
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {excludeIncomplete
                              ? `Incomplete excluded (${qualityAudit.missingRequiredIds.size})`
                              : `Exclude incomplete (${qualityAudit.missingRequiredIds.size})`}
                          </span>
                        </button>
                      )}
                      {qualityAudit.flaggedIds.size > 0 && (
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={excludeFlagged}
                          onClick={() => {
                            setExcludeFlagged((v) => !v);
                            setShowMoreMenu(false);
                          }}
                          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted ${
                            excludeFlagged
                              ? "font-semibold text-amber-700 dark:text-amber-300"
                              : "text-foreground"
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {excludeFlagged
                              ? `Cleaned (${qualityAudit.flaggedIds.size})`
                              : `Exclude Flagged (${qualityAudit.flaggedIds.size})`}
                          </span>
                        </button>
                      )}
                      <div className="my-1 border-t border-border" />
                    </>
                  )}

                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Export &amp; Summary
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={spssExporting || filteredResponses.length === 0}
                    onClick={() => {
                      setShowMoreMenu(false);
                      handleExportSpss();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                    title="Export the current cleaned analysis cohort as an SPSS .sav file"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span>{spssExporting ? "Exporting SPSS…" : "Export SPSS (.sav)"}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowMoreMenu(false);
                      handleCopyThesisAbstract();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>Copy Summary</span>
                  </button>
                  {activeTab === "charts" && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMoreMenu(false);
                        handleExportSvg();
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span>Print Figures</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-border" />
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Tools &amp; Reference
                  </p>
                  <Link
                    role="menuitem"
                    href={`/research-tools/graph-builder?studyId=${studyId}`}
                    onClick={() => setShowMoreMenu(false)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-xs text-foreground transition-colors hover:bg-muted"
                  >
                    <BarChart3 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>Graph Builder</span>
                  </Link>
                  <Link
                    role="menuitem"
                    href={`/researcher/studies/${studyId}?view=analysis-guide`}
                    onClick={() => setShowMoreMenu(false)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-xs text-foreground transition-colors hover:bg-muted"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span>Studio guide</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clean Underline Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <div className="flex flex-wrap items-center gap-1 overflow-x-auto no-scrollbar">
            {[
              { id: "charts", label: "Charts" },
              { id: "table1", label: "Table 1 & Cleaning" },
              { id: "contingency", label: "Cross-Tabs (χ²)" },
              { id: "groups", label: "Group Tests" },
              { id: "regression", label: "Regression & OR" },
              { id: "simulation", label: "Power" },
            ].map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id as typeof activeTab)}
                  className={`border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "border-emerald-600 text-foreground font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab === "charts" && (
            <div className="flex items-center gap-1 pb-1.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setMetricDisplay("percent")}
                className={`px-2 py-0.5 rounded-sm ${
                  metricDisplay === "percent" ? "bg-muted text-foreground font-semibold" : "text-muted-foreground"
                }`}
              >
                %
              </button>
              <button
                type="button"
                onClick={() => setMetricDisplay("count")}
                className={`px-2 py-0.5 rounded-sm ${
                  metricDisplay === "count" ? "bg-muted text-foreground font-semibold" : "text-muted-foreground"
                }`}
              >
                #
              </button>
            </div>
          )}
        </div>

        {/* Multi-Rule Filter Builder */}
        {showFilterBuilder && (
          <div className="rounded-md border border-border bg-muted/20 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span>Cohort Filter Rules</span>
                <select
                  value={filterLogic}
                  onChange={(e) => setFilterLogic(e.target.value as "AND" | "OR")}
                  className="rounded border border-border bg-card px-2 py-0.5 text-xs"
                >
                  <option value="AND">Match ALL (AND)</option>
                  <option value="OR">Match ANY (OR)</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFilterRules((prev) => [
                    ...prev,
                    {
                      id: `flt_${Date.now()}`,
                      questionId: questions[0]?.id || "",
                      operator: "equals",
                      value: "",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-3 w-3" /> Add Condition
              </button>
            </div>

            {filterRules.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No conditions added yet. Click &ldquo;Add Condition&rdquo; to filter responses by age, region, or specific answers across all charts and statistical models.
              </p>
            ) : (
              <div className="space-y-2">
                {filterRules.map((rule, idx) => {
                  const rq = questions.find((q) => q.id === rule.questionId);
                  const cats = rq ? getQuestionCategories(rq) : [];
                  return (
                    <div key={rule.id} className="flex flex-wrap items-center gap-2">
                      <select
                        value={rule.questionId}
                        onChange={(e) =>
                          setFilterRules((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, questionId: e.target.value, value: "" } : r
                            )
                          )
                        }
                        className="rounded-md border border-border bg-card px-2 py-1 text-xs max-w-[240px]"
                      >
                        {questions.map((q, qIdx) => (
                          <option key={q.id} value={q.id}>
                            Q{qIdx + 1}: {q.text.slice(0, 32)}
                          </option>
                        ))}
                      </select>

                      <select
                        value={rule.operator}
                        onChange={(e) =>
                          setFilterRules((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, operator: e.target.value as FilterOperator } : r
                            )
                          )
                        }
                        className="rounded-md border border-border bg-card px-2 py-1 text-xs"
                      >
                        <option value="equals">equals</option>
                        <option value="not_equals">not equals</option>
                        <option value="gte">&gt;= (numeric)</option>
                        <option value="lte">&lt;= (numeric)</option>
                        <option value="contains">contains text</option>
                        <option value="is_present">is answered</option>
                        <option value="is_missing">is missing</option>
                      </select>

                      {rule.operator !== "is_present" && rule.operator !== "is_missing" && (
                        cats.length > 0 && (rule.operator === "equals" || rule.operator === "not_equals") ? (
                          <select
                            value={rule.value}
                            onChange={(e) =>
                              setFilterRules((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                              )
                            }
                            className="rounded-md border border-border bg-card px-2 py-1 text-xs"
                          >
                            <option value="">Select value...</option>
                            {cats.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={rule.value}
                            onChange={(e) =>
                              setFilterRules((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                              )
                            }
                            placeholder="Value..."
                            className="rounded-md border border-border bg-card px-2 py-1 text-xs w-36"
                          />
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => setFilterRules((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-muted-foreground hover:text-destructive"
                        aria-label="Remove filter condition"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Variable operationalization controls */}
        {showRecoder && (
          <div className="rounded-md border border-border bg-muted/20 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-foreground">Operationalize a Study Variable</p>
                <p className="text-[11px] text-muted-foreground">
                  Define a derived measure for this analysis. These definitions are not saved to participant responses.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={operationalizationMode === "recode"}
                onClick={() => setOperationalizationMode("recode")}
                className={`rounded-md border px-2.5 py-1.5 text-xs ${
                  operationalizationMode === "recode"
                    ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                Group or recode one item
              </button>
              <button
                type="button"
                aria-pressed={operationalizationMode === "score"}
                onClick={() => setOperationalizationMode("score")}
                className={`rounded-md border px-2.5 py-1.5 text-xs ${
                  operationalizationMode === "score"
                    ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                Build a numeric score
              </button>
            </div>

            <div className="max-w-sm">
              <label className="text-[11px] font-medium block mb-1">New Variable Name</label>
              <input
                type="text"
                value={recodeName}
                onChange={(e) => setRecodeName(e.target.value)}
                maxLength={80}
                placeholder="e.g. Health literacy score"
                className="w-full rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
              />
            </div>

            {operationalizationMode === "recode" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-medium block mb-1">Source Question</label>
                  <select
                    value={recodeSourceId}
                    onChange={(e) => {
                      setRecodeSourceId(e.target.value);
                      setRecodePositiveCats([]);
                    }}
                    className="w-full rounded-md border border-border bg-card px-2 py-1.5 text-xs"
                  >
                    {questions.map((q, idx) => (
                      <option key={q.id} value={q.id}>
                        Q{idx + 1}: {q.text.slice(0, 60)}
                      </option>
                    ))}
                  </select>
                </div>

                {recodeSourceQ && (recodeSourceQ.type === "NUMBER" || recodeSourceQ.type === "LINEAR_SCALE") ? (
                  <div>
                    <label className="text-[11px] font-medium block mb-1">
                      Bins / cutoffs (e.g. Insufficient: &lt;7, Adequate: &gt;=7)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={recodeBinsSpec}
                        onChange={(e) => setRecodeBinsSpec(e.target.value)}
                        placeholder="e.g. <25, 25-44, >=45"
                        className="flex-1 rounded-md border border-border bg-card px-2 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="number"
                        value={recodeCutoff}
                        onChange={(e) => setRecodeCutoff(e.target.value)}
                        placeholder="Cutoff"
                        title="Quick binary threshold cutoff"
                        className="w-20 rounded-md border border-border bg-card px-2 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div>
                      <label className="text-[11px] font-medium block mb-1">
                        Options Mapped to Target Category
                      </label>
                      <div className="max-h-24 overflow-y-auto rounded-md border border-border bg-card p-1.5 space-y-1">
                        {(recodeSourceQ ? getQuestionCategories(recodeSourceQ) : []).map((cat) => (
                          <label key={cat} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={recodePositiveCats.includes(cat)}
                              onChange={(e) =>
                                setRecodePositiveCats((prev) =>
                                  e.target.checked ? [...prev, cat] : prev.filter((x) => x !== cat)
                                )
                              }
                              className="accent-emerald-600"
                            />
                            <span className="truncate">{cat}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={recodePositiveLabel}
                        onChange={(e) => setRecodePositiveLabel(e.target.value)}
                        placeholder="Target / Positive"
                        className="rounded-md border border-border bg-card px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={recodeReferenceLabel}
                        onChange={(e) => setRecodeReferenceLabel(e.target.value)}
                        placeholder="Reference / Other"
                        className="rounded-md border border-border bg-card px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-muted-foreground">
                  Select 2–20 numeric or linear-scale items. A score is left missing unless every selected item is answered.
                </p>
                <div className="max-h-52 overflow-y-auto rounded-md border border-border bg-card p-2 space-y-1.5">
                  {questions
                    .filter((question) => question.type === "NUMBER" || question.type === "LINEAR_SCALE")
                    .map((question) => {
                      const questionIndex = questions.findIndex((item) => item.id === question.id);
                      const selected = scoreQuestionIds.includes(question.id);
                      const reversed = reverseScoreQuestionIds.includes(question.id);
                      return (
                        <div key={question.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                          <label className="flex min-w-0 flex-1 items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={selected}
                              disabled={!selected && scoreQuestionIds.length >= 20}
                              onChange={(event) => {
                                setScoreQuestionIds((current) =>
                                  event.target.checked
                                    ? [...current, question.id]
                                    : current.filter((id) => id !== question.id)
                                );
                                if (!event.target.checked) {
                                  setReverseScoreQuestionIds((current) =>
                                    current.filter((id) => id !== question.id)
                                  );
                                }
                              }}
                              className="accent-emerald-600"
                            />
                            <span className="truncate">Q{questionIndex + 1}: {question.text}</span>
                          </label>
                          {selected && question.type === "LINEAR_SCALE" && (
                            <label className="flex items-center gap-1 text-muted-foreground">
                              <input
                                type="checkbox"
                                checked={reversed}
                                onChange={(event) =>
                                  setReverseScoreQuestionIds((current) =>
                                    event.target.checked
                                      ? [...current, question.id]
                                      : current.filter((id) => id !== question.id)
                                  )
                                }
                                className="accent-emerald-600"
                              />
                              Reverse code
                            </label>
                          )}
                        </div>
                      );
                    })}
                  {questions.every((question) => question.type !== "NUMBER" && question.type !== "LINEAR_SCALE") && (
                    <p className="text-muted-foreground">This study has no numeric or linear-scale questions.</p>
                  )}
                </div>
                <label className="flex items-center gap-2 text-[11px] font-medium">
                  Score calculation
                  <select
                    value={scoreMethod}
                    onChange={(event) => setScoreMethod(event.target.value as "sum" | "mean")}
                    className="rounded-md border border-border bg-card px-2 py-1"
                  >
                    <option value="mean">Mean of selected items</option>
                    <option value="sum">Sum of selected items</option>
                  </select>
                </label>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <div className="flex flex-wrap gap-1.5">
                {recodes.map((r) => (
                  <Badge key={r.id} variant="secondary" className="gap-1 text-[11px]">
                    {r.name}
                    <button
                      type="button"
                      onClick={() => setRecodes((prev) => prev.filter((item) => item.id !== r.id))}
                      className="hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                onClick={
                  operationalizationMode === "score"
                    ? handleCreateCompositeScore
                    : handleCreateRecode
                }
                disabled={
                  !recodeName.trim() ||
                  (operationalizationMode === "score" &&
                    (scoreQuestionIds.length < 2 ||
                      scoreQuestionIds.length > 20 ||
                      recodes.filter((rule) => rule.kind === "composite_score").length >= 50))
                }
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {operationalizationMode === "score" ? "Create Score Variable" : "Create Recoded Variable"}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── Active Click-to-Stratify Cohort Pill ─────────────────── */}
      {filterQuestionId && filterValue && (
        <div className="flex items-center justify-between p-3 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong>Active Cohort Stratification:</strong> Filtered by{" "}
              <code className="bg-emerald-500/20 px-1.5 py-0.5 rounded font-bold font-mono">
                {questions.find((q) => q.id === filterQuestionId)?.text.slice(0, 30)}... = &ldquo;{filterValue}&rdquo;
              </code>{" "}
              ({totalN} of {rawN} participants)
            </span>
          </div>
          <button
            onClick={() => {
              setFilterQuestionId(null);
              setFilterValue(null);
            }}
            className="flex items-center gap-1 font-semibold hover:underline"
          >
            <X className="w-3.5 h-3.5" />
            Clear Filter
          </button>
        </div>
      )}

      {/* ── TAB 1: Figures & Charts ────────────────────────────── */}
      {activeTab === "charts" && (
        <div ref={containerRef} className="space-y-6">
          <ResponseVolumeChart data={responseTrend} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {questions.map((q, idx) => {
              const stats = getQuestionStats(q);

              if (stats.type === "categorical" || stats.type === "multichoice") {
                return (
                  <QuestionChartCard
                    key={q.id}
                    questionId={q.id}
                    questionText={q.text}
                    questionType={q.type}
                    figureIndex={idx + 1}
                    studyTitle={studyTitle}
                    items={stats.items}
                    totalAnswers={stats.totalAnswers}
                    totalStudyN={totalN}
                    filterQuestionId={filterQuestionId}
                    filterValue={filterValue}
                    onStratify={(questionId, label) => {
                      if (filterQuestionId === questionId && filterValue === label) {
                        setFilterQuestionId(null);
                        setFilterValue(null);
                      } else {
                        setFilterQuestionId(questionId);
                        setFilterValue(label);
                      }
                    }}
                  />
                );
              }

              if (stats.type === "likert") {
                return (
                  <Card key={q.id} className="border-border/80 bg-card shadow-none">
                    <CardHeader className="pb-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground mb-1">
                            <span className="font-mono font-semibold">Q{idx + 1}</span>
                            <span>&middot;</span>
                            <span>n = {stats.totalAnswers}</span>
                            <span>&middot;</span>
                            <span className="font-mono text-foreground">
                              Mean {stats.mean} (SD {stats.stdDev})
                            </span>
                          </div>
                          <CardTitle className="text-sm font-semibold text-foreground line-clamp-2 leading-snug">
                            {q.text}
                          </CardTitle>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="pt-1 pb-4 space-y-2.5">
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>{q.scaleMin || 1}: {stats.minLabel}</span>
                        <span>{q.scaleMax || 5}: {stats.maxLabel}</span>
                      </div>

                      <div className="space-y-2">
                        {stats.items.map((item) => (
                          <div key={item.score} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium text-foreground">Score {item.score}</span>
                              <span className="text-muted-foreground font-mono text-[11px]">
                                {metricDisplay === "percent" ? `${item.percent}% (${item.count})` : `${item.count} (${item.percent}%)`}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                                style={{
                                  width: `${item.percent}%`,
                                  opacity: 0.35 + item.score * 0.13,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                );
              }

              if (stats.type === "number") {
                return (
                  <Card key={q.id} className="border-border/80 bg-card shadow-none">
                    <CardHeader className="pb-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground mb-1 flex-wrap">
                          <span className="font-mono font-semibold">Q{idx + 1}</span>
                          <span>&middot;</span>
                          <span>n = {stats.totalAnswers}</span>
                          <span>&middot;</span>
                          <span className="font-mono text-foreground">
                            Mean {stats.mean} &middot; Median {stats.median} &middot; Range {stats.min}–{stats.max}
                          </span>
                        </div>
                        <CardTitle className="text-sm font-semibold text-foreground line-clamp-2 leading-snug">
                          {q.text}
                        </CardTitle>
                      </div>
                    </CardHeader>

                    <CardContent className="pt-1 pb-4">
                      <NumericDistributionChart values={stats.values} />
                    </CardContent>
                  </Card>
                );
              }

              return null;
            })}
          </div>

          {variables.some((v) => v.isRecoded) && (
            <div className="space-y-3 pt-2 border-t border-border">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Operationalized &amp; Derived Variables
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {variables
                  .filter((v) => v.isRecoded)
                  .map((v, recIdx) => {
                    if (v.kind === "numeric") {
                      const vals = filteredResponses
                        .map((resp) => resolveVariableNumericValue(resp, v))
                        .filter((n): n is number => n !== null);
                      if (vals.length === 0) return null;
                      const sorted = [...vals].sort((a, b) => a - b);
                      const sum = vals.reduce((acc, n) => acc + n, 0);
                      const meanVal = (sum / vals.length).toFixed(2);
                      const mid = Math.floor(sorted.length / 2);
                      const medianVal =
                        sorted.length % 2 === 0
                          ? (sorted[mid - 1] + sorted[mid]) / 2
                          : sorted[mid];
                      return (
                        <Card key={v.id} className="border-border/80 bg-card shadow-none">
                          <CardHeader className="pb-2.5">
                            <div className="flex items-center gap-2 text-[11px] text-muted-foreground mb-1 flex-wrap">
                              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">{v.code}</span>
                              <span>&middot;</span>
                              <span>n = {vals.length}</span>
                              <span>&middot;</span>
                              <span className="font-mono text-foreground">
                                Mean {meanVal} &middot; Median {medianVal} &middot; Range {sorted[0]}–{sorted[sorted.length - 1]}
                              </span>
                            </div>
                            <CardTitle className="text-sm font-semibold text-foreground">{v.label}</CardTitle>
                          </CardHeader>
                          <CardContent className="pt-1 pb-4">
                            <NumericDistributionChart values={vals} />
                          </CardContent>
                        </Card>
                      );
                    }

                    const counts = new Map<string, number>();
                    (v.categories || []).forEach((cat) => counts.set(cat, 0));
                    let totalAnswered = 0;
                    filteredResponses.forEach((resp) => {
                      const label = resolveVariableCategoricalValue(resp, v, questions);
                      if (label) {
                        totalAnswered++;
                        counts.set(label, (counts.get(label) || 0) + 1);
                      }
                    });
                    const items = Array.from(counts.entries()).map(([label, count], idx) => ({
                      label,
                      count,
                      percent: totalAnswered > 0 ? Math.round((count / totalAnswered) * 100) : 0,
                      color: PALETTE[idx % PALETTE.length],
                    }));
                    return (
                      <QuestionChartCard
                        key={v.id}
                        questionId={v.id}
                        questionText={`${v.code}: ${v.label}`}
                        questionType="OPERATIONALIZED"
                        figureIndex={questions.length + recIdx + 1}
                        studyTitle={studyTitle}
                        items={items}
                        totalAnswers={totalAnswered}
                        totalStudyN={totalN}
                        filterQuestionId={null}
                        filterValue={null}
                        onStratify={() => {}}
                      />
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: Table 1, Cleaning & Codebook ────────────────── */}
      {activeTab === "table1" && (
        <StudyCleaningAndTable1Panel
          studyTitle={studyTitle}
          questions={questions}
          variables={variables}
          variableMeta={variableMeta}
          recodes={recodes}
          onUpdateVariableMeta={(questionId, nextMeta) =>
            setVariableMeta((prev) => ({
              ...prev,
              [questionId]: nextMeta,
            }))
          }
          allResponses={responses}
          filteredResponses={filteredResponses}
          qualityAudit={qualityAudit}
          excludedIds={manualExcludedIds}
          includedResponseIds={new Set(filteredResponses.map((response) => response.id))}
          onToggleExcludeId={(id) =>
            setManualExcludedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            })
          }
          onResetExcludedIds={() => setManualExcludedIds(new Set())}
        />
      )}

      {/* ── TAB 3: Contingency Matrix & Hypothesis Testing ──────── */}
      {activeTab === "contingency" && (
        <Card className="border-border shadow-xs">
          <CardHeader className="border-b border-border bg-muted/20 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs">
                    Hypothesis Testing
                  </Badge>
                  <span className="text-xs text-muted-foreground">Pearson&rsquo;s χ², Fisher&rsquo;s Exact &amp; Odds Ratio</span>
                </div>
                <CardTitle className="text-lg font-bold text-foreground">
                  Cross-Tabulation &amp; Contingency Matrix
                </CardTitle>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-medium">Row:</span>
                  <select
                    value={rowVarId}
                    onChange={(e) => setRowVarId(e.target.value)}
                    className="bg-card border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-medium max-w-[200px]"
                  >
                    {categoricalVars.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code}: {v.label.slice(0, 32)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-medium">Column:</span>
                  <select
                    value={colVarId}
                    onChange={(e) => setColVarId(e.target.value)}
                    className="bg-card border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-medium max-w-[200px]"
                  >
                    {categoricalVars.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code}: {v.label.slice(0, 32)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-6">
            {contingencyResult && !contingencyResult.insufficient ? (
              <>
                <div
                  className={`p-4 rounded-md border flex items-start gap-3.5 ${
                    contingencyResult.isSignificant
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
                      : "bg-muted/40 border-border text-foreground"
                  }`}
                >
                  {contingencyResult.isSignificant ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm">
                        {contingencyResult.isSignificant
                          ? "Statistically Significant Association (p < 0.05)"
                          : "No Statistically Significant Association (p ≥ 0.05)"}
                      </span>
                      <Badge variant="outline" className="font-mono text-xs">
                        χ² = {contingencyResult.chiSquare}, df = {contingencyResult.df}, p = {contingencyResult.pValue}
                      </Badge>
                      {contingencyResult.fisherPValue !== null && (
                        <Badge variant="outline" className="font-mono text-xs">
                          Fisher Exact p = {contingencyResult.fisherPValue}
                        </Badge>
                      )}
                      <Badge variant="secondary" className="font-mono text-xs">
                        Cramér&rsquo;s V = {contingencyResult.cramersV}
                      </Badge>
                      {contingencyResult.oddsRatio && (
                        <Badge className="bg-emerald-600 text-white text-xs font-mono">
                          OR = {contingencyResult.oddsRatio.value} [95% CI: {contingencyResult.oddsRatio.ciLower}–{contingencyResult.oddsRatio.ciUpper}]
                        </Badge>
                      )}
                      {contingencyResult.relativeRisk !== null && (
                        <Badge variant="outline" className="font-mono text-xs">
                          RR = {contingencyResult.relativeRisk}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs opacity-90 leading-relaxed">
                      {contingencyResult.hasLowExpected
                        ? "Expected cell count < 5 detected in at least one cell; Fisher's Exact p-value is recommended for 2×2 inference."
                        : `Analyzed N = ${contingencyResult.validCount} complete observations between "${contingencyResult.rowLabel.slice(0, 40)}" and "${contingencyResult.colLabel.slice(0, 40)}".`}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-muted/50 border-b border-border text-xs uppercase font-semibold text-muted-foreground">
                      <tr>
                        <th className="p-3 border-r border-border">
                          {contingencyResult.rowLabel.slice(0, 26)} \ {contingencyResult.colLabel.slice(0, 26)}
                        </th>
                        {contingencyResult.colValues.map((c) => (
                          <th key={c} className="p-3 text-center border-r border-border">{c}</th>
                        ))}
                        <th className="p-3 text-center font-bold">Total Row</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {contingencyResult.rowValues.map((r) => (
                        <tr key={r} className="hover:bg-muted/20">
                          <td className="p-3 font-semibold text-foreground border-r border-border bg-muted/10">{r}</td>
                          {contingencyResult.colValues.map((c) => {
                            const count = contingencyResult.matrix[r][c];
                            const rowTotal = contingencyResult.rowTotals[r] || 1;
                            const pct = Math.round((count / rowTotal) * 100);
                            return (
                              <td
                                key={c}
                                className="p-3 text-center border-r border-border font-mono"
                                style={{
                                  backgroundColor:
                                    count > 0 ? `rgba(16, 185, 129, ${0.08 + (pct / 100) * 0.42})` : undefined,
                                }}
                              >
                                <span className="font-bold text-foreground">{count}</span>
                                <span className="text-xs text-muted-foreground block">({pct}%)</span>
                              </td>
                            );
                          })}
                          <td className="p-3 text-center font-mono font-bold bg-muted/10">{contingencyResult.rowTotals[r]}</td>
                        </tr>
                      ))}
                      <tr className="bg-muted/30 font-bold border-t-2 border-border">
                        <td className="p-3 border-r border-border">Total Column</td>
                        {contingencyResult.colValues.map((c) => (
                          <td key={c} className="p-3 text-center border-r border-border font-mono">{contingencyResult.colTotals[c]}</td>
                        ))}
                        <td className="p-3 text-center font-mono text-primary">{contingencyResult.validCount}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-muted-foreground text-sm">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground/60" />
                Select two distinct categorical or recoded variables above to calculate Cross-Tabulation, χ², Fisher&rsquo;s Exact, and Odds Ratio.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── TAB 4: Group Comparisons ───────────────────────────── */}
      {activeTab === "groups" && (
        <StudyInferentialPanel
          mode="groups"
          questions={questions}
          variables={variables}
          filteredResponses={filteredResponses}
        />
      )}

      {/* ── TAB 5: Correlation & Regression ────────────────────── */}
      {activeTab === "regression" && (
        <StudyInferentialPanel
          mode="regression"
          questions={questions}
          variables={variables}
          filteredResponses={filteredResponses}
        />
      )}

      {/* ── TAB 6: Sample Size & Statistical Power Simulator ──── */}
      {activeTab === "simulation" && (
        <Card className="border-border shadow-xs">
          <CardHeader className="border-b border-border bg-muted/20 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-primary/10 text-primary dark:text-blue-400 border-primary/30 text-xs">
                    Study Power Simulator
                  </Badge>
                  <span className="text-xs text-muted-foreground">Prospective Planning (2-group equal-allocation z-approx, Total N)</span>
                </div>
                <CardTitle className="text-lg font-bold text-foreground">
                  Statistical Power &amp; Sample Size Curve
                </CardTitle>
              </div>
              <Badge variant="outline" className="text-xs">
                Active Cohort: {totalN} / {participantTarget} participants
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-md bg-muted/30 border border-border">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Anticipated Effect Size (Cohen&rsquo;s d):</span>
                  <span className="font-mono text-primary font-bold">{effectSize.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="1.2"
                  step="0.05"
                  value={effectSize}
                  onChange={(e) => setEffectSize(parseFloat(e.target.value))}
                  className="w-full accent-primary"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Small (0.2)</span>
                  <span>Medium (0.5)</span>
                  <span>Large (0.8+)</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Type I Error Rate (α):</span>
                  <span className="font-mono text-primary font-bold">{alphaLevel}</span>
                </div>
                <div className="flex gap-2">
                  {[0.01, 0.05, 0.1].map((val) => (
                    <button
                      key={val}
                      onClick={() => setAlphaLevel(val)}
                      className={`flex-1 py-1 rounded-lg text-xs font-medium border transition-all ${
                        alphaLevel === val
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      α = {val}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">Standard medical research threshold is α = 0.05</p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Target Statistical Power:</span>
                  <span className="font-mono text-primary font-bold">{Math.round(targetPower * 100)}%</span>
                </div>
                <div className="flex gap-2">
                  {[0.7, 0.8, 0.9, 0.95].map((val) => (
                    <button
                      key={val}
                      onClick={() => setTargetPower(val)}
                      className={`flex-1 py-1 rounded-lg text-xs font-medium border transition-all ${
                        targetPower === val
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {Math.round(val * 100)}%
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">80% is standard; 90% is high rigor</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-md border border-border bg-card text-center">
                <span className="text-[11px] uppercase font-bold text-muted-foreground">Current Statistical Power</span>
                <div
                  className={`text-2xl font-bold mt-1 ${
                    powerCurveData.currentPower >= 0.8
                      ? "text-emerald-500"
                      : powerCurveData.currentPower >= 0.6
                      ? "text-amber-500"
                      : "text-red-500"
                  }`}
                >
                  {Math.round(powerCurveData.currentPower * 100)}%
                </div>
                <span className="text-[11px] text-muted-foreground">with active cohort N = {totalN}</span>
              </div>

              <div className="p-3 rounded-md border border-border bg-card text-center">
                <span className="text-[11px] uppercase font-bold text-muted-foreground">Required Sample Size (N)</span>
                <div className="text-2xl font-bold text-primary mt-1">{powerCurveData.requiredN}</div>
                <span className="text-[11px] text-muted-foreground">for {Math.round(targetPower * 100)}% power at d = {effectSize}</span>
              </div>

              <div className="p-3 rounded-md border border-border bg-card text-center">
                <span className="text-[11px] uppercase font-bold text-muted-foreground">Study Power Status</span>
                <div className="text-sm font-bold mt-2">
                  {totalN >= powerCurveData.requiredN ? (
                    <span className="text-emerald-500 flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> Adequately Powered
                    </span>
                  ) : (
                    <span className="text-amber-500 flex items-center justify-center gap-1">
                      <AlertCircle className="w-4 h-4" /> Need +{powerCurveData.requiredN - totalN} more
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {totalN >= powerCurveData.requiredN
                    ? "Sufficient to detect target effect"
                    : "Risk of Type II false-negative error"}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-md border border-border bg-card">
              <h4 className="text-xs font-bold text-foreground mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                Power vs. Sample Size Curve (α = {alphaLevel}, d = {effectSize})
              </h4>

              <div className="w-full h-56 relative">
                <svg viewBox="0 0 500 200" className="w-full h-full overflow-visible">
                  {[0, 0.25, 0.5, 0.75, 0.8, 1.0].map((level) => {
                    const y = 180 - level * 160;
                    return (
                      <g key={level}>
                        <line
                          x1="40"
                          y1={y}
                          x2="480"
                          y2={y}
                          stroke={level === 0.8 ? "#10b981" : "currentColor"}
                          strokeOpacity={level === 0.8 ? 0.6 : 0.1}
                          strokeDasharray={level === 0.8 ? "4 4" : undefined}
                          strokeWidth="1"
                        />
                        <text x="32" y={y + 3} fontSize="9" fill="currentColor" opacity="0.5" textAnchor="end">
                          {Math.round(level * 100)}%
                        </text>
                      </g>
                    );
                  })}

                  <path
                    d={powerCurveData.points
                      .map((pt, i) => {
                        const x = 40 + ((pt.n - 10) / 240) * 440;
                        const y = 180 - pt.power * 160;
                        return `${i === 0 ? "M" : "L"} ${x} ${y}`;
                      })
                      .join(" ")}
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="2.5"
                  />

                  {(() => {
                    const currentX = 40 + (Math.min(250, Math.max(10, totalN)) - 10) / 240 * 440;
                    const currentY = 180 - powerCurveData.currentPower * 160;
                    return (
                      <g>
                        <line x1={currentX} y1="20" x2={currentX} y2="180" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="3 3" />
                        <circle cx={currentX} cy={currentY} r="5" fill="#ef4444" />
                        <text x={currentX} y={Math.max(15, currentY - 10)} fontSize="10" fontWeight="bold" fill="#ef4444" textAnchor="middle">
                          Cohort N={totalN} ({Math.round(powerCurveData.currentPower * 100)}%)
                        </text>
                      </g>
                    );
                  })()}

                  {[10, 50, 100, 150, 200, 250].map((nVal) => {
                    const x = 40 + ((nVal - 10) / 240) * 440;
                    return (
                      <text key={nVal} x={x} y="196" fontSize="9" fill="currentColor" opacity="0.5" textAnchor="middle">
                        N={nVal}
                      </text>
                    );
                  })}
                </svg>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
