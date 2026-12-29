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
  Table2,
  ListChecks,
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
  const [rightTab, setRightTab] = useState<"stats" | "answers">("stats");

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
      secondaryMetricLabel = "Entropy (H') / Diversity";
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
    <div className="flex flex-1 flex-col min-h-0 w-full max-w-[1800px] mx-auto bg-background lg:h-full lg:overflow-hidden">
      {/* Compact Window-Fixed Workbench Header + KPI Strip */}
      <div className="shrink-0 border-b border-border bg-card/60 px-4 py-3 sm:px-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Responses</span>
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 text-[11px]">
                  Q{currentIdx + 1} / {allQuestions.length}
                </Badge>
                <Badge variant="outline" className="font-mono text-[11px]">
                  {question.type.replace(/_/g, " ")}
                </Badge>
                {question.required && (
                  <Badge variant="secondary" className="text-[11px]">
                    Required
                  </Badge>
                )}
                {opMeta && (
                  <Badge variant="secondary" className="text-[11px]">
                    {formatOperationalizationSummary(opMeta)}
                  </Badge>
                )}
              </div>
              <h1
                className="text-sm sm:text-base font-bold tracking-tight text-foreground truncate mt-0.5"
                title={question.text}
              >
                {question.text}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-1.5 text-xs"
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
                className="h-7 max-w-[170px] sm:max-w-[230px] bg-transparent px-1.5 text-xs font-medium text-foreground focus:outline-none truncate"
              >
                {allQuestions.map((q, idx) => (
                  <option key={q.id} value={q.id} className="bg-background text-foreground">
                    Q{idx + 1}. {q.text.length > 42 ? `${q.text.slice(0, 41)}…` : q.text}
                  </option>
                ))}
              </select>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-1.5 text-xs"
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
              className="h-8 gap-1 text-xs"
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
                  <span className="hidden sm:inline">Report</span>
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1 text-xs"
              onClick={handleDownloadCsv}
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </Button>
          </div>
        </div>

        {/* Compact KPI Strip */}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="rounded-md border border-border bg-background px-3 py-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Valid Responses</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {fmt(analysis.responseRatePct, 1)}%
              </span>
            </div>
            <div className="text-base font-bold text-foreground mt-0.5">
              {analysis.answeredCount}
              <span className="text-xs font-normal text-muted-foreground">
                {" "}
                / {analysis.totalResponses}
              </span>
            </div>
          </div>

          <div className="rounded-md border border-border bg-background px-3 py-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Missing / Skipped</span>
              <span>{fmt(analysis.missingRatePct, 1)}%</span>
            </div>
            <div className="text-base font-bold text-foreground mt-0.5">
              {analysis.missingCount}
              {analysis.preferNotCount > 0 && (
                <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                  ({analysis.preferNotCount} refused)
                </span>
              )}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background px-3 py-2 min-w-0">
            <div className="text-[11px] text-muted-foreground truncate">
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
            <div className="text-base font-bold text-foreground truncate mt-0.5" title={primaryMetricValue}>
              {primaryMetricValue}
            </div>
            <div className="text-[11px] text-muted-foreground truncate" title={primaryMetricSub}>
              {primaryMetricSub}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background px-3 py-2 min-w-0">
            <div className="text-[11px] text-muted-foreground truncate">{secondaryMetricLabel}</div>
            <div className="text-base font-bold text-foreground truncate mt-0.5" title={secondaryMetricValue}>
              {secondaryMetricValue}
            </div>
            <div className="text-[11px] text-muted-foreground truncate" title={secondaryMetricSub}>
              {secondaryMetricSub}
            </div>
          </div>
        </div>
      </div>

      {/* Fixed-Viewport Split Workbench */}
      <div className="grid flex-1 min-h-0 grid-cols-1 gap-3 p-3 sm:p-4 lg:grid-cols-12 lg:overflow-hidden">
        {/* LEFT PANE: Interactive D3.js Graph Studio & Provenance */}
        <div className="flex flex-col min-h-0 space-y-3 lg:col-span-7 lg:overflow-y-auto pr-0.5">
          <Card className="shadow-none flex flex-col">
            <CardHeader className="border-b border-border pb-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <CardTitle className="text-sm font-semibold">Interactive Question Graph</CardTitle>
                    <CardDescription className="text-[11px]">
                      D3.js visualization with SVG &amp; high-resolution PNG export
                    </CardDescription>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Color palette"
                    value={paletteId}
                    onChange={(e) => setPaletteId(e.target.value as D3PaletteId)}
                    className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none"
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
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={downloading || d3Figure.kind === "empty"}
                    onClick={() => handleDownloadFigure("svg")}
                  >
                    <FileCode className="h-3.5 w-3.5" />
                    <span>SVG</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={downloading || d3Figure.kind === "empty"}
                    onClick={() => handleDownloadFigure("png")}
                  >
                    <ImageDown className="h-3.5 w-3.5" />
                    <span>PNG (3x)</span>
                  </Button>
                </div>
              </div>

              {/* Chart Mode Switcher */}
              <div className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/40 p-1">
                {supportedChartModes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setChartMode(m.id)}
                    className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                      chartMode === m.id
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Stratify & Custom Title Controls */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {candidateGroupingQuestions.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="stratify-select"
                      className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground shrink-0"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Stratify:
                    </label>
                    <select
                      id="stratify-select"
                      value={groupByQuestionId}
                      onChange={(e) => setGroupByQuestionId(e.target.value)}
                      className="h-7.5 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none"
                    >
                      <option value="">None (Overall)</option>
                      {candidateGroupingQuestions.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.text}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="figure-title-input"
                    className="text-[11px] font-medium text-muted-foreground shrink-0"
                  >
                    Title:
                  </label>
                  <input
                    id="figure-title-input"
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder={question.text}
                    className="h-7.5 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-3 sm:p-4">
              <D3FigureCanvas
                figure={d3Figure}
                paletteId={paletteId}
                customTitle={customTitle}
                svgRef={svgRef}
              />
            </CardContent>
          </Card>

          {/* Collection Channel & Review Provenance Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Card className="shadow-none">
              <CardHeader className="border-b border-border py-2.5 px-3.5">
                <CardTitle className="text-xs font-semibold">Collection Channels</CardTitle>
              </CardHeader>
              <CardContent className="p-3.5 space-y-2">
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
              <CardHeader className="border-b border-border py-2.5 px-3.5">
                <CardTitle className="text-xs font-semibold">
                  {analysis.reviewBreakdown.length > 0 ? "Quality Review Status" : "Timeline Summary"}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3.5 space-y-1.5">
                {analysis.reviewBreakdown.length > 0 ? (
                  analysis.reviewBreakdown.map((rev) => (
                    <div key={rev.status} className="flex items-center justify-between text-xs">
                      <Badge variant="outline" className="text-[11px]">
                        {rev.status}
                      </Badge>
                      <span className="font-mono text-muted-foreground">
                        {rev.count} ({fmt(rev.pct, 1)}%)
                      </span>
                    </div>
                  ))
                ) : analysis.timeline.length > 0 ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Active days</span>
                      <span className="font-mono font-semibold">{analysis.timeline.length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">First entry</span>
                      <span className="font-mono">{analysis.timeline[0]?.date}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Latest entry</span>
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
        </div>

        {/* RIGHT PANE: Independently Scrollable Statistical Data & Answers */}
        <div className="flex flex-col min-h-0 rounded-lg border border-border bg-card lg:col-span-5 lg:overflow-hidden">
          <div className="shrink-0 flex items-center justify-between border-b border-border bg-muted/25 px-3 py-2">
            <div className="flex items-center gap-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "stats"}
                onClick={() => setRightTab("stats")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  rightTab === "stats"
                    ? "bg-background text-foreground shadow-2xs border border-border/60"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Table2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Analysis &amp; Data</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "answers"}
                onClick={() => setRightTab("answers")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  rightTab === "answers"
                    ? "bg-background text-foreground shadow-2xs border border-border/60"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <ListChecks className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Answers ({filteredEntries.length})</span>
              </button>
            </div>

            {sourceKind === "study" && (
              <Link
                href={`/researcher/studies/${parentId}?view=visualizations`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                <Sparkles className="h-3 w-3" />
                <span className="hidden sm:inline">Full Studio</span>
              </Link>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
            {rightTab === "stats" ? (
              <>
                {/* Subgroup Stratification & Inferential Test */}
                {stratification && (
                  <div className="rounded-md border border-border bg-muted/15 p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-foreground">
                        By &ldquo;{stratification.groupingQuestion.text}&rdquo;
                      </div>
                      {stratification.numericTest && (
                        <Badge
                          variant={stratification.numericTest.significant ? "default" : "secondary"}
                          className="font-mono text-[11px]"
                        >
                          {stratification.numericTest.statisticLabel} ={" "}
                          {fmt(stratification.numericTest.statistic)}, p ={" "}
                          {formatPVal(stratification.numericTest.pValue)}
                        </Badge>
                      )}
                      {stratification.crosstab && stratification.crosstab.pValue !== null && (
                        <Badge
                          variant={stratification.crosstab.pValue < 0.05 ? "default" : "secondary"}
                          className="font-mono text-[11px]"
                        >
                          p = {formatPVal(stratification.crosstab.pValue)}
                          {stratification.crosstab.cramersV !== null
                            ? ` · V = ${fmt(stratification.crosstab.cramersV, 3)}`
                            : ""}
                        </Badge>
                      )}
                    </div>

                    {stratification.mode === "numeric_by_group" &&
                      stratification.numericGroups && (
                        <>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b border-border text-muted-foreground">
                                <tr>
                                  <th className="py-1.5 pr-2 font-medium">Group</th>
                                  <th className="py-1.5 px-2 font-medium text-right">n</th>
                                  <th className="py-1.5 px-2 font-medium text-right">Mean ± SD</th>
                                  <th className="py-1.5 pl-2 font-medium text-right">Med (IQR)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {stratification.numericGroups.map((g) => (
                                  <tr key={g.group}>
                                    <td className="py-1.5 pr-2 font-medium">{g.group}</td>
                                    <td className="py-1.5 px-2 text-right font-mono">{g.n}</td>
                                    <td className="py-1.5 px-2 text-right font-mono">
                                      {fmt(g.mean)} ± {fmt(g.sd)}
                                    </td>
                                    <td className="py-1.5 pl-2 text-right font-mono">
                                      {fmt(g.median)} ({fmt(g.iqr)})
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {stratification.numericTest && (
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                              {stratification.numericTest.interpretation}
                            </p>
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
                                  <th className="py-1.5 pr-2 font-medium">Option</th>
                                  {stratification.crosstab.groupCategories.map((g) => (
                                    <th key={g} className="py-1.5 px-2 font-medium text-right">
                                      {g}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {stratification.crosstab.targetCategories.map((row) => (
                                  <tr key={row}>
                                    <td className="py-1.5 pr-2 font-medium">{row}</td>
                                    {stratification.crosstab!.groupCategories.map((col) => {
                                      const c = stratification.crosstab!.counts[row]?.[col] ?? 0;
                                      const tot = stratification.crosstab!.colTotals[col] ?? 0;
                                      return (
                                        <td key={col} className="py-1.5 px-2 text-right font-mono">
                                          {c} ({fmt(tot > 0 ? (c / tot) * 100 : 0, 0)}%)
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {stratification.crosstab.lowExpectedWarning && (
                            <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>Cell expected count &lt; 5; interpret cautiously.</span>
                            </div>
                          )}
                        </>
                      )}
                  </div>
                )}

                {/* NUMERIC STATS */}
                {analysis.numeric && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Descriptive &amp; Dispersion Metrics
                      </h3>
                      <dl className="space-y-1.5 text-xs">
                        {[
                          ["Sample Size (n)", String(analysis.numeric.n)],
                          ["Sum", fmt(analysis.numeric.sum)],
                          ["Mean", fmt(analysis.numeric.mean, 3)],
                          ["95% CI of Mean", `[${fmt(analysis.numeric.ci95Low)}, ${fmt(analysis.numeric.ci95High)}]`],
                          ["Standard Deviation (SD)", fmt(analysis.numeric.sd, 3)],
                          ["Standard Error (SE)", fmt(analysis.numeric.se, 3)],
                          ["Sample Variance", fmt(analysis.numeric.variance, 3)],
                          ["Coeff. of Variation", analysis.numeric.cvPct !== null ? `${fmt(analysis.numeric.cvPct, 1)}%` : "—"],
                          ["Median (P50)", fmt(analysis.numeric.median)],
                          ["IQR (Q1–Q3)", `${fmt(analysis.numeric.iqr)} (${fmt(analysis.numeric.q1)}–${fmt(analysis.numeric.q3)})`],
                          ["Min / Max", `${analysis.numeric.min} / ${analysis.numeric.max}`],
                          ["Skewness", analysis.numeric.skewness !== null ? fmt(analysis.numeric.skewness, 3) : "—"],
                          ["Outlier Fences", `[${fmt(analysis.numeric.lowFence)}, ${fmt(analysis.numeric.highFence)}]`],
                        ].map(([lbl, val]) => (
                          <div
                            key={lbl}
                            className="flex items-center justify-between border-b border-border/50 pb-1"
                          >
                            <dt className="text-muted-foreground">{lbl}</dt>
                            <dd className="font-mono font-semibold text-foreground">{val}</dd>
                          </div>
                        ))}
                      </dl>
                      {analysis.numeric.outliers.length > 0 && (
                        <div className="mt-2.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs">
                          <div className="font-semibold text-amber-700 dark:text-amber-300">
                            Outliers ({analysis.numeric.outliers.length}):
                          </div>
                          <div className="font-mono text-muted-foreground mt-0.5">
                            {analysis.numeric.outliers.join(", ")}
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Percentiles
                      </h3>
                      <div className="grid grid-cols-7 gap-1 text-center">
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
                            className="rounded-sm border border-border bg-muted/30 px-1 py-1.5"
                          >
                            <div className="text-[11px] text-muted-foreground">{lbl}</div>
                            <div className="text-[11px] font-bold font-mono">{fmt(val, 1)}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {analysis.numeric.discreteCounts.length <= 25 && (
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Value Frequency
                        </h3>
                        {analysis.numeric.discreteCounts.map((item) => (
                          <div key={item.value} className="space-y-0.5">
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
                    )}
                  </div>
                )}

                {/* CATEGORICAL & MULTICHOICE */}
                {analysis.categorical && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Frequency &amp; 95% Wilson CI
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-border text-muted-foreground">
                            <tr>
                              <th className="py-1.5 pr-2 font-medium">Option</th>
                              <th className="py-1.5 px-2 font-medium text-right">n</th>
                              <th className="py-1.5 px-2 font-medium text-right">Valid %</th>
                              <th className="py-1.5 pl-2 font-medium text-right">95% CI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {analysis.categorical.rows.map((row) => (
                              <tr
                                key={row.label}
                                onClick={() => {
                                  setFilterOption(row.label);
                                  setRightTab("answers");
                                }}
                                title="Click to inspect matching answers"
                                className="hover:bg-muted/30 cursor-pointer"
                              >
                                <td className="py-2 pr-2 font-medium text-foreground">{row.label}</td>
                                <td className="py-2 px-2 text-right font-mono font-semibold">
                                  {row.count}
                                </td>
                                <td className="py-2 px-2 text-right font-mono">
                                  {fmt(row.validPct, 1)}%
                                </td>
                                <td className="py-2 pl-2 text-right font-mono text-[11px] text-muted-foreground">
                                  [{fmt(row.ci95LowPct, 1)}–{fmt(row.ci95HighPct, 1)}%]
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {analysis.kind === "multichoice" &&
                      analysis.categorical.combinations.length > 0 && (
                        <div className="space-y-1.5">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Top Selected Combinations
                          </h3>
                          {analysis.categorical.combinations.map((c) => (
                            <div
                              key={c.labelText}
                              className="flex items-center justify-between rounded-sm border border-border bg-muted/20 px-2.5 py-1.5 text-xs"
                            >
                              <span className="truncate font-medium">{c.labelText}</span>
                              <span className="font-mono text-muted-foreground shrink-0 ml-2">
                                {c.count} ({fmt(c.pct, 1)}%)
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                    {analysis.kind === "multichoice" &&
                      analysis.categorical.coOccurrences.length > 0 && (
                        <div className="space-y-1.5">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Co-occurring Option Pairs
                          </h3>
                          {analysis.categorical.coOccurrences.map((pair) => (
                            <div
                              key={`${pair.a}-${pair.b}`}
                              className="flex items-center justify-between rounded-sm border border-border bg-muted/20 px-2.5 py-1.5 text-xs"
                            >
                              <span className="truncate">
                                {pair.a} <span className="text-muted-foreground">+</span> {pair.b}
                              </span>
                              <Badge variant="secondary" className="font-mono text-[11px]">
                                {pair.count}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                )}

                {/* GRID MATRIX */}
                {analysis.grid && (
                  <div className="space-y-2 overflow-x-auto">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Grid Matrix Breakdown
                    </h3>
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border text-muted-foreground">
                        <tr>
                          <th className="py-1.5 pr-2 font-medium">Row</th>
                          {analysis.grid[0]?.cells.map((c) => (
                            <th key={c.optionValue} className="py-1.5 px-1.5 font-medium text-right">
                              {c.optionText}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {analysis.grid.map((row) => (
                          <tr key={row.rowId}>
                            <td className="py-2 pr-2 font-medium">{row.rowText}</td>
                            {row.cells.map((c) => (
                              <td key={c.optionValue} className="py-2 px-1.5 text-right font-mono">
                                {c.count}
                                <span className="block text-[11px] text-muted-foreground">
                                  {fmt(c.rowPct, 0)}%
                                </span>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* TEXT / DATE / TIME / FILE */}
                {analysis.textStats && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-md border border-border p-2.5">
                        <div className="text-muted-foreground">Average Chars</div>
                        <div className="text-sm font-bold font-mono mt-0.5">
                          {fmt(analysis.textStats.avgChars, 0)}
                        </div>
                      </div>
                      <div className="rounded-md border border-border p-2.5">
                        <div className="text-muted-foreground">Word Span</div>
                        <div className="text-sm font-bold font-mono mt-0.5">
                          {analysis.textStats.minWords} – {analysis.textStats.maxWords}
                        </div>
                      </div>
                    </div>

                    {analysis.textStats.topKeywords.length > 0 && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                          Frequent Keywords
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {analysis.textStats.topKeywords.map((k) => (
                            <button
                              key={k.word}
                              type="button"
                              onClick={() => {
                                setSearch(k.word);
                                setRightTab("answers");
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs hover:bg-muted"
                            >
                              <span className="font-medium">{k.word}</span>
                              <span className="font-mono text-muted-foreground">{k.count}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              /* INDIVIDUAL ANSWERS TAB */
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative flex-1 min-w-[140px]">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Filter answers..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="h-7.5 w-full rounded-md border border-border bg-background pl-8 pr-2 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <select
                    aria-label="Filter answer status"
                    value={filterOption}
                    onChange={(e) => setFilterOption(e.target.value)}
                    className="h-7.5 rounded-md border border-border bg-background px-1.5 text-xs focus:outline-none"
                  >
                    <option value="ALL">All</option>
                    <option value="ANSWERED">Answered</option>
                    <option value="MISSING">Missing</option>
                    {analysis.categorical?.rows.map((r) => (
                      <option key={r.label} value={r.label}>
                        {r.label}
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
                    className="h-7.5 rounded-md border border-border bg-background px-1.5 text-xs focus:outline-none"
                  >
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                    <option value="val_asc">Asc</option>
                    <option value="val_desc">Desc</option>
                  </select>
                </div>

                {filteredEntries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No matching entries.
                  </p>
                ) : (
                  <div className="divide-y divide-border rounded-md border border-border">
                    {filteredEntries.slice(0, pageLimit).map((entry) => (
                      <div key={entry.responseId} className="p-2.5 text-xs space-y-1 hover:bg-muted/20">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="font-mono font-semibold text-foreground">
                            Resp {entry.respondentCode.replace("resp_", "").slice(0, 8).toUpperCase()}
                          </span>
                          <span>{formatDateTime(entry.submittedAt)}</span>
                        </div>
                        <div className="text-foreground break-words">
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
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {filteredEntries.length > pageLimit && (
                  <div className="text-center">
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => setPageLimit((prev) => prev + 100)}
                    >
                      Show more ({filteredEntries.length - pageLimit} left)
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
