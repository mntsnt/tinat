import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { disposeGraphSandbox, runPlotInSandbox } from "../lib/graphSandbox";

test("runPlotInSandbox uses loadTimeoutMs while downloading runtime and timeoutMs once ready", async () => {
  const previousWindow = (globalThis as { window?: unknown }).window;
  const previousWorker = (globalThis as { Worker?: unknown }).Worker;

  class MockWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;

    postMessage(payload: { id: number }) {
      this.onmessage?.({ data: { type: "status", status: "loading" } } as MessageEvent);
      setTimeout(() => {
        this.onmessage?.({ data: { type: "status", status: "ready" } } as MessageEvent);
        setTimeout(() => {
          this.onmessage?.({
            data: { id: payload.id, image: "data:image/png;base64,ok", stdout: "", stderr: "" },
          } as MessageEvent);
        }, 15);
      }, 60);
    }

    terminate() {}
  }

  (globalThis as { window?: unknown }).window = {};
  (globalThis as { Worker?: unknown }).Worker = MockWorker;

  try {
    const statuses: string[] = [];
    const result = await runPlotInSandbox({
      code: "print('hi')",
      csvText: "a,b\n1,2",
      timeoutMs: 40, // shorter than the 60ms load phase, longer than the 15ms execution phase
      loadTimeoutMs: 250,
      onStatus: (status) => statuses.push(status),
    });

    assert.equal(result.image, "data:image/png;base64,ok");
    assert.deepEqual(statuses, ["loading", "ready"]);
  } finally {
    disposeGraphSandbox();
    (globalThis as { window?: unknown }).window = previousWindow;
    (globalThis as { Worker?: unknown }).Worker = previousWorker;
  }
});

test("pyodide worker returns top-level _tinat_image expression and stubs plt.show", () => {
  const workerSource = fs.readFileSync(
    path.join(process.cwd(), "public", "workers", "pyodide-worker.js"),
    "utf8"
  );
  assert.match(workerSource, /\n_tinat_image\n`\);/);
  assert.match(workerSource, /plt\.show = lambda/);
});
