"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AreaChart,
  BarChart2,
  BarChart3,
  BoxSelect,
  Code2,
  Download,
  Grid3x3,
  Image as ImageIcon,
  Loader2,
  PieChart,
  Play,
  RotateCcw,
  ScatterChart,
  Table2,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  disposeGraphSandbox,
  runPlotInSandbox,
  type GraphOutputFormat,
  type GraphSandboxStatus,
} from "@/lib/graphSandbox";
import {
  buildTemplateScriptForStudy,
  GRAPH_TYPE_OPTIONS,
  inferDefaultMapping,
  parseCsvPreview,
  recommendTemplateForStudy,
  stripCodebookComments,
  type GraphColumnMapping,
  type GraphTemplateKind,
} from "@/lib/graphStudyDataset";
import { Button } from "../components/ui/Button";

const SAMPLE_CSV = `group,week,value
Control,1,18.2
Control,2,19.1
Control,3,20.4
Control,4,20.8
Intervention,1,17.8
Intervention,2,21.3
Intervention,3,24.6
Intervention,4,27.2`;

type ChartKind = Exclude<GraphTemplateKind, "auto">;
type RunState = "idle" | "loading" | "running" | "error";

interface ResearcherStudySummary {
  id: string;
  title: string;
  status: string;
  _count?: {
    responses: number;
    questions: number;
  };
}

const CHART_ICONS: Record<ChartKind, typeof BarChart2> = {
  bar: BarChart2,
  grouped_bar: BarChart3,
  line: TrendingUp,
  area: AreaChart,
  hist: BarChart2,
  box: BoxSelect,
  scatter: ScatterChart,
  pie: PieChart,
  heatmap: Grid3x3,
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The graph could not be generated.";
}

export function GraphBuilder({ initialStudyId }: { initialStudyId?: string }) {
  const initialPreview = useMemo(() => parseCsvPreview(SAMPLE_CSV), []);
  const initialChart = useMemo(() => recommendTemplateForStudy(initialPreview), [initialPreview]);
  const initialMapping = useMemo(
    () => inferDefaultMapping(initialChart, initialPreview),
    [initialChart, initialPreview]
  );

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [fileName, setFileName] = useState("");
  const [activeChart, setActiveChart] = useState<ChartKind>(initialChart);
  const [mapping, setMapping] = useState<GraphColumnMapping>(initialMapping);
  const [code, setCode] = useState(() =>
    buildTemplateScriptForStudy(initialChart, "Outcome over time", initialPreview, initialMapping)
  );
  const [format, setFormat] = useState<GraphOutputFormat>("png");
  const [runState, setRunState] = useState<RunState>("idle");
  const [image, setImage] = useState<string | null>(null);
  const [emptyPlot, setEmptyPlot] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [error, setError] = useState("");
  const [hasExecutedOnce, setHasExecutedOnce] = useState(false);
  const runSequence = useRef(0);

  const [studies, setStudies] = useState<ResearcherStudySummary[]>([]);
  const [studiesLoading, setStudiesLoading] = useState(true);
  const [selectedStudyId, setSelectedStudyId] = useState(initialStudyId || "");
  const [loadingStudyCsv, setLoadingStudyCsv] = useState(false);
  const [studyLoadError, setStudyLoadError] = useState("");
  const [copiedColumn, setCopiedColumn] = useState("");
  const [editorTab, setEditorTab] = useState<"script" | "data">("script");
  const [editingRawCsv, setEditingRawCsv] = useState(false);
  const initialLoadedRef = useRef(false);

  const csvPreview = useMemo(() => parseCsvPreview(csvText), [csvText]);
  const activeDatasetTitle = useMemo(
    () => studies.find((s) => s.id === selectedStudyId)?.title || fileName || "Outcome over time",
    [studies, selectedStudyId, fileName]
  );

  useEffect(() => () => disposeGraphSandbox(), []);

  useEffect(() => {
    let active = true;
    async function loadStudies() {
      try {
        setStudiesLoading(true);
        const res = await fetch("/api/studies");
        if (!res.ok) return;
        const data = (await res.json()) as { studies?: ResearcherStudySummary[] };
        if (active && Array.isArray(data.studies)) {
          setStudies(data.studies);
        }
      } catch {
        // Sample and uploaded CSV datasets remain available
      } finally {
        if (active) setStudiesLoading(false);
      }
    }
    void loadStudies();
    return () => {
      active = false;
    };
  }, []);

  const executeCode = useCallback(
    async (scriptToRun: string, csvToRun: string, outputFormat: GraphOutputFormat) => {
      const runId = ++runSequence.current;
      setRunState("running");
      setImage(null);
      setEmptyPlot(false);
      setStdout("");
      setStderr("");
      setError("");

      try {
        const result = await runPlotInSandbox({
          code: scriptToRun,
          csvText: csvToRun,
          format: outputFormat,
          onStatus: (status: GraphSandboxStatus) => {
            if (runSequence.current === runId) {
              setRunState(status === "loading" ? "loading" : "running");
            }
          },
        });
        if (runSequence.current !== runId) return;
        setHasExecutedOnce(true);
        setImage(result.image);
        setEmptyPlot(result.emptyPlot);
        setStdout(result.stdout);
        setStderr(result.stderr);
        setRunState("idle");
      } catch (runError) {
        if (runSequence.current !== runId) return;
        if (runError instanceof Error && runError.name === "AbortError") {
          setRunState("idle");
          return;
        }
        setError(errorMessage(runError));
        setRunState("error");
      }
    },
    []
  );

  const loadStudyDataset = useCallback(
    async (studyId: string) => {
      setSelectedStudyId(studyId);
      setStudyLoadError("");

      if (!studyId) {
        const samplePreview = parseCsvPreview(SAMPLE_CSV);
        const recChart = recommendTemplateForStudy(samplePreview);
        const recMap = inferDefaultMapping(recChart, samplePreview);
        setCsvText(SAMPLE_CSV);
        setFileName("");
        setActiveChart(recChart);
        setMapping(recMap);
        setCode(buildTemplateScriptForStudy(recChart, "Outcome over time", samplePreview, recMap));
        setImage(null);
        setEmptyPlot(false);
        setError("");
        return;
      }

      setLoadingStudyCsv(true);
      try {
        const res = await fetch(`/api/studies/${encodeURIComponent(studyId)}/export`);
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error || "Could not load study dataset.");
        }

        const rawCsv = await res.text();
        const cleanCsv = stripCodebookComments(rawCsv);
        const studyTitle = studies.find((s) => s.id === studyId)?.title || "Study Dataset";
        const preview = parseCsvPreview(cleanCsv);
        const recChart = recommendTemplateForStudy(preview);
        const recMap = inferDefaultMapping(recChart, preview);
        const nextCode = buildTemplateScriptForStudy(recChart, studyTitle, preview, recMap);

        setCsvText(cleanCsv);
        setFileName(studyTitle);
        setActiveChart(recChart);
        setMapping(recMap);
        setCode(nextCode);
        setError("");
        setImage(null);
        setEmptyPlot(false);
      } catch (err) {
        setStudyLoadError(errorMessage(err));
      } finally {
        setLoadingStudyCsv(false);
      }
    },
    [studies]
  );

  useEffect(() => {
    if (!initialStudyId || initialLoadedRef.current || studiesLoading) return;
    initialLoadedRef.current = true;
    void loadStudyDataset(initialStudyId);
  }, [initialStudyId, studiesLoading, loadStudyDataset]);

  function handleRun() {
    void executeCode(code, csvText, format);
  }

  function handleCancel() {
    runSequence.current += 1;
    disposeGraphSandbox();
    setRunState("idle");
    setError("");
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const raw = await file.text();
      const clean = stripCodebookComments(raw);
      const preview = parseCsvPreview(clean);
      const recChart = recommendTemplateForStudy(preview);
      const recMap = inferDefaultMapping(recChart, preview);
      setSelectedStudyId("");
      setStudyLoadError("");
      setCsvText(clean);
      setFileName(file.name);
      setActiveChart(recChart);
      setMapping(recMap);
      setCode(buildTemplateScriptForStudy(recChart, file.name, preview, recMap));
      setError("");
      setImage(null);
    } catch (fileError) {
      setError(`Unable to read the selected CSV: ${errorMessage(fileError)}`);
    } finally {
      event.target.value = "";
    }
  }

  function handleCopyColumn(colName: string) {
    const expr = `data[${JSON.stringify(colName)}]`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(expr);
      setCopiedColumn(colName);
      window.setTimeout(() => setCopiedColumn(""), 1500);
    }
  }

  function selectChartType(kind: ChartKind) {
    const nextMapping = inferDefaultMapping(kind, csvPreview);
    const nextCode = buildTemplateScriptForStudy(kind, activeDatasetTitle, csvPreview, nextMapping);
    setActiveChart(kind);
    setMapping(nextMapping);
    setCode(nextCode);
    if (hasExecutedOnce) {
      void executeCode(nextCode, csvText, format);
    }
  }

  function updateMappingField(field: keyof GraphColumnMapping, value: string) {
    const nextMapping: GraphColumnMapping = {
      ...mapping,
      [field]: value || undefined,
    };
    const nextCode = buildTemplateScriptForStudy(
      activeChart,
      activeDatasetTitle,
      csvPreview,
      nextMapping
    );
    setMapping(nextMapping);
    setCode(nextCode);
    if (hasExecutedOnce) {
      void executeCode(nextCode, csvText, format);
    }
  }

  function downloadScript() {
    const url = URL.createObjectURL(new Blob([code], { type: "text/x-python;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "tinat-graph.py";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const isRunning = runState === "loading" || runState === "running";
  const selectableColumns = useMemo(
    () => csvPreview.headers.filter((h) => !h.includes("[FREE_TEXT_NEEDS_REVIEW]")),
    [csvPreview.headers]
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-5 md:px-6 md:py-6">
      {/* Consistent Research Tools Header */}
      <header className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Research analysis
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Python Graph Builder
            </h1>
            <span className="rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              pandas · matplotlib
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose a graph type, map study columns, or edit Python directly. Press{" "}
            <kbd className="rounded-xs border border-border bg-muted px-1 py-0.5 font-mono text-[10px]">
              Ctrl+Enter
            </kbd>{" "}
            to run.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            id="graph-study-select"
            aria-label="Load data from your study"
            value={selectedStudyId}
            disabled={studiesLoading || loadingStudyCsv}
            onChange={(event) => void loadStudyDataset(event.target.value)}
            className="h-9 max-w-[240px] rounded-sm border border-border bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">{studiesLoading ? "Loading studies…" : "Sample dataset"}</option>
            {studies.map((study) => (
              <option key={study.id} value={study.id}>
                {study.title} ({study._count?.responses ?? 0})
              </option>
            ))}
          </select>

          <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted">
            <Upload className="h-3.5 w-3.5 text-muted-foreground" />
            <span>CSV</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={handleFileChange}
            />
          </label>

          <div
            className="inline-flex h-9 items-center rounded-sm border border-border bg-muted/40 p-0.5"
            role="group"
            aria-label="Chart output format"
          >
            {(["png", "svg"] as const).map((outputFormat) => (
              <button
                key={outputFormat}
                type="button"
                aria-pressed={format === outputFormat}
                onClick={() => setFormat(outputFormat)}
                className={`h-full rounded-xs px-2.5 text-[11px] font-medium uppercase transition-colors ${
                  format === outputFormat
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {outputFormat}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={downloadScript}
            className="h-9 gap-1.5 text-xs"
            title="Download Python script (.py)"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">.py</span>
          </Button>

          {isRunning ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCancel}
              className="h-9 gap-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={handleRun}
              disabled={loadingStudyCsv}
              className="h-9 gap-1.5 bg-emerald-700 px-4 text-xs text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Run
            </Button>
          )}
        </div>
      </header>

      {/* Chart Type Selector + Column Mapping Toolbar */}
      <section
        aria-label="Graph type and column mapping"
        className="rounded-md border border-border bg-card p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chart type">
          {GRAPH_TYPE_OPTIONS.map((option) => {
            const Icon = CHART_ICONS[option.id];
            const isActive = activeChart === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isActive}
                title={option.description}
                onClick={() => selectChartType(option.id)}
                className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? "border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>

        {selectableColumns.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-2.5 text-xs">
            <label className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">X / Category</span>
              <select
                aria-label="X or category column"
                value={mapping.xCol || ""}
                onChange={(event) => updateMappingField("xCol", event.target.value)}
                className="h-8 max-w-[180px] rounded-sm border border-border bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Auto</option>
                {selectableColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Y / Metric</span>
              <select
                aria-label="Y or metric column"
                value={mapping.yCol || ""}
                onChange={(event) => updateMappingField("yCol", event.target.value)}
                className="h-8 max-w-[180px] rounded-sm border border-border bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Auto</option>
                {selectableColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Group</span>
              <select
                aria-label="Grouping column"
                value={mapping.groupCol || ""}
                onChange={(event) => updateMappingField("groupCol", event.target.value)}
                className="h-8 max-w-[180px] rounded-sm border border-border bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">None</option>
                {selectableColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </section>

      {(loadingStudyCsv || studyLoadError) && (
        <div className="flex items-center gap-2 text-xs">
          {loadingStudyCsv && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading de-identified study dataset…
            </span>
          )}
          {studyLoadError && (
            <span role="alert" className="font-medium text-destructive">
              {studyLoadError}
            </span>
          )}
        </div>
      )}

      {/* Split Minimal Workbench */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* Left: Unified Script / Data Card */}
        <section className="xl:col-span-6 overflow-hidden rounded-md border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEditorTab("script")}
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                  editorTab === "script"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Script
              </button>
              <button
                type="button"
                onClick={() => setEditorTab("data")}
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                  editorTab === "data"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Data ({csvPreview.rowCount})
              </button>
            </div>

            {editorTab === "script" ? (
              <button
                type="button"
                onClick={() => selectChartType(activeChart)}
                className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
              >
                Reset template
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEditingRawCsv((v) => !v)}
                className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
              >
                {editingRawCsv ? "Table preview" : "Edit raw CSV"}
              </button>
            )}
          </div>

          {editorTab === "script" ? (
            <div>
              {csvPreview.headers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border/70 bg-muted/20 px-3.5 py-2">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Columns:
                  </span>
                  {csvPreview.headers.map((header) => (
                    <button
                      key={header}
                      type="button"
                      onClick={() => handleCopyColumn(header)}
                      title={`Copy data[${JSON.stringify(header)}]`}
                      className="rounded-xs border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground transition-colors hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-400"
                    >
                      {copiedColumn === header ? "Copied!" : header}
                    </button>
                  ))}
                </div>
              )}

              <label htmlFor="graph-python-code" className="sr-only">
                Python graph script
              </label>
              <textarea
                id="graph-python-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                }}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !isRunning) {
                    event.preventDefault();
                    handleRun();
                  }
                }}
                spellCheck={false}
                rows={18}
                className="block w-full resize-y bg-transparent px-4 py-3.5 font-mono text-xs leading-5 text-foreground outline-none"
              />
            </div>
          ) : editingRawCsv ? (
            <div className="p-3">
              <label htmlFor="graph-csv-data" className="sr-only">
                Editable CSV data
              </label>
              <textarea
                id="graph-csv-data"
                value={csvText}
                onChange={(event) => {
                  setCsvText(event.target.value);
                  setFileName("");
                  setSelectedStudyId("");
                }}
                spellCheck={false}
                rows={18}
                className="w-full resize-y rounded-sm border border-border bg-background px-3 py-2.5 font-mono text-xs leading-5 text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          ) : (
            <div className="max-h-[430px] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-border bg-muted/70 backdrop-blur-xs">
                  <tr>
                    <th className="w-10 px-3 py-2 font-mono text-[10px] text-muted-foreground">#</th>
                    {csvPreview.headers.map((header) => (
                      <th
                        key={header}
                        className="max-w-[180px] truncate px-3 py-2 font-medium text-foreground"
                        title={header}
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {csvPreview.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, csvPreview.headers.length + 1)}
                        className="px-4 py-10 text-center text-muted-foreground"
                      >
                        No data rows in the current dataset.
                      </td>
                    </tr>
                  ) : (
                    csvPreview.rows.slice(0, 50).map((row, rowIndex) => (
                      <tr key={rowIndex} className="hover:bg-muted/25">
                        <td className="px-3 py-1.5 font-mono text-[10px] text-muted-foreground">
                          {rowIndex + 1}
                        </td>
                        {csvPreview.headers.map((_, colIndex) => (
                          <td
                            key={colIndex}
                            className="max-w-[180px] truncate px-3 py-1.5 text-foreground"
                            title={row[colIndex] ?? ""}
                          >
                            {row[colIndex] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Minimal Chart Preview & Diagnostics */}
        <section className="xl:col-span-6 space-y-4">
          <div className="overflow-hidden rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-foreground">
                  {fileName ? fileName : "Chart preview"}
                </span>
              </div>
              {image && (
                <a
                  href={image}
                  download={`tinat-${activeChart}.${format}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download {format.toUpperCase()}
                </a>
              )}
            </div>

            <div className="p-3.5">
              {isRunning ? (
                <div className="flex min-h-[380px] flex-col items-center justify-center gap-2.5 rounded-sm border border-dashed border-border bg-muted/20 text-center">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                  <p className="text-xs font-medium text-foreground">
                    {runState === "loading"
                      ? "Downloading Python runtime & packages…"
                      : "Rendering figure…"}
                  </p>
                  {runState === "loading" && (
                    <p className="max-w-xs text-[11px] text-muted-foreground">
                      Only happens on your first run in this session.
                    </p>
                  )}
                </div>
              ) : image ? (
                <div className="overflow-auto rounded-sm border border-border/60 bg-white p-3">
                  <img
                    src={image}
                    alt={`Generated ${activeChart} chart from the Python script`}
                    className="mx-auto h-auto max-w-full"
                  />
                </div>
              ) : emptyPlot ? (
                <div className="flex min-h-[380px] flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-amber-500/40 bg-amber-500/5 px-5 text-center">
                  <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <p className="text-sm font-medium text-foreground">No chart data was produced</p>
                  <p className="max-w-xs text-xs text-muted-foreground">
                    Plot data on a matplotlib figure in your script, then click Run.
                  </p>
                </div>
              ) : (
                <div className="flex min-h-[380px] flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-border bg-muted/15 px-5 text-center">
                  <ImageIcon className="h-5 w-5 text-muted-foreground/70" />
                  <p className="text-xs font-medium text-foreground">Ready to plot</p>
                  <p className="max-w-xs text-[11px] text-muted-foreground">
                    Choose a chart type above or click Run to render your figure.
                  </p>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="overflow-hidden rounded-md border border-destructive/40 bg-card">
              <div className="flex items-center gap-2 border-b border-destructive/20 bg-destructive/5 px-3.5 py-2 text-xs font-medium text-destructive">
                <AlertCircle className="h-3.5 w-3.5" />
                Python traceback / execution error
              </div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words p-3.5 font-mono text-xs leading-5 text-foreground">
                {error}
              </pre>
            </div>
          )}

          {(stdout || stderr) && (
            <div className="overflow-hidden rounded-md border border-border bg-card">
              <div className="border-b border-border px-3.5 py-2 text-xs font-medium text-foreground">
                Console output
              </div>
              <div className="space-y-2 p-3.5">
                {stdout && (
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-muted/40 p-2.5 font-mono text-xs leading-5">
                    {stdout}
                  </pre>
                )}
                {stderr && (
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-muted/40 p-2.5 font-mono text-xs leading-5 text-amber-700 dark:text-amber-300">
                    {stderr}
                  </pre>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
