"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Download,
  ImageDown,
  FileCode,
  Search,
  BarChart3,
  Layers,
  Paperclip,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/app/components/ui/Card";
import { Badge } from "@/app/components/ui/Badge";
import { Button } from "@/app/components/ui/Button";
import {
  D3FigureCanvas,
  downloadD3SvgElement,
} from "@/app/research-tools/D3FigureCanvas";
import { D3_PALETTES, type D3PaletteId } from "@/lib/d3FigureData";
import {
  analyzeSingleQuestion,
  buildQuestionCsv,
  buildQuestionD3Figure,
  buildQuestionMarkdownSummary,
  getSupportedChartModes,
  stratifyQuestionAnalysis,
  type NormalizedQuestionResponse,
  type QuestionChartMode,
} from "@/lib/questionAnalysis";
import {
  formatOperationalizationSummary,
  hasVariableOperationalization,
  loadStudyOperationalization,
  type VariableOperationalization,
} from "@/lib/operationalization";
import type { QuestionData } from "@/app/researcher/studies/[id]/studyAnalysisHelpers";

interface QuestionAnalysisViewProps {
  sourceKind: "study" | "form";
  parentId: string;
  parentTitle: string;
  backHref: string;
  questionHrefPrefix: string;
  question: QuestionData;
  allQuestions: QuestionData[];
  responses: NormalizedQuestionResponse[];
}

function fmt(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

function formatPVal(p: number | null | undefined): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return "—";
  if (p < 0.001) return "< 0.001";
  return p.toFixed(4);
}

function formatDateTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

export function QuestionAnalysisView({
  sourceKind,
  parentId,
  parentTitle,
  backHref,
  questionHrefPrefix,
  question,
  allQuestions,
  responses,
}: QuestionAnalysisViewProps) {
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const currentIdx = Math.max(
    0,
    allQuestions.findIndex((q) => q.id === question.id)
  );
  const prevQuestion = currentIdx > 0 ? allQuestions[currentIdx - 1] : null;
  const nextQuestion =
    currentIdx >= 0 && currentIdx < allQuestions.length - 1
      ? allQuestions[currentIdx + 1]
      : null;

  const analysis = useMemo(
    () => analyzeSingleQuestion(question, responses),
    [question, responses]
  );

  // Operationalization metadata if present in localStorage
  const [opMeta, setOpMeta] = useState<VariableOperationalization | null>(null);
  useEffect(() => {
    const store = loadStudyOperationalization(parentId);
    const meta = store.variableMeta?.[question.id] ?? null;
    setOpMeta(hasVariableOperationalization(meta) ? meta : null);
  }, [parentId, question.id]);

  // Stratification selector
  const candidateGroupingQuestions = useMemo(
    () =>
      allQuestions.filter(
        (q) =>
          q.id !== question.id &&
          (q.type === "SINGLE_CHOICE" ||
            q.type === "DROPDOWN" ||
            q.type === "YES_NO" ||
            q.type === "LINEAR_SCALE")
      ),
    [allQuestions, question.id]
  );
  const [groupByQuestionId, setGroupByQuestionId] = useState<string>("");

  const stratification = useMemo(() => {
    if (!groupByQuestionId) return null;
    const gq = allQuestions.find((q) => q.id === groupByQuestionId);
    if (!gq) return null;
    return stratifyQuestionAnalysis(analysis, gq, responses);
  }, [groupByQuestionId, allQuestions, analysis, responses]);

  const supportedChartModes = useMemo(
    () => getSupportedChartModes(analysis, stratification),
    [analysis, stratification]
  );

  const [chartMode, setChartMode] = useState<QuestionChartMode>(
    () => supportedChartModes[0]?.id ?? "bar"
  );

  useEffect(() => {
    if (!supportedChartModes.some((m) => m.id === chartMode)) {
      setChartMode(supportedChartModes[0]?.id ?? "bar");
    }
  }, [supportedChartModes, chartMode]);

  const [paletteId, setPaletteId] = useState<D3PaletteId>("emerald");
  const [customTitle, setCustomTitle] = useState<string>("");
  const [downloading, setDownloading] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const d3Figure = useMemo(
    () => buildQuestionD3Figure(analysis, chartMode, stratification),
    [analysis, chartMode, stratification]
  );

  // Table search, filter, sort
  const [search, setSearch] = useState("");
  const [filterOption, setFilterOption] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "val_asc" | "val_desc">(
    "newest"
  );
  const [pageLimit, setPageLimit] = useState(50);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = analysis.entries.filter((entry) => {
      if (filterOption === "ANSWERED" && entry.isMissing) return false;
      if (filterOption === "MISSING" && !entry.isMissing) return false;
      if (
        filterOption !== "ALL" &&
        filterOption !== "ANSWERED" &&
        filterOption !== "MISSING"
      ) {
        if (analysis.kind === "categorical" || analysis.kind === "multichoice") {
          if (!entry.categories.includes(filterOption)) return false;
        } else if (entry.displayValue !== filterOption) {
          return false;
        }
      }
      if (!q) return true;
      return (
        entry.displayValue.toLowerCase().includes(q) ||
        entry.respondentCode.toLowerCase().includes(q) ||
        entry.collectionMethod.toLowerCase().includes(q) ||
        (entry.reviewStatus || "").toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime();
      }
      if (sortBy === "val_asc") {
        if (a.numericValue !== null && b.numericValue !== null) {
          return a.numericValue - b.numericValue;
        }
        return a.displayValue.localeCompare(b.displayValue);
      }
      if (sortBy === "val_desc") {
        if (a.numericValue !== null && b.numericValue !== null) {
          return b.numericValue - a.numericValue;
        }
        return b.displayValue.localeCompare(a.displayValue);
      }
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });

    return sorted;
  }, [analysis.entries, analysis.kind, search, filterOption, sortBy]);

  async function handleDownloadFigure(format: "svg" | "png") {
    if (downloading || !svgRef.current) return;
    setDownloading(true);
    try {
      const slug = `q${currentIdx + 1}-${question.id.slice(0, 8)}`;
      await downloadD3SvgElement(svgRef.current, slug, format, 3);
    } finally {
      setDownloading(false);
    }
  }

  function handleDownloadCsv() {
    const csv = buildQuestionCsv(analysis);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `question-${currentIdx + 1}-analysis.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleCopySummary() {
    const md = buildQuestionMarkdownSummary(analysis, parentTitle);
    navigator.clipboard.writeText(md);
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
  }

  // Determine primary KPI summary card values
  let primaryMetricValue = "—";
  let primaryMetricSub = "No data yet";
  let secondaryMetricValue = String(analysis.uniqueCount);
  let secondaryMetricLabel = "Unique Answers";
  let secondaryMetricSub = `${analysis.collectionBreakdown.map((c) => `${c.count} ${c.label}`).join(" · ") || "No responses"}`;

  if (analysis.numeric) {
    primaryMetricValue = `${fmt(analysis.numeric.mean)} ± ${fmt(analysis.numeric.sd)}`;
    primaryMetricSub = `95% CI: [${fmt(analysis.numeric.ci95Low)}, ${fmt(analysis.numeric.ci95High)}]`;
    secondaryMetricLabel = "Median [IQR]";
    secondaryMetricValue = `${fmt(analysis.numeric.median)} [${fmt(analysis.numeric.q1)}–${fmt(analysis.numeric.q3)}]`;
    secondaryMetricSub = `Range: ${analysis.numeric.min} to ${analysis.numeric.max} · Outliers: ${analysis.numeric.outliers.length}`;
  } else if (analysis.categorical) {
    if (analysis.categorical.modeLabels.length > 0) {
      primaryMetricValue = analysis.categorical.modeLabels.slice(0, 2).join(", ");
      const topRow = analysis.categorical.rows.find(
        (r) => r.label === analysis.categorical!.modeLabels[0]
      );
      primaryMetricSub = topRow
        ? `Mode · ${topRow.count} (${fmt(topRow.validPct, 1)}% valid)`
        : "Modal option";
    }
    if (analysis.kind === "multichoice" && analysis.categorical.avgSelectionsPerRespondent !== null) {
      secondaryMetricLabel = "Avg Selections / Resp";
      secondaryMetricValue = fmt(analysis.categorical.avgSelectionsPerRespondent, 2);
      secondaryMetricSub = `${analysis.categorical.totalSelections} total selections`;
    } else if (analysis.categorical.shannonEntropy !== null) {
      secondaryMetricLabel = "Entropy (H') / Evenness";
      secondaryMetricValue = `${fmt(analysis.categorical.shannonEntropy, 2)} bits`;
      secondaryMetricSub = `Simpson Diversity: ${fmt(analysis.categorical.simpsonDiversity, 3)}`;
    }
  } else if (analysis.grid) {
    const avgRowCompletion =
      analysis.grid.length > 0 && analysis.totalResponses > 0
        ? (analysis.grid.reduce((s, r) => s + r.answeredCount, 0) /
            (analysis.grid.length * analysis.totalResponses)) *
          100
        : 0;
    primaryMetricValue = `${analysis.grid.length} Rows`;
    primaryMetricSub = `Avg row completion: ${fmt(avgRowCompletion, 1)}%`;
  } else if (analysis.textStats) {
    if (question.type === "DATE") {
      primaryMetricValue = analysis.textStats.earliestDate || "—";
      primaryMetricSub = `Latest: ${analysis.textStats.latestDate || "—"}`;
    } else {
      primaryMetricValue = `${fmt(analysis.textStats.avgWords, 1)} words`;
      primaryMetricSub = `Min ${analysis.textStats.minWords} · Max ${analysis.textStats.maxWords} words`;
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Responses</span>
            </Link>
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground truncate">
                {sourceKind === "study" ? "Study" : "Form"} · {parentTitle}
              </div>
              <div className="text-xs font-semibold text-foreground truncate">
                Question {currentIdx + 1} of {allQuestions.length}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Prev / Jump / Next */}
            <div className="flex items-center gap-1 rounded-md border border-border bg-card p-0.5">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={!prevQuestion}
                onClick={() =>
                  prevQuestion && router.push(`${questionHrefPrefix}/${prevQuestion.id}`)
                }
                title="Previous Question"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <select
                aria-label="Select question"
                value={question.id}
                onChange={(e) => router.push(`${questionHrefPrefix}/${e.target.value}`)}
                className="h-7 max-w-[200px] sm:max-w-[260px] bg-transparent px-1.5 text-xs font-medium text-foreground focus:outline-none truncate"
              >
                {allQuestions.map((q, idx) => (
                  <option key={q.id} value={q.id} className="bg-background text-foreground">
                    Q{idx + 1}. {q.text.length > 48 ? `${q.text.slice(0, 47)}…` : q.text}
                  </option>
                ))}
              </select>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={!nextQuestion}
                onClick={() =>
                  nextQuestion && router.push(`${questionHrefPrefix}/${nextQuestion.id}`)
                }
                title="Next Question"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={handleCopySummary}
            >
              {copiedSummary ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy Report</span>
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={handleDownloadCsv}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Question CSV</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Question Title & Badges */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20">
              Question {currentIdx + 1}
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px]">
              {question.type.replace(/_/g, " ")}
            </Badge>
            {question.required && (
              <Badge variant="secondary" className="text-[11px]">
                Required
              </Badge>
            )}
            {question.type === "LINEAR_SCALE" && (
              <Badge variant="outline" className="text-[11px]">
                Scale {question.scaleMin ?? 1} – {question.scaleMax ?? 5}
                {question.scaleMinLabel || question.scaleMaxLabel
                  ? ` (${question.scaleMinLabel || question.scaleMin || 1} → ${question.scaleMaxLabel || question.scaleMax || 5})`
                  : ""}
              </Badge>
            )}
            {opMeta && (
              <Badge variant="secondary" className="text-[11px]">
                {formatOperationalizationSummary(opMeta)}
              </Badge>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {question.text}
          </h1>
          {opMeta?.operationalDefinition && (
            <p className="text-xs text-muted-foreground">
              Operational definition: {opMeta.operationalDefinition}
            </p>
          )}
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="shadow-none">
            <CardContent className="p-4 space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">
                Valid Responses
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold text-foreground">
                  {analysis.answeredCount}
                  <span className="text-sm font-normal text-muted-foreground">
                    {" "}
                    / {analysis.totalResponses}
                  </span>
                </span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {fmt(analysis.responseRatePct, 1)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, analysis.responseRatePct)}%` }}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">
                Missing / Skipped
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold text-foreground">
                  {analysis.missingCount}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {fmt(analysis.missingRatePct, 1)}%
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                {analysis.preferNotCount > 0
                  ? `${analysis.preferNotCount} marked "Prefer not to answer"`
                  : "No explicit refusals recorded"}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">
                {analysis.numeric
                  ? "Mean ± SD"
                  : analysis.categorical
                    ? "Modal Response"
                    : analysis.grid
                      ? "Grid Matrix"
                      : question.type === "DATE"
                        ? "Earliest Date"
                        : "Average Length"}
              </div>
              <div
                className="text-lg sm:text-xl font-bold text-foreground truncate"
                title={primaryMetricValue}
              >
                {primaryMetricValue}
              </div>
              <div className="text-xs text-muted-foreground truncate" title={primaryMetricSub}>
                {primaryMetricSub}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">
                {secondaryMetricLabel}
              </div>
              <div className="text-lg sm:text-xl font-bold text-foreground truncate">
                {secondaryMetricValue}
              </div>
              <div className="text-xs text-muted-foreground truncate" title={secondaryMetricSub}>
                {secondaryMetricSub}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Interactive D3 Graph Studio */}
        <Card className="shadow-none">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <CardTitle className="text-base">Question Visualization</CardTitle>
                  <CardDescription className="text-xs">
                    Interactive D3.js figure with publication-grade SVG &amp; 3x PNG export
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Chart Mode Pills */}
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
                  {supportedChartModes.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setChartMode(m.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        chartMode === m.id
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Palette selector */}
                <select
                  aria-label="Color palette"
                  value={paletteId}
                  onChange={(e) => setPaletteId(e.target.value as D3PaletteId)}
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none"
                >
                  {Object.entries(D3_PALETTES).map(([id, pal]) => (
                    <option key={id} value={id}>
                      {pal.label}
                    </option>
                  ))}
                </select>

                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  disabled={downloading || d3Figure.kind === "empty"}
                  onClick={() => handleDownloadFigure("svg")}
                >
                  <FileCode className="h-3.5 w-3.5" />
                  <span>SVG</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  disabled={downloading || d3Figure.kind === "empty"}
                  onClick={() => handleDownloadFigure("png")}
                >
                  <ImageDown className="h-3.5 w-3.5" />
                  <span>PNG (3x)</span>
                </Button>
              </div>
            </div>

            {/* Stratify + Figure Title controls */}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {candidateGroupingQuestions.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="stratify-select"
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground shrink-0"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Compare / Stratify by:
                  </label>
                  <select
                    id="stratify-select"
                    value={groupByQuestionId}
                    onChange={(e) => setGroupByQuestionId(e.target.value)}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none"
                  >
                    <option value="">None (Overall question only)</option>
                    {candidateGroupingQuestions.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.text}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2">
                <label
                  htmlFor="figure-title-input"
                  className="text-xs font-medium text-muted-foreground shrink-0"
                >
                  Figure title:
                </label>
                <input
                  id="figure-title-input"
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={question.text}
                  className="h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6">
            <D3FigureCanvas
              figure={d3Figure}
              paletteId={paletteId}
              customTitle={customTitle}
              svgRef={svgRef}
            />
          </CardContent>
        </Card>

        {/* Subgroup Stratification & Statistical Test Card */}
        {stratification && (
          <Card className="shadow-none">
            <CardHeader className="border-b border-border pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Subgroup Comparison by &ldquo;{stratification.groupingQuestion.text}&rdquo;
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {stratification.mode === "numeric_by_group"
                      ? "Descriptive metrics and inferential group hypothesis testing"
                      : "Cross-tabulation contingency matrix with independence test"}
                  </CardDescription>
                </div>
                {stratification.numericTest && (
                  <Badge
                    variant={stratification.numericTest.significant ? "default" : "secondary"}
                    className="font-mono text-xs"
                  >
                    {stratification.numericTest.testName}: {stratification.numericTest.statisticLabel} ={" "}
                    {fmt(stratification.numericTest.statistic)}, p ={" "}
                    {formatPVal(stratification.numericTest.pValue)}
                  </Badge>
                )}
                {stratification.crosstab && stratification.crosstab.pValue !== null && (
                  <Badge
                    variant={stratification.crosstab.pValue < 0.05 ? "default" : "secondary"}
                    className="font-mono text-xs"
                  >
                    {stratification.crosstab.testUsed}: p ={" "}
                    {formatPVal(stratification.crosstab.pValue)}
                    {stratification.crosstab.cramersV !== null
                      ? ` · V = ${fmt(stratification.crosstab.cramersV, 3)}`
                      : ""}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {stratification.mode === "numeric_by_group" &&
                stratification.numericGroups && (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border text-muted-foreground">
                          <tr>
                            <th className="py-2 pr-3 font-medium">Subgroup</th>
                            <th className="py-2 px-3 font-medium text-right">n</th>
                            <th className="py-2 px-3 font-medium text-right">Mean ± SD</th>
                            <th className="py-2 px-3 font-medium text-right">95% CI</th>
                            <th className="py-2 px-3 font-medium text-right">Median (IQR)</th>
                            <th className="py-2 pl-3 font-medium text-right">Min – Max</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {stratification.numericGroups.map((g) => (
                            <tr key={g.group}>
                              <td className="py-2 pr-3 font-medium text-foreground">{g.group}</td>
                              <td className="py-2 px-3 text-right">{g.n}</td>
                              <td className="py-2 px-3 text-right font-mono">
                                {fmt(g.mean)} ± {fmt(g.sd)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono">
                                [{fmt(g.ciLow)}, {fmt(g.ciHigh)}]
                              </td>
                              <td className="py-2 px-3 text-right font-mono">
                                {fmt(g.median)} ({fmt(g.iqr)})
                              </td>
                              <td className="py-2 pl-3 text-right font-mono">
                                {g.min} – {g.max}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {stratification.numericTest && (
                      <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-foreground">
                        <span className="font-semibold">Interpretation: </span>
                        {stratification.numericTest.interpretation}
                      </div>
                    )}
                  </>
                )}

              {stratification.mode === "categorical_crosstab" &&
                stratification.crosstab && (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border text-muted-foreground">
                          <tr>
                            <th className="py-2 pr-3 font-medium">Option</th>
                            {stratification.crosstab.groupCategories.map((g) => (
                              <th key={g} className="py-2 px-3 font-medium text-right">
                                {g} (n={stratification.crosstab!.colTotals[g]})
                              </th>
                            ))}
                            <th className="py-2 pl-3 font-medium text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {stratification.crosstab.targetCategories.map((row) => (
                            <tr key={row}>
                              <td className="py-2 pr-3 font-medium text-foreground">{row}</td>
                              {stratification.crosstab!.groupCategories.map((col) => {
                                const c = stratification.crosstab!.counts[row]?.[col] ?? 0;
                                const colTot = stratification.crosstab!.colTotals[col] ?? 0;
                                const pct = colTot > 0 ? (c / colTot) * 100 : 0;
                                return (
                                  <td key={col} className="py-2 px-3 text-right font-mono">
                                    {c} <span className="text-muted-foreground">({fmt(pct, 1)}%)</span>
                                  </td>
                                );
                              })}
                              <td className="py-2 pl-3 text-right font-semibold">
                                {stratification.crosstab!.rowTotals[row] ?? 0}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {stratification.crosstab.lowExpectedWarning && (
                      <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          One or more cells have an expected count below 5; interpret asymptotic Chi-square cautiously.
                        </span>
                      </div>
                    )}
                  </>
                )}
            </CardContent>
          </Card>
        )}

        {/* TYPE-SPECIFIC DEEP ANALYSIS SECTION */}
        {analysis.numeric && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Full Parametric & Non-Parametric Dispersion Table */}
            <Card className="shadow-none">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle className="text-base">Statistical Summary</CardTitle>
                <CardDescription className="text-xs">
                  Central tendency, dispersion, confidence bounds, and shape
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
                  {[
                    ["Sample Size (n)", String(analysis.numeric.n)],
                    ["Sum", fmt(analysis.numeric.sum)],
                    ["Mean", fmt(analysis.numeric.mean, 3)],
                    ["95% CI of Mean", `[${fmt(analysis.numeric.ci95Low)}, ${fmt(analysis.numeric.ci95High)}]`],
                    ["Standard Deviation (SD)", fmt(analysis.numeric.sd, 3)],
                    ["Standard Error (SE)", fmt(analysis.numeric.se, 3)],
                    ["Sample Variance", fmt(analysis.numeric.variance, 3)],
                    ["Coefficient of Variation", analysis.numeric.cvPct !== null ? `${fmt(analysis.numeric.cvPct, 1)}%` : "—"],
                    ["Median (P50)", fmt(analysis.numeric.median)],
                    ["Interquartile Range (IQR)", `${fmt(analysis.numeric.iqr)} (${fmt(analysis.numeric.q1)}–${fmt(analysis.numeric.q3)})`],
                    ["Minimum / Maximum", `${analysis.numeric.min} / ${analysis.numeric.max}`],
                    ["Range", fmt(analysis.numeric.range)],
                    ["Skewness", analysis.numeric.skewness !== null ? fmt(analysis.numeric.skewness, 3) : "—"],
                    ["1.5×IQR Outlier Bounds", `[${fmt(analysis.numeric.lowFence)}, ${fmt(analysis.numeric.highFence)}]`],
                  ].map(([label, val]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between border-b border-border/50 pb-1.5"
                    >
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-mono font-semibold text-foreground">{val}</dd>
                    </div>
                  ))}
                </dl>

                {analysis.numeric.outliers.length > 0 && (
                  <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                    <div className="font-semibold text-amber-700 dark:text-amber-300 mb-1">
                      Detected Outliers ({analysis.numeric.outliers.length})
                    </div>
                    <div className="font-mono text-muted-foreground">
                      {analysis.numeric.outliers.join(", ")}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Percentiles + Exact Value Frequency */}
            <Card className="shadow-none">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle className="text-base">Percentiles &amp; Score Frequencies</CardTitle>
                <CardDescription className="text-xs">
                  Quantile distribution across valid numeric entries
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {(
                    [
                      ["P5", analysis.numeric.percentiles.p5],
                      ["P10", analysis.numeric.percentiles.p10],
                      ["P25", analysis.numeric.percentiles.p25],
                      ["P50", analysis.numeric.percentiles.p50],
                      ["P75", analysis.numeric.percentiles.p75],
                      ["P90", analysis.numeric.percentiles.p90],
                      ["P95", analysis.numeric.percentiles.p95],
                    ] as const
                  ).map(([lbl, val]) => (
                    <div
                      key={lbl}
                      className="rounded-md border border-border bg-muted/40 px-1 py-2"
                    >
                      <div className="text-[10px] font-medium text-muted-foreground">{lbl}</div>
                      <div className="text-xs font-bold font-mono text-foreground mt-0.5">
                        {fmt(val, 1)}
                      </div>
                    </div>
                  ))}
                </div>

                {analysis.numeric.discreteCounts.length <= 25 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-muted-foreground">
                      Value Breakdown
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                      {analysis.numeric.discreteCounts.map((item) => (
                        <div key={item.value} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-mono font-medium">{item.value}</span>
                            <span className="text-muted-foreground">
                              {item.count} ({fmt(item.pct, 1)}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${Math.min(100, item.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {analysis.categorical && (
          <div className="space-y-6">
            <Card className="shadow-none">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle className="text-base">
                  Option Frequency &amp; 95% Wilson Confidence Intervals
                </CardTitle>
                <CardDescription className="text-xs">
                  Exact counts, valid percentages, cumulative share, and statistical precision bounds
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Option</th>
                        <th className="py-2 px-3 font-medium text-right">Count</th>
                        <th className="py-2 px-3 font-medium text-right">Valid %</th>
                        <th className="py-2 px-3 font-medium text-right">Total %</th>
                        <th className="py-2 px-3 font-medium text-right">
                          {analysis.kind === "multichoice" ? "Share of Selections" : "Cumulative %"}
                        </th>
                        <th className="py-2 pl-3 font-medium text-right">95% Wilson CI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {analysis.categorical.rows.map((row) => (
                        <tr
                          key={row.label}
                          className="hover:bg-muted/30 cursor-pointer"
                          onClick={() =>
                            setFilterOption(
                              filterOption === row.label ? "ALL" : row.label
                            )
                          }
                          title="Click to filter individual answers below by this option"
                        >
                          <td className="py-2.5 pr-3 font-medium text-foreground">
                            <div className="flex items-center gap-2">
                              <span>{row.label}</span>
                              {filterOption === row.label && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Filtered
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold">
                            {row.count}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {fmt(row.validPct, 1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-muted-foreground">
                            {fmt(row.totalPct, 1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-muted-foreground">
                            {fmt(row.cumulativePct, 1)}%
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono text-muted-foreground">
                            [{fmt(row.ci95LowPct, 1)}%, {fmt(row.ci95HighPct, 1)}%]
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {analysis.kind === "multichoice" &&
              (analysis.categorical.combinations.length > 0 ||
                analysis.categorical.coOccurrences.length > 0) && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <Card className="shadow-none">
                    <CardHeader className="border-b border-border pb-3">
                      <CardTitle className="text-base">Top Selected Combinations</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 space-y-2">
                      {analysis.categorical.combinations.map((c) => (
                        <div
                          key={c.labelText}
                          className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-foreground">{c.labelText}</span>
                          <span className="font-mono text-muted-foreground shrink-0 ml-2">
                            {c.count} ({fmt(c.pct, 1)}%)
                          </span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card className="shadow-none">
                    <CardHeader className="border-b border-border pb-3">
                      <CardTitle className="text-base">Co-occurring Option Pairs</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 space-y-2">
                      {analysis.categorical.coOccurrences.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No multi-option co-occurrences recorded yet.
                        </p>
                      ) : (
                        analysis.categorical.coOccurrences.map((pair) => (
                          <div
                            key={`${pair.a}-${pair.b}`}
                            className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-foreground">
                              {pair.a} <span className="text-muted-foreground">+</span> {pair.b}
                            </span>
                            <Badge variant="secondary" className="font-mono">
                              {pair.count} times
                            </Badge>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}
          </div>
        )}

        {analysis.grid && (
          <Card className="shadow-none">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">Grid Matrix Breakdown</CardTitle>
              <CardDescription className="text-xs">
                Row-by-column frequencies, row percentages, and modal category per item
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Row Statement</th>
                    <th className="py-2 px-3 font-medium text-right">n</th>
                    {analysis.grid[0]?.cells.map((c) => (
                      <th key={c.optionValue} className="py-2 px-3 font-medium text-right">
                        {c.optionText}
                      </th>
                    ))}
                    <th className="py-2 pl-3 font-medium text-right">Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {analysis.grid.map((row) => (
                    <tr key={row.rowId}>
                      <td className="py-2.5 pr-3 font-medium text-foreground">{row.rowText}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{row.answeredCount}</td>
                      {row.cells.map((c) => (
                        <td key={c.optionValue} className="py-2.5 px-3 text-right font-mono">
                          {c.count}{" "}
                          <span className="text-muted-foreground">({fmt(c.rowPct, 1)}%)</span>
                        </td>
                      ))}
                      <td className="py-2.5 pl-3 text-right">
                        {row.modeLabel ? (
                          <Badge variant="secondary" className="text-[10px]">
                            {row.modeLabel}
                          </Badge>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}

        {analysis.textStats && (
          <Card className="shadow-none">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">
                {question.type === "DATE"
                  ? "Date Range & Submissions"
                  : question.type === "TIME"
                    ? "Time of Day Distribution"
                    : question.type === "FILE_UPLOAD"
                      ? "Uploaded Files Summary"
                      : "Text Keywords & Length Analytics"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {analysis.textStats.topKeywords.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-muted-foreground mb-2">
                    Frequent Keywords
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {analysis.textStats.topKeywords.map((k) => (
                      <button
                        key={k.word}
                        type="button"
                        onClick={() => setSearch(k.word)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs hover:bg-muted transition-colors"
                      >
                        <span className="font-medium text-foreground">{k.word}</span>
                        <span className="font-mono text-muted-foreground">{k.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {analysis.textStats.fileExtensions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {analysis.textStats.fileExtensions.map((f) => (
                    <Badge key={f.ext} variant="outline" className="font-mono text-xs">
                      {f.ext}: {f.count}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-md border border-border p-3">
                  <div className="text-muted-foreground">Non-empty Entries</div>
                  <div className="text-base font-bold mt-0.5">{analysis.textStats.nonEmptyCount}</div>
                </div>
                <div className="rounded-md border border-border p-3">
                  <div className="text-muted-foreground">Unique Values</div>
                  <div className="text-base font-bold mt-0.5">{analysis.uniqueCount}</div>
                </div>
                <div className="rounded-md border border-border p-3">
                  <div className="text-muted-foreground">Average Characters</div>
                  <div className="text-base font-bold mt-0.5">
                    {fmt(analysis.textStats.avgChars, 0)}
                  </div>
                </div>
                <div className="rounded-md border border-border p-3">
                  <div className="text-muted-foreground">Word Span</div>
                  <div className="text-base font-bold mt-0.5">
                    {analysis.textStats.minWords} – {analysis.textStats.maxWords}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Collection & Review Provenance */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card className="shadow-none">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-sm">Collection Channels</CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5">
              {analysis.collectionBreakdown.length === 0 ? (
                <p className="text-xs text-muted-foreground">No collection records yet.</p>
              ) : (
                analysis.collectionBreakdown.map((item) => (
                  <div key={item.method} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">{item.label}</span>
                      <span className="font-mono text-muted-foreground">
                        {item.count} ({fmt(item.pct, 1)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.min(100, item.pct)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-sm">
                {analysis.reviewBreakdown.length > 0 ? "Quality Review Status" : "Timeline Summary"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5">
              {analysis.reviewBreakdown.length > 0 ? (
                analysis.reviewBreakdown.map((rev) => (
                  <div key={rev.status} className="flex items-center justify-between text-xs">
                    <Badge variant="outline">{rev.status}</Badge>
                    <span className="font-mono text-muted-foreground">
                      {rev.count} ({fmt(rev.pct, 1)}%)
                    </span>
                  </div>
                ))
              ) : analysis.timeline.length > 0 ? (
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Active submission days</span>
                    <span className="font-mono font-semibold">{analysis.timeline.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">First submission date</span>
                    <span className="font-mono">{analysis.timeline[0]?.date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Latest submission date</span>
                    <span className="font-mono">
                      {analysis.timeline[analysis.timeline.length - 1]?.date}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No submission timestamps yet.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Individual Respondent Answers for This Question */}
        <Card className="shadow-none">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">
                  Individual Answers ({filteredEntries.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  De-identified respondent submissions for this question
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Filter code or answer..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-8 w-44 sm:w-56 rounded-md border border-border bg-background pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <select
                  aria-label="Filter answer status"
                  value={filterOption}
                  onChange={(e) => setFilterOption(e.target.value)}
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs focus:outline-none"
                >
                  <option value="ALL">All entries</option>
                  <option value="ANSWERED">Answered only</option>
                  <option value="MISSING">Missing / skipped only</option>
                  {analysis.categorical?.rows.map((r) => (
                    <option key={r.label} value={r.label}>
                      Option: {r.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort entries"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as "newest" | "oldest" | "val_asc" | "val_desc"
                    )
                  }
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs focus:outline-none"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="val_asc">Value A → Z / Low → High</option>
                  <option value="val_desc">Value Z → A / High → Low</option>
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No matching entries for the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border text-muted-foreground">
                    <tr>
                      <th className="p-3 font-medium w-10 text-center">#</th>
                      <th className="p-3 font-medium whitespace-nowrap">Respondent</th>
                      <th className="p-3 font-medium whitespace-nowrap">Submitted</th>
                      <th className="p-3 font-medium whitespace-nowrap">Source</th>
                      {sourceKind === "study" && (
                        <th className="p-3 font-medium whitespace-nowrap">Review</th>
                      )}
                      <th className="p-3 font-medium">Answer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredEntries.slice(0, pageLimit).map((entry, idx) => (
                      <tr key={entry.responseId} className="hover:bg-muted/20">
                        <td className="p-3 text-center text-muted-foreground">{idx + 1}</td>
                        <td className="p-3 font-mono text-xs whitespace-nowrap">
                          Resp {entry.respondentCode.replace("resp_", "").slice(0, 8).toUpperCase()}
                        </td>
                        <td className="p-3 whitespace-nowrap text-muted-foreground">
                          {formatDateTime(entry.submittedAt)}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <Badge variant="secondary" className="text-[10px] font-normal">
                            {entry.collectionMethod === "FIELD_COLLECTED"
                              ? entry.collectorName
                                ? `Collector: ${entry.collectorName}`
                                : "Field Collected"
                              : "Self"}
                          </Badge>
                        </td>
                        {sourceKind === "study" && (
                          <td className="p-3 whitespace-nowrap">
                            <Badge variant="outline" className="text-[10px]">
                              {entry.reviewStatus || "PENDING"}
                            </Badge>
                          </td>
                        )}
                        <td className="p-3 text-foreground max-w-md break-words">
                          {question.type === "FILE_UPLOAD" && !entry.isMissing ? (
                            <a
                              href={entry.displayValue}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline"
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                              View uploaded file
                            </a>
                          ) : entry.isMissing ? (
                            <span className="italic text-muted-foreground">
                              {entry.displayValue}
                            </span>
                          ) : (
                            entry.displayValue
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {filteredEntries.length > pageLimit && (
              <div className="border-t border-border p-3 text-center">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  onClick={() => setPageLimit((prev) => prev + 100)}
                >
                  Show more ({filteredEntries.length - pageLimit} remaining)
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {sourceKind === "study" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Need multi-variable regression or custom cohort exports?
            </span>
            <Link
              href={`/researcher/studies/${parentId}?view=visualizations`}
              className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Open Full Study Visualizations Studio &rarr;
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
