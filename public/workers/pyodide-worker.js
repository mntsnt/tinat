const PYODIDE_VERSION = "314.0.8";
const PYODIDE_BASE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

let pyodidePromise;

async function getPyodide() {
  if (!pyodidePromise) {
    self.postMessage({ type: "status", status: "loading" });
    pyodidePromise = (async () => {
      const { loadPyodide } = await import(`${PYODIDE_BASE_URL}pyodide.mjs`);
      const pyodide = await loadPyodide({ indexURL: PYODIDE_BASE_URL });
      await pyodide.loadPackage(["matplotlib", "pandas"]);
      return pyodide;
    })().catch((error) => {
      pyodidePromise = undefined;
      throw error;
    });
  }

  return pyodidePromise;
}

async function runPlot(request) {
  const { id, code, csvText, format } = request;

  try {
    if (format !== "png" && format !== "svg") {
      throw new Error("Unsupported chart format.");
    }

    const pyodide = await getPyodide();

    self.postMessage({ type: "status", status: "loading" });
    await pyodide.loadPackagesFromImports(code);

    // Signal ready right before executing user code so runtime/package downloads
    // do not consume the script execution timeout.
    self.postMessage({ type: "status", status: "ready" });

    if (csvText) {
      pyodide.FS.writeFile("/dataset.csv", csvText);
    } else if (pyodide.FS.analyzePath("/dataset.csv").exists) {
      pyodide.FS.unlink("/dataset.csv");
    }

    pyodide.runPython(
      "import matplotlib; matplotlib.use('Agg', force=True); import matplotlib.pyplot as plt; plt.close('all'); plt.show = lambda *args, **kwargs: None"
    );

    const pythonCode = `
import contextlib
import io
import traceback

_tinat_stdout = io.StringIO()
_tinat_stderr = io.StringIO()
_tinat_error = ""
with contextlib.redirect_stdout(_tinat_stdout), contextlib.redirect_stderr(_tinat_stderr):
    try:
        exec(compile(${JSON.stringify(code)}, "<researcher-script>", "exec"), {"__name__": "__main__"})
    except BaseException:
        _tinat_error = traceback.format_exc()
`;
    await pyodide.runPythonAsync(pythonCode);

    const stdout = pyodide.runPython("_tinat_stdout.getvalue()");
    const stderr = pyodide.runPython("_tinat_stderr.getvalue()");
    const error = pyodide.runPython("_tinat_error");

    if (error) {
      self.postMessage({ id, error, stdout, stderr });
      return;
    }

    // Must evaluate _tinat_image at top level (not inside an if/else statement)
    // so pyodide.runPython returns the rendered image string instead of None.
    const image = pyodide.runPython(`
import base64
import io
import matplotlib.pyplot as plt

_tinat_image = None
for _tinat_num in reversed(plt.get_fignums()):
    _tinat_figure = plt.figure(_tinat_num)
    _tinat_has_content = bool(
        _tinat_figure.axes
        and any(
            axis.has_data()
            or axis.lines
            or axis.patches
            or axis.collections
            or axis.images
            or axis.texts
            or axis.tables
            for axis in _tinat_figure.axes
        )
    )
    if _tinat_has_content:
        _tinat_buffer = io.BytesIO()
        _tinat_save_options = {"format": "${format}", "bbox_inches": "tight"}
        ${format === "png" ? '_tinat_save_options["dpi"] = 150' : ""}
        _tinat_figure.savefig(_tinat_buffer, **_tinat_save_options)
        _tinat_image = "data:image/${format === "svg" ? "svg+xml" : "png"};base64," + base64.b64encode(_tinat_buffer.getvalue()).decode("ascii")
        break

_tinat_image
`);
    const emptyPlot = !image;
    self.postMessage({ id, image: image ?? null, emptyPlot, stdout, stderr });
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
      stdout: "",
      stderr: "",
    });
  }
}

self.addEventListener("message", (event) => {
  void runPlot(event.data);
});
