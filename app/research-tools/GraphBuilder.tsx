/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  AreaChart,
  BarChart2,
  BarChart3,
  BoxSelect,
  Check,
  Code2,
  Download,
  GitCommitHorizontal,
  Grid3x3,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  PieChart,
  Play,
  RotateCcw,
  Ruler,
  ScatterChart,
  Search,
  Table2,
  TrendingUp,
  Upload,
  Zap,
} from "lucide-react";
import {
  disposeGraphSandbox,
  runPlotInSandbox,
  type GraphOutputFormat,
  type GraphSandboxStatus,
} from "@/lib/graphSandbox";
import {
  ALL_GRAPH_TYPE_OPTIONS,
  appendOperationalizedCsvColumns,
  buildFilteredCsv,
  buildTemplateScriptForStudy,
  inferDefaultMapping,
  parseCsvPreview,
  parseCsvTable,
  reconcileMappingForTemplate,
  recommendTemplateForStudy,
  stripCodebookComments,
  type GraphColumnMapping,
  type GraphTemplateKind,
} from "@/lib/graphStudyDataset";
import {
  D3_PALETTES,
  prepareD3FigureData,
  type D3PaletteId,
} from "@/lib/d3FigureData";
import { D3FigureCanvas, downloadD3SvgElement } from "./D3FigureCanvas";
import { loadStudyOperationalization } from "@/lib/operationalization";
import { parseRowRangeIndices } from "@/lib/rowSelection";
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
  violin: Activity,
  ci_errorbar: Ruler,
  forest: GitCommitHorizontal,
  bland_altman: ScatterChart,
  scatter: ScatterChart,
  pie: PieChart,
  heatmap: Grid3x3,
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The graph could not be generated.";
}

export function GraphBuilder({
  initialStudyId,
  initialDatasetSource,
}: {
  initialStudyId?: string;
  initialDatasetSource?: string;
}) {
  const initialTable = useMemo(() => parseCsvTable(SAMPLE_CSV), []);
  const initialPreview = useMemo(() => parseCsvPreview(SAMPLE_CSV), []);
  const initialChart = useMemo(() => recommendTemplateForStudy(initialPreview), [initialPreview]);
  const initialMapping = useMemo(
    () => inferDefaultMapping(initialChart, initialPreview),
    [initialChart, initialPreview]
  );

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [fileName, setFileName] = useState("");
  const [selectedColumns, setSelectedColumns] = useState<string[]>(initialTable.headers);
  const [selectedRowIndices, setSelectedRowIndices] = useState<number[]>(() =>
    initialTable.rows.map((_, idx) => idx)
  );
  const [rowFilterQuery, setRowFilterQuery] = useState("");
  const [rowRangeInput, setRowRangeInput] = useState("");

  const [activeChart, setActiveChart] = useState<ChartKind>(initialChart);
  const [mapping, setMapping] = useState<GraphColumnMapping>(initialMapping);
  const [code, setCode] = useState(() =>
    buildTemplateScriptForStudy(initialChart, "Outcome over time", initialPreview, initialMapping)
  );
  const [scriptCustomized, setScriptCustomized] = useState(false);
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
  const [editorTab, setEditorTab] = useState<"script" | "data">("data");
  const [engineMode, setEngineMode] = useState<"d3" | "python">("d3");
  const [d3Palette, setD3Palette] = useState<D3PaletteId>("emerald");
  const [customTitle, setCustomTitle] = useState("");
  const [customXLabel, setCustomXLabel] = useState("");
  const [customYLabel, setCustomYLabel] = useState("");
  const [d3Downloading, setD3Downloading] = useState(false);
  const d3SvgRef = useRef<SVGSVGElement | null>(null);
  const [editingRawCsv, setEditingRawCsv] = useState(false);
  const [columnsExpanded, setColumnsExpanded] = useState(false);
  const [controlsExpanded, setControlsExpanded] = useState(true);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [pngScale, setPngScale] = useState<1 | 2 | 3>(3);
  const initialLoadedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("tinat_graph_builder_state") || "null");
      if (!saved || typeof saved !== "object") return;
      if (typeof saved.activeChart === "string") setActiveChart(saved.activeChart as ChartKind);
      if (saved.mapping && typeof saved.mapping === "object") setMapping(saved.mapping as GraphColumnMapping);
      if (typeof saved.customTitle === "string") setCustomTitle(saved.customTitle);
      if (typeof saved.customXLabel === "string") setCustomXLabel(saved.customXLabel);
      if (typeof saved.customYLabel === "string") setCustomYLabel(saved.customYLabel);
      if (typeof saved.d3Palette === "string") setD3Palette(saved.d3Palette as D3PaletteId);
      if (Array.isArray(saved.selectedColumns)) setSelectedColumns(saved.selectedColumns.filter((item: unknown) => typeof item === "string"));
      if (Array.isArray(saved.selectedRowIndices)) setSelectedRowIndices(saved.selectedRowIndices.filter((item: unknown) => typeof item === "number"));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        "tinat_graph_builder_state",
        JSON.stringify({ activeChart, mapping, customTitle, customXLabel, customYLabel, d3Palette, selectedColumns, selectedRowIndices })
      );
    } catch {}
  }, [activeChart, mapping, customTitle, customXLabel, customYLabel, d3Palette, selectedColumns, selectedRowIndices]);

  const fullTable = useMemo(() => parseCsvTable(csvText), [csvText]);
  const filteredCsvText = useMemo(
    () => buildFilteredCsv(csvText, selectedColumns, selectedRowIndices),
    [csvText, selectedColumns, selectedRowIndices]
  );
  const filteredPreview = useMemo(() => parseCsvPreview(filteredCsvText), [filteredCsvText]);

  const activeDatasetTitle = useMemo(
    () => studies.find((s) => s.id === selectedStudyId)?.title || fileName || "Outcome over time",
    [studies, selectedStudyId, fileName]
  );

  const d3Figure = useMemo(
    () => prepareD3FigureData(activeChart, activeDatasetTitle, filteredCsvText, mapping),
    [activeChart, activeDatasetTitle, filteredCsvText, mapping]
  );

  const matchingRows = useMemo(() => {
    const q = rowFilterQuery.trim().toLowerCase();
    return fullTable.rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => !q || row.some((cell) => cell.toLowerCase().includes(q)));
  }, [fullTable.rows, rowFilterQuery]);

  const selectedRowSet = useMemo(() => new Set(selectedRowIndices), [selectedRowIndices]);
  const selectedColumnSet = useMemo(() => new Set(selectedColumns), [selectedColumns]);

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

  const applyDataset = useCallback(
    (nextCsv: string, nextTitle: string) => {
      const table = parseCsvTable(nextCsv);
      const preview = parseCsvPreview(nextCsv);
      const recChart = recommendTemplateForStudy(preview);
      const recMap = inferDefaultMapping(recChart, preview);

      setCsvText(nextCsv);
      setSelectedColumns(table.headers);
      setSelectedRowIndices(table.rows.map((_, idx) => idx));
      setRowFilterQuery("");
      setRowRangeInput("");
      setActiveChart(recChart);
      setMapping(recMap);
      setCode(buildTemplateScriptForStudy(recChart, nextTitle, preview, recMap));
      setScriptCustomized(false);
      setImage(null);
      setEmptyPlot(false);
      setError("");
    },
    []
  );

  const executeCode = useCallback(
    async (scriptToRun: string, csvToRun: string, outputFormat: GraphOutputFormat) => {
      if (!csvToRun.trim()) {
        setError("Select at least 1 row and 1 column to plot.");
        setRunState("error");
        return;
      }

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
        setFileName("");
        applyDataset(SAMPLE_CSV, "Outcome over time");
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
        let cleanCsv = stripCodebookComments(rawCsv);
        const opStore = loadStudyOperationalization(studyId);
        if (opStore.recodes.length > 0) {
          const studyRes = await fetch(`/api/studies/${encodeURIComponent(studyId)}`);
          if (studyRes.ok) {
            const studyPayload = (await studyRes.json().catch(() => null)) as {
              study?: {
                questions?: Array<{
                  id: string;
                  text: string;
                  scaleMin?: number | null;
                  scaleMax?: number | null;
                }>;
              };
            } | null;
            const studyQuestions = studyPayload?.study?.questions;
            if (Array.isArray(studyQuestions) && studyQuestions.length > 0) {
              cleanCsv = appendOperationalizedCsvColumns(
                cleanCsv,
                studyQuestions,
                opStore.recodes
              );
            }
          }
        }
        const studyTitle = studies.find((s) => s.id === studyId)?.title || "Study Dataset";
        setFileName(studyTitle);
        applyDataset(cleanCsv, studyTitle);
      } catch (err) {
        setStudyLoadError(errorMessage(err));
      } finally {
        setLoadingStudyCsv(false);
      }
    },
    [studies, applyDataset]
  );

  useEffect(() => {
    if (!initialStudyId || initialLoadedRef.current || studiesLoading) return;
    initialLoadedRef.current = true;
    void loadStudyDataset(initialStudyId);
  }, [initialStudyId, studiesLoading, loadStudyDataset]);

  useEffect(() => {
    if (initialStudyId || initialDatasetSource !== "literature" || initialLoadedRef.current) return;
    try {
      const raw = window.sessionStorage.getItem("tinat_python_sandbox_prefill");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { title?: unknown; csvText?: unknown };
      if (typeof parsed.csvText === "string" && parsed.csvText.trim()) {
        const title =
          typeof parsed.title === "string" && parsed.title.trim()
            ? parsed.title.trim()
            : "ClinicalTrials.gov Export";
        initialLoadedRef.current = true;
        setFileName(title);
        applyDataset(parsed.csvText, title);
        window.sessionStorage.removeItem("tinat_python_sandbox_prefill");
      }
    } catch {
      // Ignore malformed sessionStorage payload
    }
  }, [initialStudyId, initialDatasetSource, applyDataset]);

  function handleRun() {
    if (selectedColumns.length === 0 || selectedRowIndices.length === 0) {
      setError("Select at least 1 row and 1 column before plotting.");
      setRunState("error");
      return;
    }
    setEngineMode("python");
    void executeCode(code, filteredCsvText, format);
  }

  async function handleD3Download(downloadFormat: "svg" | "png") {
    if (d3Downloading) return;
    setD3Downloading(true);
    setError("");
    try {
      await downloadD3SvgElement(d3SvgRef.current, `tinat-${activeChart}`, downloadFormat, pngScale);
    } catch (downloadErr) {
      setError(errorMessage(downloadErr));
    } finally {
      setD3Downloading(false);
    }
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
      setSelectedStudyId("");
      setStudyLoadError("");
      setFileName(file.name);
      applyDataset(clean, file.name);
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

  function syncScriptAndMaybeRun(
    nextChart: ChartKind,
    nextMapping: GraphColumnMapping,
    nextCsv: string,
    autoRunIfExecuted: boolean
  ) {
    const nextPreview = parseCsvPreview(nextCsv);
    const nextCode = buildTemplateScriptForStudy(
      nextChart,
      activeDatasetTitle,
      nextPreview,
      nextMapping
    );
    setCode(nextCode);
    setScriptCustomized(false);
    if (engineMode === "python" && autoRunIfExecuted && hasExecutedOnce && nextCsv.trim()) {
      void executeCode(nextCode, nextCsv, format);
    }
  }

  function selectChartType(kind: ChartKind) {
    const nextMapping = reconcileMappingForTemplate(kind, filteredPreview, mapping);
    setActiveChart(kind);
    setMapping(nextMapping);
    syncScriptAndMaybeRun(kind, nextMapping, filteredCsvText, true);
  }

  function updateMappingField(field: keyof GraphColumnMapping, value: string) {
    const nextMapping: GraphColumnMapping = {
      ...mapping,
      [field]: value || undefined,
    };
    setMapping(nextMapping);
    syncScriptAndMaybeRun(activeChart, nextMapping, filteredCsvText, true);
  }

  function togglePlotColumn(header: string) {
    const nextCols = selectedColumnSet.has(header)
      ? selectedColumns.filter((h) => h !== header)
      : fullTable.headers.filter((h) => h === header || selectedColumnSet.has(h));

    setSelectedColumns(nextCols);
    if (nextCols.length === 0) return;

    const nextCsv = buildFilteredCsv(csvText, nextCols, selectedRowIndices);
    const nextPreview = parseCsvPreview(nextCsv);
    const nextMapping: GraphColumnMapping = {
      xCol: mapping.xCol && nextCols.includes(mapping.xCol) ? mapping.xCol : undefined,
      yCol: mapping.yCol && nextCols.includes(mapping.yCol) ? mapping.yCol : undefined,
      groupCol:
        mapping.groupCol && nextCols.includes(mapping.groupCol)
          ? mapping.groupCol
          : undefined,
    };
    const resolvedMapping =
      !nextMapping.xCol && !nextMapping.yCol
        ? inferDefaultMapping(activeChart, nextPreview)
        : nextMapping;
    setMapping(resolvedMapping);

    if (!scriptCustomized) {
      setCode(
        buildTemplateScriptForStudy(
          activeChart,
          activeDatasetTitle,
          nextPreview,
          resolvedMapping
        )
      );
    }
  }

  function selectAllPlotColumns() {
    setSelectedColumns(fullTable.headers);
    const nextCsv = buildFilteredCsv(csvText, fullTable.headers, selectedRowIndices);
    if (!scriptCustomized) {
      const nextPreview = parseCsvPreview(nextCsv);
      const nextMap = inferDefaultMapping(activeChart, nextPreview);
      setMapping(nextMap);
      setCode(
        buildTemplateScriptForStudy(activeChart, activeDatasetTitle, nextPreview, nextMap)
      );
    }
  }

  function toggleRowIndex(idx: number) {
    setSelectedRowIndices((prev) =>
      prev.includes(idx)
        ? prev.filter((item) => item !== idx)
        : [...prev, idx].sort((a, b) => a - b)
    );
  }

  function applyRowRange() {
    const indices = parseRowRangeIndices(rowRangeInput, fullTable.rows.length);
    if (indices.length === 0) {
      setError(`Enter a valid row range between 1 and ${fullTable.rows.length} (e.g. 1-5, 8).`);
      return;
    }
    setError("");
    setSelectedRowIndices(indices);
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
    () => selectedColumns.filter((h) => !h.includes("[FREE_TEXT_NEEDS_REVIEW]")),
    [selectedColumns]
  );

  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-1 flex-col gap-2.5 px-4 py-2 md:px-5 lg:h-full lg:min-h-0 lg:overflow-hidden">
      {/* Compact Window-Fixed Workbench Header */}
      <header className="shrink-0 flex flex-col gap-2.5 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
              Graph Builder
            </h1>
            <span className="rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {engineMode === "d3" ? "D3.js Instant SVG" : "Python · matplotlib"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Instant interactive D3 figures from your dataset, or switch to Python ({" "}
            <kbd className="rounded-xs border border-border bg-muted px-1 py-0.5 font-mono text-[11px]">
              Ctrl+Enter
            </kbd>
            ) for custom scripts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex h-9 items-center rounded-sm border border-border bg-muted/40 p-0.5"
            role="group"
            aria-label="Graph rendering engine"
          >
            <button
              type="button"
              aria-pressed={engineMode === "d3"}
              onClick={() => {
                setEngineMode("d3");
                setError("");
              }}
              className={`inline-flex h-full items-center gap-1 rounded-xs px-2.5 text-[11px] font-medium transition-colors ${
                engineMode === "d3"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Zap className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              Instant D3
            </button>
            <button
              type="button"
              aria-pressed={engineMode === "python"}
              onClick={() => {
                setEngineMode("python");
                setEditorTab("script");
              }}
              className={`inline-flex h-full items-center gap-1 rounded-xs px-2.5 text-[11px] font-medium transition-colors ${
                engineMode === "python"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Code2 className="h-3 w-3" />
              Python Code
            </button>
          </div>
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

          {engineMode === "python" && (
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
          )}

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

          {engineMode === "python" &&
            (isRunning ? (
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
                Run Python
              </Button>
            ))}
        </div>
      </header>

      {/* Chart Type + Column & Row Selection Toolbar */}
      <section
        aria-label="Graph type and data selection"
        className="shrink-0 rounded-md border border-border bg-card p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Chart controls</span>
          <button
            type="button"
            aria-expanded={controlsExpanded}
            onClick={() => setControlsExpanded((expanded) => !expanded)}
            className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            {controlsExpanded ? "Collapse" : "Expand"}
          </button>
        </div>
        {controlsExpanded && (
          <>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar" role="group" aria-label="Chart type">
          {ALL_GRAPH_TYPE_OPTIONS.map((option) => {
            const Icon = CHART_ICONS[option.id];
            const isActive = activeChart === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isActive}
                title={option.description}
                onClick={() => selectChartType(option.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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

        {/* Axis Mapping + Active Subset Indicators */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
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

          <button
            type="button"
            onClick={() => {
              setEditorTab("data");
              setEditingRawCsv(false);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border bg-background px-2.5 text-[11px] font-medium text-foreground hover:bg-muted"
            title="Select which rows are included in the plot"
          >
            <Table2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>
              Rows: {selectedRowIndices.length} / {fullTable.rows.length}
            </span>
          </button>
        </div>

        {/* Column Selection Strip */}
        {fullTable.headers.length > 0 && (
          <>
            <div className="flex items-center justify-between border-t border-border/70 pt-2">
              <button
                type="button"
                aria-expanded={columnsExpanded}
                onClick={() => setColumnsExpanded((expanded) => !expanded)}
                className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                {columnsExpanded ? "Hide columns" : `Show columns (${selectedColumns.length}/${fullTable.headers.length})`}
              </button>
            </div>
            {columnsExpanded && (
              <div className="flex max-h-20 flex-wrap items-center gap-1.5 overflow-y-auto border-t border-border/70 pt-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
                  Columns ({selectedColumns.length}/{fullTable.headers.length}):
                </span>
                {fullTable.headers.map((header) => {
                  const included = selectedColumnSet.has(header);
                  return (
                    <button
                      key={header}
                      type="button"
                      aria-pressed={included}
                      onClick={() => togglePlotColumn(header)}
                      className={`inline-flex items-center gap-1 rounded-xs border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                        included
                          ? "border-emerald-600/40 bg-emerald-600/10 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {included && <Check className="h-3 w-3 shrink-0" />}
                      <span>{header}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={selectAllPlotColumns}
                  className="ml-1 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedColumns([])}
                  className="text-[11px] text-muted-foreground hover:text-foreground hover:underline"
                >
                  Clear
                </button>
              </div>
            )}
          </>
        )}
          </>
        )}
      </section>

      {(loadingStudyCsv || studyLoadError) && (
        <div className="shrink-0 flex items-center gap-2 text-xs">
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

      {/* Split Fixed-Viewport Workbench */}
      <div className="grid flex-1 gap-3 lg:min-h-0 lg:grid-cols-12 lg:overflow-hidden">
        {/* Left: Unified Data / Script Card */}
        <section className="flex flex-col overflow-hidden rounded-md border border-border bg-card lg:col-span-5 lg:h-full lg:min-h-0">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEditorTab("script")}
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                  editorTab === "script" && engineMode !== "python"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Script
              </button>
              <button
                type="button"
                onClick={() => {
                  setEngineMode("python");
                  setEditorTab("script");
                }}
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                  editorTab === "script" && engineMode === "python"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Python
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
                Data ({selectedRowIndices.length}/{fullTable.rows.length})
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
                {editingRawCsv ? "Select rows" : "Edit raw CSV"}
              </button>
            )}
          </div>

          {editorTab === "script" ? (
            <div className="flex flex-1 min-h-0 flex-col">
              {selectedColumns.length > 0 && (
                <div className="shrink-0 flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-border/70 bg-muted/20 px-3.5 py-2">
                  <span className="shrink-0 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Copy ref:
                  </span>
                  {selectedColumns.map((header) => (
                    <button
                      key={header}
                      type="button"
                      onClick={() => handleCopyColumn(header)}
                      title={`Copy data[${JSON.stringify(header)}]`}
                      className="max-w-[180px] shrink-0 truncate rounded-xs border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-400"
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
                  setScriptCustomized(true);
                }}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !isRunning) {
                    event.preventDefault();
                    handleRun();
                  }
                }}
                spellCheck={false}
                rows={16}
                className="block flex-1 min-h-[260px] w-full resize-none overflow-auto bg-transparent px-4 py-3 font-mono text-xs leading-5 text-foreground outline-none"
              />
            </div>
          ) : editingRawCsv ? (
            <div className="flex flex-1 min-h-0 flex-col p-3">
              <label htmlFor="graph-csv-data" className="sr-only">
                Editable CSV data
              </label>
              <textarea
                id="graph-csv-data"
                value={csvText}
                onChange={(event) => {
                  const next = event.target.value;
                  const nextTable = parseCsvTable(next);
                  setCsvText(next);
                  setSelectedColumns(nextTable.headers);
                  setSelectedRowIndices(nextTable.rows.map((_, idx) => idx));
                  setFileName("");
                  setSelectedStudyId("");
                }}
                spellCheck={false}
                rows={16}
                className="flex-1 min-h-[280px] lg:min-h-0 w-full resize-none overflow-auto rounded-sm border border-border bg-background px-3 py-2.5 font-mono text-xs leading-5 text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          ) : (
            <div className="flex flex-1 min-h-0 flex-col">
              {/* Row Filter & Range Bar */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      value={rowFilterQuery}
                      onChange={(e) => setRowFilterQuery(e.target.value)}
                      placeholder="Filter rows…"
                      className="h-7 w-36 rounded-sm border border-border bg-background pl-7 pr-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>
                  <input
                    type="text"
                    value={rowRangeInput}
                    onChange={(e) => setRowRangeInput(e.target.value)}
                    placeholder="Range: 1-5, 8"
                    className="h-7 w-28 rounded-sm border border-border bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                  <button
                    type="button"
                    onClick={applyRowRange}
                    className="h-7 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-muted"
                  >
                    Apply
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedRowIndices(matchingRows.map((item) => item.idx))
                    }
                    className="text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    Matching ({matchingRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedRowIndices(fullTable.rows.map((_, idx) => idx))
                    }
                    className="text-muted-foreground hover:text-foreground hover:underline"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRowIndices([])}
                    className="text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 max-h-[380px] lg:max-h-none overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-border bg-muted/70 backdrop-blur-xs">
                    <tr>
                      <th className="w-8 px-2.5 py-2">
                        <input
                          type="checkbox"
                          aria-label="Toggle all matching rows"
                          checked={
                            matchingRows.length > 0 &&
                            matchingRows.every((item) => selectedRowSet.has(item.idx))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedRowIndices((prev) =>
                                Array.from(
                                  new Set([...prev, ...matchingRows.map((m) => m.idx)])
                                ).sort((a, b) => a - b)
                              );
                            } else {
                              const matchingSet = new Set(matchingRows.map((m) => m.idx));
                              setSelectedRowIndices((prev) =>
                                prev.filter((idx) => !matchingSet.has(idx))
                              );
                            }
                          }}
                          className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                        />
                      </th>
                      <th className="w-10 px-2 py-2 font-mono text-[11px] text-muted-foreground">
                        #
                      </th>
                      {fullTable.headers.map((header) => (
                        <th
                          key={header}
                          className={`max-w-[160px] truncate px-3 py-2 font-medium ${
                            selectedColumnSet.has(header)
                              ? "text-foreground"
                              : "text-muted-foreground/50 line-through"
                          }`}
                          title={header}
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {matchingRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={Math.max(2, fullTable.headers.length + 2)}
                          className="px-4 py-10 text-center text-muted-foreground"
                        >
                          No matching rows in the current dataset.
                        </td>
                      </tr>
                    ) : (
                      matchingRows.slice(0, 150).map(({ row, idx }) => {
                        const checked = selectedRowSet.has(idx);
                        return (
                          <tr
                            key={idx}
                            onClick={() => toggleRowIndex(idx)}
                            className={`cursor-pointer hover:bg-muted/25 ${
                              !checked ? "opacity-50" : ""
                            }`}
                          >
                            <td className="px-2.5 py-1.5" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleRowIndex(idx)}
                                aria-label={`Select row ${idx + 1}`}
                                className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                              />
                            </td>
                            <td className="px-2 py-1.5 font-mono text-[11px] text-muted-foreground">
                              {idx + 1}
                            </td>
                            {fullTable.headers.map((header, colIndex) => (
                              <td
                                key={colIndex}
                                className={`max-w-[160px] truncate px-3 py-1.5 ${
                                  selectedColumnSet.has(header)
                                    ? "text-foreground"
                                    : "text-muted-foreground/40"
                                }`}
                                title={row[colIndex] ?? ""}
                              >
                                {row[colIndex] ?? ""}
                              </td>
                            ))}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Right: Interactive D3 or Python Chart Preview & Diagnostics */}
        <section
          className={
            previewExpanded
              ? "fixed inset-0 z-[80] flex h-[100dvh] w-screen flex-col gap-3 overflow-hidden bg-background p-3"
              : "flex flex-col gap-3 lg:col-span-7 lg:h-full lg:min-h-0 lg:overflow-hidden"
          }
        >
          <div className="flex flex-1 min-h-0 flex-col overflow-hidden rounded-md border border-border bg-card">
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-foreground">
                  {fileName ? fileName : "Chart preview"}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  ({selectedRowIndices.length}r × {selectedColumns.length}c)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewExpanded((expanded) => !expanded)}
                className="inline-flex h-7 items-center gap-1 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-muted"
              >
                {previewExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                {previewExpanded ? "Restore" : "Maximize"}
              </button>
              {engineMode === "d3" ? (
                d3Figure.kind !== "empty" && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="PNG export scale"
                      value={pngScale}
                      onChange={(event) => setPngScale(Number(event.target.value) as 1 | 2 | 3)}
                      className="h-7 rounded-sm border border-border bg-background px-2 text-[11px] text-foreground"
                    >
                      <option value={1}>PNG 1×</option>
                      <option value={2}>PNG 2×</option>
                      <option value={3}>PNG 3×</option>
                    </select>
                    <select
                      aria-label="Color palette"
                      value={d3Palette}
                      onChange={(e) => setD3Palette(e.target.value as D3PaletteId)}
                      className="h-7 rounded-sm border border-border bg-background px-2 text-[11px] text-foreground outline-none"
                    >
                      {(Object.keys(D3_PALETTES) as D3PaletteId[]).map((pid) => (
                        <option key={pid} value={pid}>
                          {D3_PALETTES[pid].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={d3Downloading}
                      onClick={() => void handleD3Download("svg")}
                      className="inline-flex items-center gap-1 rounded-sm border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                    >
                      <Download className="h-3 w-3" />
                      SVG
                    </button>
                    <button
                      type="button"
                      disabled={d3Downloading}
                      onClick={() => void handleD3Download("png")}
                      className="inline-flex items-center gap-1 rounded-sm border border-emerald-600/40 bg-emerald-600/10 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300"
                    >
                      <Download className="h-3 w-3" />
                      PNG
                    </button>
                  </div>
                )
              ) : (
                image && (
                  <a
                    href={image}
                    download={`tinat-${activeChart}.${format}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download {format.toUpperCase()}
                  </a>
                )
              )}
            </div>

            <div className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/60 px-3.5 py-1.5 text-[11px] text-muted-foreground">
              <span>Dataset: <strong className="font-medium text-foreground">{activeDatasetTitle}</strong></span>
              <span>Chart: <strong className="font-medium text-foreground">{activeChart}</strong></span>
              <span>Cohort: <strong className="font-medium text-foreground">{selectedRowIndices.length} rows</strong></span>
              {mapping.xCol && <span>X: <strong className="font-medium text-foreground">{mapping.xCol}</strong></span>}
              {mapping.yCol && <span>Y: <strong className="font-medium text-foreground">{mapping.yCol}</strong></span>}
            </div>

            <div className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-hidden p-3">
              {engineMode === "d3" ? (
                <>
                  <D3FigureCanvas
                    figure={d3Figure}
                    paletteId={d3Palette}
                    customTitle={customTitle}
                    customXLabel={customXLabel}
                    customYLabel={customYLabel}
                    svgRef={d3SvgRef}
                    onFix={() => setControlsExpanded(true)}
                  />
                  <div className="shrink-0 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Custom figure title…"
                      aria-label="Custom figure title"
                      className="h-8 rounded-sm border border-border bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                    <input
                      type="text"
                      value={customXLabel}
                      onChange={(e) => setCustomXLabel(e.target.value)}
                      placeholder="Custom X-axis label…"
                      aria-label="Custom X-axis label"
                      className="h-8 rounded-sm border border-border bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                    <input
                      type="text"
                      value={customYLabel}
                      onChange={(e) => setCustomYLabel(e.target.value)}
                      placeholder="Custom Y-axis label…"
                      aria-label="Custom Y-axis label"
                      className="h-8 rounded-sm border border-border bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>
                </>
              ) : isRunning ? (
                <div className="flex flex-1 min-h-[280px] flex-col items-center justify-center gap-2.5 rounded-sm border border-dashed border-border bg-muted/20 text-center">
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
                <div className="flex flex-1 min-h-0 items-center justify-center overflow-auto rounded-sm border border-border/60 bg-white p-3">
                  <img
                    src={image}
                    alt={`Generated ${activeChart} chart from the Python script`}
                    className="mx-auto max-h-full w-auto max-w-full object-contain"
                  />
                </div>
              ) : emptyPlot ? (
                <div className="flex flex-1 min-h-[280px] flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-amber-500/40 bg-amber-500/5 px-5 text-center">
                  <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <p className="text-sm font-medium text-foreground">No chart data was produced</p>
                  <p className="max-w-xs text-xs text-muted-foreground">
                    Plot data on a matplotlib figure in your script, then click Run Python.
                  </p>
                </div>
              ) : (
                <div className="flex flex-1 min-h-[280px] flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-border bg-muted/15 px-5 text-center">
                  <ImageIcon className="h-5 w-5 text-muted-foreground/70" />
                  <p className="text-xs font-medium text-foreground">Ready to run Python script</p>
                  <p className="max-w-xs text-[11px] text-muted-foreground">
                    Edit the matplotlib script on the left and click Run Python to render.
                  </p>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="shrink-0 overflow-hidden rounded-md border border-destructive/40 bg-card">
              <div className="flex items-center gap-2 border-b border-destructive/20 bg-destructive/5 px-3.5 py-2 text-xs font-medium text-destructive">
                <AlertCircle className="h-3.5 w-3.5" />
                Python traceback / execution error
              </div>
              <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words p-3.5 font-mono text-xs leading-5 text-foreground">
                {error}
              </pre>
            </div>
          )}

          {(stdout || stderr) && (
            <div className="shrink-0 overflow-hidden rounded-md border border-border bg-card">
              <div className="border-b border-border px-3.5 py-2 text-xs font-medium text-foreground">
                Console output
              </div>
              <div className="max-h-36 overflow-auto space-y-2 p-3.5">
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
