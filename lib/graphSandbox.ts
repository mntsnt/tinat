export type GraphOutputFormat = "png" | "svg";
export type GraphSandboxStatus = "loading" | "ready";

interface GraphSandboxRequest {
  id: number;
  code: string;
  csvText: string;
  format: GraphOutputFormat;
}

interface GraphSandboxResultMessage {
  type?: undefined;
  id: number;
  image?: string | null;
  emptyPlot?: boolean;
  stdout?: string;
  stderr?: string;
  error?: string;
}

type GraphSandboxMessage =
  | { type: "status"; status: GraphSandboxStatus }
  | GraphSandboxResultMessage;

interface ActiveRequest {
  id: number;
  resolve: (result: GraphSandboxResult) => void;
  reject: (error: Error) => void;
  onStatus?: (status: GraphSandboxStatus) => void;
  timeoutId: ReturnType<typeof setTimeout>;
  phase: GraphSandboxStatus;
  timeoutMs: number;
  loadTimeoutMs: number;
}

export interface GraphSandboxResult {
  image: string | null;
  stdout: string;
  stderr: string;
  emptyPlot: boolean;
}

interface RunPlotOptions {
  code: string;
  csvText: string;
  format?: GraphOutputFormat;
  timeoutMs?: number;
  loadTimeoutMs?: number;
  onStatus?: (status: GraphSandboxStatus) => void;
}

let worker: Worker | null = null;
let activeRequest: ActiveRequest | null = null;
let requestSequence = 0;

function abortError(message: string) {
  const error = new Error(message);
  error.name = "AbortError";
  return error;
}

function resetWorker(error?: Error) {
  const currentRequest = activeRequest;
  activeRequest = null;

  if (currentRequest) {
    clearTimeout(currentRequest.timeoutId);
    if (error) currentRequest.reject(error);
  }

  const currentWorker = worker;
  worker = null;
  if (currentWorker) {
    currentWorker.onmessage = null;
    currentWorker.onerror = null;
    currentWorker.terminate();
  }
}

function scheduleRequestTimeout(request: ActiveRequest, ms: number, phase: GraphSandboxStatus) {
  clearTimeout(request.timeoutId);
  request.phase = phase;
  request.timeoutId = setTimeout(() => {
    if (activeRequest?.id !== request.id) return;
    const expired = activeRequest;
    activeRequest = null;
    resetWorker();
    const message =
      phase === "loading"
        ? `Downloading the Python runtime and packages timed out after ${Math.ceil(ms / 1000)} seconds. The worker was reset; check your connection and run again.`
        : `Graph script execution timed out after ${Math.ceil(ms / 1000)} seconds. The worker was reset; run again to start fresh.`;
    expired.reject(new Error(message));
  }, ms);
}

function getWorker() {
  if (worker) return worker;

  const nextWorker = new Worker("/workers/pyodide-worker.js?v=3", {
    type: "module",
    name: "tinat-graph-sandbox",
  });
  worker = nextWorker;

  nextWorker.onmessage = (event: MessageEvent<GraphSandboxMessage>) => {
    const message = event.data;
    if (message.type === "status") {
      if (activeRequest) {
        if (message.status === "ready") {
          scheduleRequestTimeout(activeRequest, activeRequest.timeoutMs, "ready");
        } else if (message.status === "loading" && activeRequest.phase !== "loading") {
          scheduleRequestTimeout(activeRequest, activeRequest.loadTimeoutMs, "loading");
        }
        activeRequest.onStatus?.(message.status);
      }
      return;
    }

    if (!activeRequest || message.id !== activeRequest.id) return;

    const request = activeRequest;
    activeRequest = null;
    clearTimeout(request.timeoutId);

    if (message.error) {
      request.reject(new Error(message.error));
      return;
    }

    request.resolve({
      image: message.image ?? null,
      stdout: message.stdout ?? "",
      stderr: message.stderr ?? "",
      emptyPlot: message.emptyPlot ?? !message.image,
    });
  };

  nextWorker.onerror = (event) => {
    event.preventDefault();
    resetWorker(new Error(event.message || "The graph worker stopped unexpectedly."));
  };

  return nextWorker;
}

export function runPlotInSandbox({
  code,
  csvText,
  format = "png",
  timeoutMs = 30000,
  loadTimeoutMs = 120000,
  onStatus,
}: RunPlotOptions): Promise<GraphSandboxResult> {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return Promise.reject(new Error("The graph sandbox is only available in a browser."));
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new Error("timeoutMs must be a positive number."));
  }
  if (!Number.isFinite(loadTimeoutMs) || loadTimeoutMs <= 0) {
    return Promise.reject(new Error("loadTimeoutMs must be a positive number."));
  }
  if (activeRequest) {
    return Promise.reject(new Error("A graph is already running in this sandbox."));
  }

  let graphWorker: Worker;
  try {
    graphWorker = getWorker();
  } catch (error) {
    return Promise.reject(
      error instanceof Error ? error : new Error("Unable to start the graph worker.")
    );
  }

  const id = ++requestSequence;

  return new Promise((resolve, reject) => {
    const requestRecord: ActiveRequest = {
      id,
      resolve,
      reject,
      onStatus,
      timeoutId: setTimeout(() => {}, 0),
      phase: "loading",
      timeoutMs,
      loadTimeoutMs,
    };
    activeRequest = requestRecord;
    scheduleRequestTimeout(requestRecord, loadTimeoutMs, "loading");

    try {
      const request: GraphSandboxRequest = { id, code, csvText, format };
      graphWorker.postMessage(request);
    } catch (error) {
      resetWorker(
        error instanceof Error ? error : new Error("Unable to send code to the graph worker.")
      );
    }
  });
}

export function disposeGraphSandbox() {
  resetWorker(abortError("Graph run cancelled and the worker was reset."));
}
