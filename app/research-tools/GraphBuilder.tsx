

"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  FileCode2,
  Image as ImageIcon,
  Loader2,
  Play,
  RotateCcw,
  Upload,
} from "lucide-react";
import {
  disposeGraphSandbox,
  runPlotInSandbox,
  type GraphOutputFormat,
  type GraphSandboxStatus,
} from "@/lib/graphSandbox";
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

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The graph could not be generated.";
}

export function GraphBuilder() {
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

  useEffect(() => () => disposeGraphSandbox(), []);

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
      setCsvText(await file.text());
      setFileName(file.name);
      setError("");
    } catch (fileError) {
      setError(`Unable to read the selected CSV: ${errorMessage(fileError)}`);
    } finally {
      event.target.value = "";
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

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 md:px-6 md:py-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Research tool</p>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-foreground">Python Graph Builder</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
          Create reproducible charts with pandas and matplotlib. Python runs in your browser in a dedicated worker; the runtime and packages download when you first run a script.
        </p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="space-y-5">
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
                onChange={(event) => setCode(event.target.value)}
                spellCheck={false}
                rows={20}
                className="w-full resize-y rounded-md border border-border bg-background px-3 py-3 font-mono text-xs leading-5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">CSV data</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  {fileName ? `Loaded ${fileName}` : "Sample data is ready to run."}
                </p>
                <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-sm border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-accent">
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
              <label htmlFor="graph-csv-data" className="sr-only">Editable CSV data</label>
              <textarea
                id="graph-csv-data"
                value={csvText}
                onChange={(event) => {
                  setCsvText(event.target.value);
                  setFileName("");
                }}
                spellCheck={false}
                rows={7}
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
            <Button onClick={handleRun} disabled={isRunning} className="gap-2">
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
                  <p className="max-w-sm text-xs text-muted-foreground">Run the sample script or edit it to create a chart from your data.</p>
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
