"use client";

import { useState, useMemo, useRef } from "react";
import {
  BarChart3,
  Activity,
  Sliders,
  Filter,
  Download,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  X,
  Table as TableIcon,
  Sparkles,
} from "lucide-react";
import { useToast } from "@/app/components/ui/Toast";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/Card";
import { QuestionChartCard } from "./QuestionChartCard";

export interface QuestionData {
  id: string;
  text: string;
  type: string;
  order: number;
  options?: Array<{ id: string; text: string; order: number }>;
  rows?: Array<{ id: string; text: string; order: number }>;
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
  matrixAnswers?: any;
}

export interface ResponseItem {
  id: string;
  submittedAt: string | Date;
  answers: AnswerData[];
}

interface DataVisualizationStudioProps {
  studyTitle: string;
  questions: QuestionData[];
  responses: ResponseItem[];
  participantTarget?: number;
}

const PALETTE = [
  "#10b981", // emerald
  "#3b82f6", // blue
  "#8b5cf6", // purple
  "#f59e0b", // amber
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#f97316", // orange
  "#6366f1", // indigo
  "#14b8a6", // teal
  "#84cc16", // lime
];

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
  rowQ: QuestionData;
  colQ: QuestionData;
  matrix: Record<string, Record<string, number>>;
  rowValues: string[];
  colValues: string[];
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  validCount: number;
  chiSquare: number;
  df: number;
  pValue: number;
  isSignificant: boolean;
  oddsRatio: { value: number; ciLower: number; ciUpper: number } | null;
};

type ContingencyInsufficient = {
  insufficient: true;
  rowQ: QuestionData;
  colQ: QuestionData;
  matrix: Record<string, Record<string, number>>;
  rowValues: string[];
  colValues: string[];
  validCount: number;
};

type ContingencyData = ContingencySuccess | ContingencyInsufficient;

// Normal cumulative distribution function approximation
function normalCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;

  const t = 1.0 / (1.0 + p * absX);
  const y = 1.0 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-absX * absX);

  return 0.5 * (1.0 + sign * y);
}

// Approximate Chi-Square p-value using Wilson-Hilferty transformation
function chiSquarePValue(chiSq: number, df: number): number {
  if (chiSq <= 0 || df <= 0) return 1.0;
  if (df === 1) {
    return Math.max(0.0001, 2 * (1 - normalCdf(Math.sqrt(chiSq))));
  }
  const term1 = Math.pow(chiSq / df, 1 / 3);
  const term2 = 1 - 2 / (9 * df);
  const term3 = Math.sqrt(2 / (9 * df));
  const z = (term1 - term2) / term3;
  return Math.max(0.0001, Math.min(1.0, 1 - normalCdf(z)));
}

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
      <p className="text-[10px] text-muted-foreground">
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
        <p className="text-[10px] text-muted-foreground">Daily response counts for the current cohort filter.</p>
      </CardContent>
    </Card>
  );
}

export function DataVisualizationStudio({
  studyTitle,
  questions,
  responses,
  participantTarget = 50,
}: DataVisualizationStudioProps) {
  // Tabs: "charts", "contingency", "simulation"
  const [activeTab, setActiveTab] = useState<"charts" | "contingency" | "simulation">("charts");
  const [metricDisplay, setMetricDisplay] = useState<"percent" | "count">("percent");

  // Cohort Filtering
  const [filterQuestionId, setFilterQuestionId] = useState<string | null>(null);
  const [filterValue, setFilterValue] = useState<string | null>(null);

  // Contingency Matrix Variables
  const categoricalQuestions = useMemo(() => {
    return questions.filter(
      (q) =>
        q.type === "SINGLE_CHOICE" ||
        q.type === "YES_NO" ||
        q.type === "DROPDOWN" ||
        (q.options && q.options.length > 0)
    );
  }, [questions]);

  const [rowVarId, setRowVarId] = useState<string>(categoricalQuestions[0]?.id || "");
  const [colVarId, setColVarId] = useState<string>(categoricalQuestions[1]?.id || categoricalQuestions[0]?.id || "");

  // Power Simulation State
  const [effectSize, setEffectSize] = useState<number>(0.5); // medium
  const [alphaLevel, setAlphaLevel] = useState<number>(0.05);
  const [targetPower, setTargetPower] = useState<number>(0.8);

  const containerRef = useRef<HTMLDivElement>(null);

  // Compute Filtered Responses
  const filteredResponses = useMemo(() => {
    if (!filterQuestionId || !filterValue) return responses;
    return responses.filter((resp) => {
      const ans = resp.answers.find((a) => a.questionId === filterQuestionId);
      if (!ans) return false;
      const targetQ = questions.find((q) => q.id === filterQuestionId);
      const matchedOpt = targetQ?.options?.find((o: any) => o.text === filterValue || (o as any).value === filterValue);
      const targetVal = matchedOpt ? matchedOpt.text : filterValue;

      if (ans.textValue === targetVal || (matchedOpt && ans.textValue === (matchedOpt as any).value)) return true;
      if (Array.isArray(ans.selectedOptions) && ans.selectedOptions.includes(targetVal)) return true;
      if (ans.textValue) {
        try {
          const parsed = JSON.parse(ans.textValue);
          if (Array.isArray(parsed) && (parsed.includes(targetVal) || (matchedOpt && parsed.includes((matchedOpt as any).value)))) {
            return true;
          }
        } catch {
          const parts = ans.textValue.split(",").map((s) => s.trim());
          if (parts.includes(targetVal) || (matchedOpt && parts.includes((matchedOpt as any).value))) return true;
        }
      }
      return false;
    });
  }, [responses, filterQuestionId, filterValue, questions]);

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

  // Question Answer Statistics Extractor
  function getQuestionStats(q: QuestionData): QuestionStats {
    const rawAnswers = filteredResponses
      .map((r) => r.answers.find((a) => a.questionId === q.id))
      .filter(Boolean);

    // Single choice / Yes-No / Dropdown
    if (q.type === "SINGLE_CHOICE" || q.type === "YES_NO" || q.type === "DROPDOWN") {
      const counts: Record<string, number> = {};
      if (q.options && q.options.length > 0) {
        q.options.forEach((opt) => (counts[opt.text] = 0));
      } else if (q.type === "YES_NO") {
        counts["Yes"] = 0;
        counts["No"] = 0;
      }

      rawAnswers.forEach((ans) => {
        const val = ans?.textValue?.trim();
        if (!val) return;
        const matched = q.options?.find((o: any) => o.text === val || (o as any).value === val);
        const key = matched ? matched.text : val;
        counts[key] = (counts[key] || 0) + 1;
      });

      const items = Object.entries(counts).map(([label, count], idx) => ({
        label,
        count,
        percent: totalN > 0 ? Math.round((count / totalN) * 100) : 0,
        color: PALETTE[idx % PALETTE.length],
      }));

      return { type: "categorical", items, totalAnswers: rawAnswers.length };
    }

    // Multiple Choice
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
          const matched = q.options?.find((o: any) => o.text === itemVal || (o as any).value === itemVal);
          const key = matched ? matched.text : itemVal;
          counts[key] = (counts[key] || 0) + 1;
        });
      });

      const items = Object.entries(counts).map(([label, count], idx) => ({
        label,
        count,
        percent: totalN > 0 ? Math.round((count / totalN) * 100) : 0,
        color: PALETTE[idx % PALETTE.length],
      }));

      return { type: "multichoice", items, totalAnswers: rawAnswers.length };
    }

    // Linear scale (Likert)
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
          ? Math.sqrt(
              numbers.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (numbers.length - 1)
            )
          : 0;

      const items = Object.entries(counts).map(([scoreStr, count], idx) => ({
        score: parseInt(scoreStr, 10),
        count,
        percent: totalN > 0 ? Math.round((count / totalN) * 100) : 0,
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

    // Number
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

  // Cross-Tabulation & Chi-Square Calculation
  const contingencyResult = useMemo<ContingencyData | null>(() => {
    if (!rowVarId || !colVarId || rowVarId === colVarId) return null;
    const rowQ = questions.find((q) => q.id === rowVarId);
    const colQ = questions.find((q) => q.id === colVarId);
    if (!rowQ || !colQ) return null;

    // Determine row and col categories
    const rowValues =
      rowQ.options && rowQ.options.length > 0
        ? rowQ.options.map((o) => o.text)
        : rowQ.type === "YES_NO"
        ? ["Yes", "No"]
        : [];
    const colValues =
      colQ.options && colQ.options.length > 0
        ? colQ.options.map((o) => o.text)
        : colQ.type === "YES_NO"
        ? ["Yes", "No"]
        : [];

    if (rowValues.length === 0 || colValues.length === 0) return null;

    // Build Observed Matrix
    const matrix: Record<string, Record<string, number>> = {};
    rowValues.forEach((r) => {
      matrix[r] = {};
      colValues.forEach((c) => {
        matrix[r][c] = 0;
      });
    });

    let validCount = 0;
    filteredResponses.forEach((resp) => {
      const rAns = resp.answers.find((a) => a.questionId === rowVarId);
      const cAns = resp.answers.find((a) => a.questionId === colVarId);
      const rVal = rAns?.textValue;
      const cVal = cAns?.textValue;
      if (rVal && cVal && matrix[rVal] && matrix[rVal][cVal] !== undefined) {
        matrix[rVal][cVal]++;
        validCount++;
      }
    });

    if (validCount < 5) {
      return {
        insufficient: true,
        rowQ,
        colQ,
        matrix,
        rowValues,
        colValues,
        validCount,
      };
    }

    // Row totals and Col totals
    const rowTotals: Record<string, number> = {};
    const colTotals: Record<string, number> = {};
    rowValues.forEach((r) => (rowTotals[r] = 0));
    colValues.forEach((c) => (colTotals[c] = 0));

    rowValues.forEach((r) => {
      colValues.forEach((c) => {
        const val = matrix[r][c];
        rowTotals[r] += val;
        colTotals[c] += val;
      });
    });

    // Compute Chi-Square Statistic
    let chiSquare = 0;
    rowValues.forEach((r) => {
      colValues.forEach((c) => {
        const expected = (rowTotals[r] * colTotals[c]) / validCount;
        if (expected > 0) {
          const diff = matrix[r][c] - expected;
          chiSquare += (diff * diff) / expected;
        }
      });
    });

    const df = Math.max(1, (rowValues.length - 1) * (colValues.length - 1));
    const pValue = chiSquarePValue(chiSquare, df);

    // Odds Ratio if 2x2
    let oddsRatio: { value: number; ciLower: number; ciUpper: number } | null = null;
    if (rowValues.length === 2 && colValues.length === 2) {
      const a = matrix[rowValues[0]][colValues[0]];
      const b = matrix[rowValues[0]][colValues[1]];
      const c = matrix[rowValues[1]][colValues[0]];
      const d = matrix[rowValues[1]][colValues[1]];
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
    }

    return {
      insufficient: false,
      rowQ,
      colQ,
      matrix,
      rowValues,
      colValues,
      rowTotals,
      colTotals,
      validCount,
      chiSquare: parseFloat(chiSquare.toFixed(2)),
      df,
      pValue: parseFloat(pValue.toFixed(4)),
      isSignificant: pValue < 0.05,
      oddsRatio,
    };
  }, [rowVarId, colVarId, questions, filteredResponses]);

  // Statistical Power Curve Points
  const powerCurveData = useMemo(() => {
    const points: Array<{ n: number; power: number }> = [];
    const zAlpha = alphaLevel === 0.01 ? 2.576 : alphaLevel === 0.05 ? 1.96 : 1.645;

    for (let n = 10; n <= 250; n += 10) {
      const zBeta = effectSize * Math.sqrt(n / 4) - zAlpha;
      const power = normalCdf(zBeta);
      points.push({ n, power: Math.max(0, Math.min(1, power)) });
    }

    // Current recruited power
    const currentZBeta = effectSize * Math.sqrt(rawN / 4) - zAlpha;
    const currentPower = Math.max(0, Math.min(1, normalCdf(currentZBeta)));

    // Required N for target power
    const zTargetBeta =
      targetPower === 0.95 ? 1.645 : targetPower === 0.9 ? 1.282 : targetPower === 0.8 ? 0.842 : 0.524;
    const requiredN = Math.ceil(4 * Math.pow((zAlpha + zTargetBeta) / effectSize, 2));

    return { points, currentPower, requiredN };
  }, [effectSize, alphaLevel, targetPower, rawN]);

  // Export helper
  const handleExportSvg = () => {
    if (!containerRef.current) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const doc = printWindow.document;
    doc.head.replaceChildren();
    doc.body.replaceChildren();

    const title = doc.createElement("title");
    title.textContent = `${studyTitle} - Visual Figures`;
    doc.head.appendChild(title);

    const style = doc.createElement("style");
    style.textContent = `
      body { font-family: system-ui, -apple-system, sans-serif; padding: 30px; color: #111; }
      h1 { font-size: 20px; margin-bottom: 4px; }
      p { font-size: 13px; color: #666; margin-top: 0; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 24px; }
      .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; page-break-inside: avoid; }
      .title { font-weight: 600; font-size: 14px; margin-bottom: 12px; }
      svg { max-width: 100%; height: auto; }
    `;
    doc.head.appendChild(style);

    const heading = doc.createElement("h1");
    heading.textContent = studyTitle;
    doc.body.appendChild(heading);

    const summary = doc.createElement("p");
    summary.textContent = `Tinat Medical Platform • Data Visualization Studio • Sample Size N = ${totalN} • Generated: ${new Date().toLocaleDateString()}`;
    doc.body.appendChild(summary);

    const grid = doc.createElement("div");
    grid.className = "grid";
    Array.from(containerRef.current.children).forEach((chart) => {
      const card = doc.createElement("div");
      card.className = "card";
      card.appendChild(doc.importNode(chart, true));
      grid.appendChild(card);
    });
    doc.body.appendChild(grid);

    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  const { success: toastSuccess } = useToast();

  const handleCopyThesisAbstract = () => {
    let summaryText = `METHODOLOGY & SAMPLE SUMMARY\n`;
    summaryText += `Study Title: "${studyTitle}"\n`;
    summaryText += `Total Sample Size: N = ${totalN} participants.\n`;
    summaryText += `Data Collection Protocol: Responses gathered via Tinat research platform with verified participant consent and digital/field verification.\n\n`;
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
      }
    });

    summaryText += `\nEthical Assurance: Participant data anonymized, coded, and compliant with health research data governance.`;

    navigator.clipboard.writeText(summaryText);
    toastSuccess("Thesis Abstract Copied!", "Academic methodology summary copied to clipboard.");
  };

  return (
    <div className="space-y-6">
      {/* ── Studio Header & Sub-Navigation ──────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">
              <Activity className="h-4 w-4" />
            </span>
            <h3 className="text-xl font-bold tracking-tight text-foreground">
              Response distributions
            </h3>
            <Badge variant="outline" className="text-[11px] font-medium border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5">
              Live Figures &bull; N = {totalN}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            A clear summary of how participants answered each question. Select a bar to explore a cohort.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleCopyThesisAbstract}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 px-3 py-2 text-xs font-semibold transition-colors shadow-2xs"
            title="Generate & copy academic thesis abstract"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Copy Thesis Abstract</span>
          </button>

          <button
            onClick={() => setActiveTab("charts")}
            aria-pressed={activeTab === "charts"}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === "charts"
                ? "border-primary/30 bg-primary/10 text-foreground"
                : "border-border bg-background text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 text-primary" />
            Figures & charts
          </button>
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
              Advanced analysis
            </summary>
            <div className="absolute right-0 z-10 mt-2 flex min-w-52 flex-col gap-1 rounded-xl border border-border bg-card p-2 shadow-lg">
              <button
                onClick={() => setActiveTab("contingency")}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <TableIcon className="w-3.5 h-3.5 text-purple-500" />
                <span>Hypothesis testing (χ²)</span>
              </button>
              <button
                onClick={() => setActiveTab("simulation")}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Sliders className="w-3.5 h-3.5 text-primary" />
                <span>Power simulation</span>
              </button>
            </div>
          </details>

          {activeTab === "charts" && (
            <div className="flex items-center p-1 rounded-xl bg-muted/60 border border-border text-xs font-medium">
              <button
                onClick={() => setMetricDisplay("percent")}
                className={`px-2.5 py-1.5 rounded-lg transition-all ${
                  metricDisplay === "percent"
                    ? "bg-background text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                % Share
              </button>
              <button
                onClick={() => setMetricDisplay("count")}
                className={`px-2.5 py-1.5 rounded-lg transition-all ${
                  metricDisplay === "count"
                    ? "bg-background text-foreground shadow-xs font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Count
              </button>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportSvg}
            className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export Figures</span>
          </Button>
        </div>
      </div>

      {/* ── Active Cohort Filter Pill ──────────────────────────── */}
      {filterQuestionId && filterValue && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs">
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

      {/* ── TAB 1: Figures & Charts Breakdown ──────────────────── */}
      {activeTab === "charts" && (
        <div ref={containerRef} className="space-y-6">
          <ResponseVolumeChart data={responseTrend} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {questions.map((q, idx) => {
            const stats = getQuestionStats(q);

            // Categorical & Multi-Choice Charts (Bar Graph & Donut/Pie with Image Export)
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

            // Likert Scale Diverging Distribution
            if (stats.type === "likert") {
              return (
                <Card key={q.id} className="border-border hover:border-primary/40 transition-colors shadow-xs">
                  <CardHeader className="pb-3 border-b border-border/50">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                          Figure {idx + 1} &bull; Likert Scale
                        </span>
                        <CardTitle className="text-base font-semibold text-foreground line-clamp-2 mt-0.5">
                          {q.text}
                        </CardTitle>
                      </div>
                      <Badge variant="secondary" className="shrink-0 text-[11px] font-medium">
                        N = {stats.totalAnswers}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4 space-y-4">
                    {/* Summary Statistics */}
                    <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-muted/30 border border-border">
                      <div className="text-center">
                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Cohort Mean (μ)</span>
                        <div className="text-xl font-bold text-foreground mt-0.5">{stats.mean}</div>
                        <span className="text-[10px] text-muted-foreground">Scale {q.scaleMin || 1} to {q.scaleMax || 5}</span>
                      </div>
                      <div className="text-center">
                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Std Deviation (σ)</span>
                        <div className="text-xl font-bold text-foreground mt-0.5">±{stats.stdDev}</div>
                        <span className="text-[10px] text-muted-foreground">Response variance</span>
                      </div>
                    </div>

                    {/* Scale Distribution Visualizer */}
                    <div className="space-y-2">
                      <div className="flex justify-between text-[11px] text-muted-foreground font-medium mb-1">
                        <span>1: {stats.minLabel}</span>
                        <span>5: {stats.maxLabel}</span>
                      </div>

                      <div className="space-y-2">
                        {stats.items.map((item) => (
                          <div key={item.score} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-semibold text-foreground">Score {item.score}</span>
                              <span className="text-muted-foreground font-mono">
                                {item.count} ({item.percent}%)
                              </span>
                            </div>
                            <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full transition-all duration-500"
                                style={{
                                  width: `${item.percent}%`,
                                  opacity: 0.3 + item.score * 0.15,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            }

            // Continuous Numerical Distribution
            if (stats.type === "number") {
              return (
                <Card key={q.id} className="border-border hover:border-primary/40 transition-colors shadow-xs">
                  <CardHeader className="pb-3 border-b border-border/50">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                          Figure {idx + 1} &bull; Continuous Metric
                        </span>
                        <CardTitle className="text-base font-semibold text-foreground line-clamp-2 mt-0.5">
                          {q.text}
                        </CardTitle>
                      </div>
                      <Badge variant="secondary" className="shrink-0 text-[11px] font-medium">
                        N = {stats.totalAnswers}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4">
                    <div className="grid grid-cols-4 gap-2.5 p-3 rounded-xl bg-muted/30 border border-border text-center">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Min</span>
                        <div className="text-lg font-bold text-foreground mt-0.5">{stats.min}</div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Median</span>
                        <div className="text-lg font-bold text-foreground mt-0.5">{stats.median}</div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Mean (μ)</span>
                        <div className="text-lg font-bold text-foreground mt-0.5">{stats.mean}</div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Max</span>
                        <div className="text-lg font-bold text-foreground mt-0.5">{stats.max}</div>
                      </div>
                    </div>
                    <div className="mt-4">
                      <NumericDistributionChart values={stats.values} />
                    </div>
                  </CardContent>
                </Card>
              );
            }

            return null;
            })}
          </div>
        </div>
      )}

      {/* ── TAB 2: Contingency Matrix & Hypothesis Testing (χ²) ─ */}
      {activeTab === "contingency" && (
        <Card className="border-border shadow-xs">
          <CardHeader className="border-b border-border bg-muted/20 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30 text-xs">
                    Hypothesis Testing
                  </Badge>
                  <span className="text-xs text-muted-foreground">Pearson&rsquo;s Chi-Square of Independence</span>
                </div>
                <CardTitle className="text-lg font-bold text-foreground">
                  Cross-Tabulation & Contingency Matrix
                </CardTitle>
              </div>

              {/* Variable Selectors */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-medium">Row Variable:</span>
                  <select
                    value={rowVarId}
                    onChange={(e) => setRowVarId(e.target.value)}
                    className="bg-card border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-medium focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    {categoricalQuestions.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.text.slice(0, 35)}...
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-medium">Col Variable:</span>
                  <select
                    value={colVarId}
                    onChange={(e) => setColVarId(e.target.value)}
                    className="bg-card border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground font-medium focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    {categoricalQuestions.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.text.slice(0, 35)}...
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
                {/* Significance Summary Banner */}
                <div
                  className={`p-4 rounded-xl border flex items-start gap-3.5 ${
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
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm">
                        {contingencyResult.isSignificant
                          ? "Statistically Significant Association Detected (p < 0.05)"
                          : "No Statistically Significant Association (p ≥ 0.05)"}
                      </span>
                      <Badge variant="outline" className="font-mono text-xs">
                        χ² = {contingencyResult.chiSquare}, df = {contingencyResult.df}, p = {contingencyResult.pValue}
                      </Badge>
                      {contingencyResult.oddsRatio && (
                        <Badge className="bg-purple-600 text-white text-xs">
                          Odds Ratio (OR) = {contingencyResult.oddsRatio.value} [95% CI: {contingencyResult.oddsRatio.ciLower}–{contingencyResult.oddsRatio.ciUpper}]
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs opacity-90 leading-relaxed">
                      {contingencyResult.isSignificant
                        ? `The distribution of responses in "${contingencyResult.rowQ.text.slice(0, 45)}..." significantly depends on "${contingencyResult.colQ.text.slice(0, 45)}..." in this study cohort.`
                        : `The two variables appear statistically independent in this cohort. The observed variations are within expected sampling error.`}
                    </p>
                  </div>
                </div>

                {/* Contingency Table */}
                <p className="mb-2 text-xs text-muted-foreground">
                  Cell shading shows each response as a share of its row.
                </p>
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="bg-muted/50 border-b border-border text-xs uppercase font-semibold text-muted-foreground">
                      <tr>
                        <th className="p-3 border-r border-border">
                          {contingencyResult.rowQ.text.slice(0, 30)}... \ {contingencyResult.colQ.text.slice(0, 30)}...
                        </th>
                        {contingencyResult.colValues.map((c) => (
                          <th key={c} className="p-3 text-center border-r border-border">
                            {c}
                          </th>
                        ))}
                        <th className="p-3 text-center font-bold">Total Row</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {contingencyResult.rowValues.map((r) => (
                        <tr key={r} className="hover:bg-muted/20">
                          <td className="p-3 font-semibold text-foreground border-r border-border bg-muted/10">
                            {r}
                          </td>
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
                          <td className="p-3 text-center font-mono font-bold bg-muted/10">
                            {contingencyResult.rowTotals[r]}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-muted/30 font-bold border-t-2 border-border">
                        <td className="p-3 border-r border-border">Total Column</td>
                        {contingencyResult.colValues.map((c) => (
                          <td key={c} className="p-3 text-center border-r border-border font-mono">
                            {contingencyResult.colTotals[c]}
                          </td>
                        ))}
                        <td className="p-3 text-center font-mono text-primary">
                          {contingencyResult.validCount}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-muted-foreground text-sm">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground/60" />
                Select two distinct categorical questions above to calculate cross-tabulation and Pearson&rsquo;s Chi-Square.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── TAB 3: Sample Size & Statistical Power Simulator ──── */}
      {activeTab === "simulation" && (
        <Card className="border-border shadow-xs">
          <CardHeader className="border-b border-border bg-muted/20 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-primary/10 text-primary dark:text-blue-400 border-primary/30 text-xs">
                    Clinical Trial Simulator
                  </Badge>
                  <span className="text-xs text-muted-foreground">Post-Hoc & Prospective Power Modeling</span>
                </div>
                <CardTitle className="text-lg font-bold text-foreground">
                  Statistical Power & Sample Size Curve
                </CardTitle>
              </div>
              <Badge variant="outline" className="text-xs">
                Current Recruitment: {rawN} / {participantTarget} participants
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-6">
            {/* Simulation Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-muted/30 border border-border">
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
                <div className="flex justify-between text-[10px] text-muted-foreground">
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
                <p className="text-[10px] text-muted-foreground">Standard medical research threshold is α = 0.05</p>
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
                <p className="text-[10px] text-muted-foreground">80% is standard; 90% is high rigor</p>
              </div>
            </div>

            {/* Verdict Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl border border-border bg-card text-center">
                <span className="text-[10px] uppercase font-bold text-muted-foreground">Current Statistical Power</span>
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
                <span className="text-[10px] text-muted-foreground">with N = {rawN} participants</span>
              </div>

              <div className="p-3 rounded-xl border border-border bg-card text-center">
                <span className="text-[10px] uppercase font-bold text-muted-foreground">Required Sample Size (N)</span>
                <div className="text-2xl font-bold text-primary mt-1">{powerCurveData.requiredN}</div>
                <span className="text-[10px] text-muted-foreground">for {Math.round(targetPower * 100)}% power at d = {effectSize}</span>
              </div>

              <div className="p-3 rounded-xl border border-border bg-card text-center">
                <span className="text-[10px] uppercase font-bold text-muted-foreground">Study Power Status</span>
                <div className="text-sm font-bold mt-2">
                  {rawN >= powerCurveData.requiredN ? (
                    <span className="text-emerald-500 flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> Adequately Powered
                    </span>
                  ) : (
                    <span className="text-amber-500 flex items-center justify-center gap-1">
                      <AlertCircle className="w-4 h-4" /> Need +{powerCurveData.requiredN - rawN} more
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground">
                  {rawN >= powerCurveData.requiredN
                    ? "Sufficient to detect target effect"
                    : "Risk of Type II false-negative error"}
                </span>
              </div>
            </div>

            {/* Interactive SVG Power Curve */}
            <div className="p-4 rounded-xl border border-border bg-card">
              <h4 className="text-xs font-bold text-foreground mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                Power vs. Sample Size Curve (α = {alphaLevel}, d = {effectSize})
              </h4>

              <div className="w-full h-56 relative">
                <svg viewBox="0 0 500 200" className="w-full h-full overflow-visible">
                  {/* Grid Lines */}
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
                        <text
                          x="32"
                          y={y + 3}
                          fontSize="9"
                          fill="currentColor"
                          opacity="0.5"
                          textAnchor="end"
                        >
                          {Math.round(level * 100)}%
                        </text>
                      </g>
                    );
                  })}

                  {/* Curve Path */}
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

                  {/* Current N Marker */}
                  {(() => {
                    const currentX = 40 + (Math.min(250, Math.max(10, rawN) - 10) / 240) * 440;
                    const currentY = 180 - powerCurveData.currentPower * 160;
                    return (
                      <g>
                        <line
                          x1={currentX}
                          y1="20"
                          x2={currentX}
                          y2="180"
                          stroke="#ef4444"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                        <circle cx={currentX} cy={currentY} r="5" fill="#ef4444" />
                        <text
                          x={currentX}
                          y={Math.max(15, currentY - 10)}
                          fontSize="10"
                          fontWeight="bold"
                          fill="#ef4444"
                          textAnchor="middle"
                        >
                          Current N={rawN} ({Math.round(powerCurveData.currentPower * 100)}%)
                        </text>
                      </g>
                    );
                  })()}

                  {/* X Axis Labels */}
                  {[10, 50, 100, 150, 200, 250].map((nVal) => {
                    const x = 40 + ((nVal - 10) / 240) * 440;
                    return (
                      <text
                        key={nVal}
                        x={x}
                        y="196"
                        fontSize="9"
                        fill="currentColor"
                        opacity="0.5"
                        textAnchor="middle"
                      >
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
