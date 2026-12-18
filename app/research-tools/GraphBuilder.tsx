"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Download,
  FileCode2,
  Image as ImageIcon,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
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
  parseCsvPreview,
  stripCodebookComments,
} from "@/lib/graphStudyDataset";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/Card";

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

ax.set(title="Outcome over time", xlabel="Week", ylabel="Mean score")
ax.legend(title="Study group")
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
        // Non-blocking: sample and uploaded CSV datasets still work cleanly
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
        setFileName(`${studyTitle} (de-identified study data)`);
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

  function handleGenerateStudyStarter() {
    const studyTitle =
      studies.find((s) => s.id === selectedStudyId)?.title || fileName || "Dataset";
    setCode(buildStarterScriptForStudy(studyTitle, csvPreview));
    setScriptCustomized(false);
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
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 md:px-6 md:py-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Research tool</p>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-foreground">Python Graph Builder</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
          Create reproducible charts with pandas and matplotlib using your study&apos;s de-identified dataset, an uploaded CSV, or sample data. Python runs in your browser worker.
        </p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-primary" />
                Study dataset &amp; CSV data
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1">
                  <label
                    htmlFor="graph-study-select"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    Load data from your study
                  </label>
                  <select
                    id="graph-study-select"
                    value={selectedStudyId}
                    disabled={studiesLoading || loadingStudyCsv}
                    onChange={(event) => void loadStudyDataset(event.target.value)}
                    className="h-9 w-full rounded-sm border border-border bg-background px-3 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">
                      {studiesLoading ? "Loading your studies..." : "Sample dataset (default)"}
                    </option>
                    {studies.map((study) => (
                      <option key={study.id} value={study.id}>
                        {study.title} ({study._count?.responses ?? 0} responses)
                      </option>
                    ))}
                  </select>
                </div>

                <label className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-sm border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-accent">
                  <Upload className="h-3.5 w-3.5" />
                  Upload CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                </label>
              </div>

              {loadingStudyCsv && (
                <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading de-identified study dataset...
                </p>
              )}

              {studyLoadError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {studyLoadError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {fileName
                    ? `Loaded: ${fileName} (${csvPreview.rowCount} rows)`
                    : `Sample data ready (${csvPreview.rowCount} rows)`}
                </span>
                {(selectedStudyId || fileName) && (
                  <button
                    type="button"
                    onClick={handleGenerateStudyStarter}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <Sparkles className="h-3 w-3" />
                    Auto-generate script for columns
                  </button>
                )}
              </div>

              {csvPreview.headers.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-muted-foreground">
                    Columns in <code className="font-mono">/dataset.csv</code> (click to copy Python accessor):
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {csvPreview.headers.map((header) => (
                      <button
                        key={header}
                        type="button"
                        onClick={() => handleCopyColumn(header)}
                        title={`Copy data[${JSON.stringify(header)}]`}
                        className="rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-mono text-foreground transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10"
                      >
                        {copiedColumn === header ? `Copied!` : header}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label htmlFor="graph-csv-data" className="sr-only">Editable CSV data</label>
              <textarea
                id="graph-csv-data"
                value={csvText}
                onChange={(event) => {
                  setCsvText(event.target.value);
                  setFileName("");
                  setSelectedStudyId("");
                }}
                spellCheck={false}
                rows={7}
                className="w-full resize-y rounded-md border border-border bg-background px-3 py-3 font-mono text-xs leading-5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileCode2 className="h-4 w-4 text-primary" />
                Python script
              </CardTitle>
            </CardHeader>
            <CardContent>
              <label htmlFor="graph-python-code" className="sr-only">Python graph script</label>
              <textarea
                id="graph-python-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setScriptCustomized(true);
                }}
                spellCheck={false}
                rows={18}
                className="w-full resize-y rounded-md border border-border bg-background px-3 py-3 font-mono text-xs leading-5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto flex items-center gap-1 rounded-md border border-border bg-card p-1" role="group" aria-label="Chart output format">
              {(["png", "svg"] as const).map((outputFormat) => (
                <button
                  key={outputFormat}
                  type="button"
                  aria-pressed={format === outputFormat}
                  onClick={() => setFormat(outputFormat)}
                  className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${format === outputFormat ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                >
                  {outputFormat.toUpperCase()}
                </button>
              ))}
            </div>
            <Button onClick={handleRun} disabled={isRunning || loadingStudyCsv} className="gap-2">
              {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {runState === "loading" ? "Downloading runtime…" : isRunning ? "Running…" : "Run"}
            </Button>
            <Button variant="outline" onClick={downloadScript} className="gap-2">
              <Download className="h-4 w-4" />
              Download .py script
            </Button>
            {isRunning && (
              <Button variant="outline" onClick={handleCancel} className="gap-2">
                <RotateCcw className="h-4 w-4" />
                Cancel / Reset Worker
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ImageIcon className="h-4 w-4 text-primary" />
                Chart preview
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isRunning ? (
                <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border bg-muted/20 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  <p className="text-sm font-medium text-foreground">
                    {runState === "loading" ? "Downloading the Python runtime and packages…" : "Executing your script…"}
                  </p>
                  {runState === "loading" && (
                    <p className="max-w-sm text-xs text-muted-foreground">This first download can take a little while. It runs only in your browser.</p>
                  )}
                </div>
              ) : image ? (
                <div className="space-y-3">
                  <div className="overflow-auto rounded-md border border-border bg-white p-3">
                    <img src={image} alt="Generated chart from the Python script" className="mx-auto h-auto max-w-full" />
                  </div>
                  <a
                    href={image}
                    download={`tinat-graph.${format}`}
                    className="inline-flex h-8 items-center gap-2 rounded-sm border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-accent"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download {format.toUpperCase()} chart
                  </a>
                </div>
              ) : emptyPlot ? (
                <div className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-amber-500/40 bg-amber-500/5 px-5 text-center">
                  <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <p className="text-sm font-medium text-foreground">No chart data was produced</p>
                  <p className="max-w-sm text-xs text-muted-foreground">Create a figure with plotted data in your script, then run it again.</p>
                </div>
              ) : (
                <div className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-muted/20 px-5 text-center">
                  <ImageIcon className="h-6 w-6 text-muted-foreground" />
                  <p className="text-sm font-medium text-foreground">Your chart will appear here</p>
                  <p className="max-w-sm text-xs text-muted-foreground">Select a study above or edit the script, then click Run to create a chart.</p>
                </div>
              )}
            </CardContent>
          </Card>

          {error && (
            <Card className="border-destructive/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-destructive">
                  <AlertCircle className="h-4 w-4" />
                  Python traceback / execution error
                </CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-destructive/5 p-3 font-mono text-xs leading-5 text-foreground">{error}</pre>
              </CardContent>
            </Card>
          )}

          {(stdout || stderr) && (
            <Card>
              <CardHeader><CardTitle className="text-base">Script output</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {stdout && (
                  <div>
                    <h3 className="mb-1 text-xs font-semibold text-foreground">stdout</h3>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/50 p-3 font-mono text-xs leading-5">{stdout}</pre>
                  </div>
                )}
                {stderr && (
                  <div>
                    <h3 className="mb-1 text-xs font-semibold text-foreground">stderr</h3>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/50 p-3 font-mono text-xs leading-5">{stderr}</pre>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
