"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Code2,
  Download,
  Image as ImageIcon,
  Loader2,
  Play,
  RotateCcw,
  Table2,
  Upload,
} from "lucide-react";
import {
  disposeGraphSandbox,
  runPlotInSandbox,
  type GraphOutputFormat,
  type GraphSandboxStatus,
} from "@/lib/graphSandbox";
import {
  buildStarterScriptForStudy,
  buildTemplateScriptForStudy,
  parseCsvPreview,
  stripCodebookComments,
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

const STARTER_CODE = `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")

fig, ax = plt.subplots(figsize=(7, 4))
for group, values in data.groupby("group"):
    ax.plot(values["week"], values["value"], marker="o", label=group)

ax.spines[["top", "right"]].set_visible(False)
ax.set(title="Outcome over time", xlabel="Week", ylabel="Mean score")
ax.legend(frameon=False)
fig.tight_layout()
`;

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

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The graph could not be generated.";
}

export function GraphBuilder({ initialStudyId }: { initialStudyId?: string }) {
  const [code, setCode] = useState(STARTER_CODE);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [fileName, setFileName] = useState("");
  const [format, setFormat] = useState<GraphOutputFormat>("png");
  const [runState, setRunState] = useState<RunState>("idle");
  const [image, setImage] = useState<string | null>(null);
  const [emptyPlot, setEmptyPlot] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [error, setError] = useState("");
  const runSequence = useRef(0);

  const [studies, setStudies] = useState<ResearcherStudySummary[]>([]);
  const [studiesLoading, setStudiesLoading] = useState(true);
  const [selectedStudyId, setSelectedStudyId] = useState(initialStudyId || "");
  const [loadingStudyCsv, setLoadingStudyCsv] = useState(false);
  const [studyLoadError, setStudyLoadError] = useState("");
  const [scriptCustomized, setScriptCustomized] = useState(false);
  const [copiedColumn, setCopiedColumn] = useState("");
  const [editorTab, setEditorTab] = useState<"script" | "data">("script");
  const [editingRawCsv, setEditingRawCsv] = useState(false);
  const initialLoadedRef = useRef(false);

  const csvPreview = useMemo(() => parseCsvPreview(csvText), [csvText]);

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

  const loadStudyDataset = useCallback(
    async (studyId: string, forceStarterScript = false) => {
      setSelectedStudyId(studyId);
      setStudyLoadError("");

      if (!studyId) {
        setCsvText(SAMPLE_CSV);
        setFileName("");
        if (!scriptCustomized || forceStarterScript) {
          setCode(STARTER_CODE);
          setScriptCustomized(false);
        }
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
        const studyTitle =
          studies.find((s) => s.id === studyId)?.title || "Study Dataset";
        const preview = parseCsvPreview(cleanCsv);

        setCsvText(cleanCsv);
        setFileName(studyTitle);
        setError("");
        setImage(null);
        setEmptyPlot(false);

        if (!scriptCustomized || forceStarterScript) {
          setCode(buildStarterScriptForStudy(studyTitle, preview));
          setScriptCustomized(false);
        }
      } catch (err) {
        setStudyLoadError(errorMessage(err));
      } finally {
        setLoadingStudyCsv(false);
      }
    },
    [studies, scriptCustomized]
  );

  useEffect(() => {
    if (!initialStudyId || initialLoadedRef.current || studiesLoading) return;
    initialLoadedRef.current = true;
    void loadStudyDataset(initialStudyId, true);
  }, [initialStudyId, studiesLoading, loadStudyDataset]);

  async function handleRun() {
    const runId = ++runSequence.current;
    setRunState("running");
    setImage(null);
    setEmptyPlot(false);
    setStdout("");
    setStderr("");
    setError("");

    try {
      const result = await runPlotInSandbox({
        code,
        csvText,
        format,
        onStatus: (status: GraphSandboxStatus) => {
          if (runSequence.current === runId) {
            setRunState(status === "loading" ? "loading" : "running");
          }
        },
      });
      if (runSequence.current !== runId) return;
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
      setSelectedStudyId("");
      setStudyLoadError("");
      setCsvText(stripCodebookComments(raw));
      setFileName(file.name);
      setError("");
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

  function applyTemplate(kind: GraphTemplateKind) {
    const activeTitle =
      studies.find((s) => s.id === selectedStudyId)?.title || fileName || "Outcome over time";
    if (!selectedStudyId && !fileName && kind === "auto") {
      setCode(STARTER_CODE);
    } else {
      setCode(buildTemplateScriptForStudy(kind, activeTitle, csvPreview));
    }
    setScriptCustomized(false);
    setEditorTab("script");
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

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-5 md:px-6 md:py-6">
      {/* Compact Studio Header & Action Bar */}
      <header className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Python Graph Builder
            </h1>
            <span className="rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              pandas · matplotlib
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Visualize study data or CSVs cleanly in your browser. Press{" "}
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
            onChange={(event) => void loadStudyDataset(event.target.value, true)}
            className="h-9 max-w-[240px] rounded-sm border border-border bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">
              {studiesLoading ? "Loading studies…" : "Sample dataset"}
            </option>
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
              <div className="flex items-center gap-1 text-[11px]">
                <span className="mr-1 hidden text-muted-foreground sm:inline">Templates:</span>
                {(
                  [
                    { id: "auto", label: "Auto" },
                    { id: "bar", label: "Bar" },
                    { id: "hist", label: "Histogram" },
                    { id: "scatter", label: "Scatter" },
                  ] as const
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.id)}
                    className="rounded-xs px-2 py-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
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
                  setScriptCustomized(true);
                }}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !isRunning) {
                    event.preventDefault();
                    void handleRun();
                  }
                }}
                spellCheck={false}
                rows={19}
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
                  download={`tinat-graph.${format}`}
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
                    alt="Generated chart from the Python script"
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
                    Pick a study from the dropdown or click Run to generate your figure.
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
