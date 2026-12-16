import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { ProjectDataset } from "@/lib/projects/projectDatasetExport";
import {
  buildRExportArtifacts,
  createRExportArchive,
  sanitizeRVariableNames,
} from "@/lib/export/r";

const dataset: ProjectDataset = {
  title: "Community Health Study",
  project: {
    id: "project_1",
    title: "Community Health Study",
    slug: "community-health-study",
    driveFolderId: null,
  },
  columns: [
    { originalName: "Study", label: "Study title", type: "string" },
    { originalName: "Submission #", label: "Submission number", type: "number" },
    { originalName: "Visit Date", label: "Participant visit date", type: "date" },
    { originalName: "Submitted At", label: "Submission timestamp", type: "datetime" },
    {
      originalName: "Satisfaction",
      label: "How satisfied are you with your overall care?",
      type: "categorical",
      question: {
        id: "question_1",
        studyId: "study_1",
        studyTitle: "Community Health Study",
        text: "How satisfied are you with your overall care?",
        order: 0,
        type: "SINGLE_CHOICE",
        options: [
          { value: "satisfied", text: "Very satisfied", order: 0 },
          { value: "unsure", text: "Not sure", order: 1 },
        ],
        rows: [],
        scaleMin: null,
        scaleMinLabel: null,
        scaleMax: null,
        scaleMaxLabel: null,
      },
    },
    {
      originalName: "Care rating",
      label: "Overall care rating",
      type: "number",
      question: {
        id: "question_2",
        studyId: "study_1",
        studyTitle: "Community Health Study",
        text: "Overall care rating",
        order: 1,
        type: "LINEAR_SCALE",
        options: [],
        rows: [],
        scaleMin: 1,
        scaleMinLabel: "Poor",
        scaleMax: 3,
        scaleMaxLabel: "Excellent",
      },
    },
    {
      originalName: "Biomarker value",
      label: "Serum biomarker concentration",
      type: "number",
      question: {
        id: "question_3",
        studyId: "study_1",
        studyTitle: "Community Health Study",
        text: "Serum biomarker concentration",
        order: 2,
        type: "NUMBER",
        options: [],
        rows: [],
        scaleMin: null,
        scaleMinLabel: null,
        scaleMax: null,
        scaleMaxLabel: null,
      },
    },
  ],
  rows: [
    [
      "Community Health Study",
      1,
      "2026-04-30",
      new Date("2026-05-01T10:30:00.000Z"),
      "satisfied",
      1,
      11.2,
    ],
    [
      "Community Health Study",
      2,
      "2026-05-01",
      new Date("2026-05-02T10:30:00.000Z"),
      "unsure",
      3,
      14.8,
    ],
  ],
  responseCount: 2,
};

function pythonExecutable(): string {
  return process.env.R_EXPORT_PYTHON ||
    (process.platform === "win32" ? "python" : "python3");
}

describe("R dataset export", () => {
  it("creates make.names-compatible identifiers and avoids reserved words", () => {
    const names = sanitizeRVariableNames([
      "if",
      "else",
      "repeat",
      "function",
      "NA",
      "NULL",
      "Inf",
      "NaN",
      "..1",
      "..2",
      "2nd answer",
      "Satisfaction score",
      "Satisfaction-score",
    ]);

    assert.deepEqual(
      names.slice(0, 8).map(({ rName }) => rName),
      ["if.", "else.", "repeat.", "function.", "NA.", "NULL.", "Inf.", "NaN."]
    );
    assert.deepEqual(names.slice(8, 10).map(({ rName }) => rName), ["..1.", "..2."]);
    assert.ok(
      names.every(
        ({ rName }) =>
          /^[A-Za-z.][A-Za-z0-9._]*$/.test(rName) && !/^\.[0-9]/.test(rName)
      )
    );
    assert.equal(new Set(names.map(({ rName }) => rName)).size, names.length);
  });

  it("writes native RDS factors, ordered levels, dates, and column labels", async () => {
    const artifacts = await buildRExportArtifacts(dataset);
    const directory = await mkdtemp(join(tmpdir(), "tinat-r-export-test-"));
    const rdsPath = join(directory, "dataset.rds");
    try {
      await writeFile(rdsPath, artifacts.dataset);
      const inspector = String.raw`
import json
import sys
import numpy as np
import rdata
from rdata.parser import RObjectType

def capture(obj, attrs):
    return {
        "values": np.asarray(obj).tolist(),
        "attributes": attrs,
    }

def capture_frame(obj, attrs):
    return {"columns": obj, "attributes": attrs}

def plain(value):
    if isinstance(value, np.ndarray):
        values = value.tolist()
        return values[0] if len(values) == 1 else values
    if isinstance(value, np.generic):
        return value.item()
    return value

def strings(obj):
    if obj.info.type == RObjectType.CHAR:
        return [obj.value.decode("utf-8")]
    if obj.info.type == RObjectType.STR:
        return [
            item.value.decode("utf-8") if item.value is not None else None
            for item in obj.value
        ]
    return []

def raw_attributes(obj):
    result = {}
    node = obj.attributes
    while node is not None and node.info.type == RObjectType.LIST:
        symbol = node.tag
        if symbol.info.type == RObjectType.REF:
            symbol = symbol.referenced_object
        name = symbol.value.value.decode("utf-8")
        value, node = node.value
        result[name] = value
    return result

constructors = dict(rdata.conversion.DEFAULT_CLASS_MAP)
constructors["data.frame"] = capture_frame
for class_name in ("factor", "ordered", "Date", "POSIXct", "POSIXt"):
    constructors[class_name] = capture

parsed = rdata.parser.parse_file(sys.argv[1])
result = rdata.conversion.convert(parsed, constructors)
columns = result["columns"]
raw_columns = {
    name: raw_attributes(column)
    for name, column in zip(
        strings(raw_attributes(parsed.object)["names"]),
        parsed.object.value,
    )
}
print(json.dumps({
    "categorical_label": plain(columns["Satisfaction"]["attributes"]["label"]),
    "categorical_levels": plain(columns["Satisfaction"]["attributes"]["levels"]),
    "ordered_class": plain(columns["Care.rating"]["attributes"]["class"]),
    "ordered_levels": plain(columns["Care.rating"]["attributes"]["levels"]),
    "date_class": plain(columns["Visit.Date"]["attributes"]["class"]),
    "date_label": plain(columns["Visit.Date"]["attributes"]["label"]),
    "datetime_class": plain(columns["Submitted.At"]["attributes"]["class"]),
    "string_label": strings(raw_columns["Study"]["label"])[0],
    "numeric_label": strings(raw_columns["Submission.."]["label"])[0],
}))
`;
      const result = spawnSync(pythonExecutable(), ["-c", inspector, rdsPath], {
        encoding: "utf8",
        windowsHide: true,
      });

      assert.equal(
        result.status,
        0,
        result.stderr || "Python could not inspect the generated RDS file."
      );
      const decoded = JSON.parse(result.stdout) as {
        categorical_label: string;
        categorical_levels: string[];
        ordered_class: string[];
        ordered_levels: string[];
        date_class: string;
        date_label: string;
        datetime_class: string[];
        string_label: string;
        numeric_label: string;
      };
      assert.equal(
        decoded.categorical_label,
        "How satisfied are you with your overall care?"
      );
      assert.deepEqual(decoded.categorical_levels, ["Very satisfied", "Not sure"]);
      assert.deepEqual(decoded.ordered_class, ["ordered", "factor"]);
      assert.deepEqual(decoded.ordered_levels, ["Poor", "2", "Excellent"]);
      assert.equal(decoded.date_class, "Date");
      assert.equal(decoded.date_label, "Participant visit date");
      assert.deepEqual(decoded.datetime_class, ["POSIXct", "POSIXt"]);
      assert.equal(decoded.string_label, "Study title");
      assert.equal(decoded.numeric_label, "Submission number");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("creates a Quarto report with labeled ggplot2 fallbacks", async () => {
    const artifacts = await buildRExportArtifacts(dataset);

    assert.match(
      artifacts.variableMapCsv,
      /original_column_name,r_variable_name/
    );
    assert.ok(artifacts.variableMapCsv.includes("Satisfaction"));
    assert.match(artifacts.analysisQmd, /^format:\r?$/m);
    assert.match(artifacts.analysisQmd, /^\s+html:\r?$/m);
    assert.match(artifacts.analysisQmd, /^\s+toc: true$/m);
    assert.match(artifacts.analysisQmd, /^\s+code-fold: true$/m);
    assert.match(artifacts.analysisQmd, /library\(tidyverse\)/);
    assert.match(artifacts.analysisQmd, /library\(gtsummary\)/);
    assert.match(artifacts.analysisQmd, /library\(scales\)/);
    assert.match(artifacts.analysisQmd, /library\(patchwork\)/);
    assert.match(artifacts.analysisQmd, /df <- readRDS\("dataset\.rds"\)/);
    assert.match(artifacts.analysisQmd, /gtsummary::tbl_summary\(df\)/);
    assert.match(artifacts.analysisQmd, /theme_minimal\(base_size = 12\)/);
    assert.match(artifacts.analysisQmd, /column_label\(df, categorical_column\)/);
    assert.match(artifacts.analysisQmd, /geom_boxplot/);
    assert.match(artifacts.analysisQmd, /geom_bar/);
    assert.match(artifacts.analysisQmd, /geom_histogram/);
    assert.match(
      artifacts.analysisQmd,
      /ggsave\("figures\/figure_1\.png", figure_1, width = 8, height = 5, dpi = 300\)/
    );
  });

  it("streams a ZIP containing the R dataset, report, variable map, and figures placeholder", async () => {
    const archive = createRExportArchive({
      dataset: Buffer.from("RDS"),
      analysisQmd: "---\ntitle: test\n---\n",
      variableMapCsv: "original_column_name,r_variable_name\n",
    });
    const chunks: Buffer[] = [];
    const finalized = archive.finalize();
    for await (const chunk of archive) {
      chunks.push(Buffer.from(chunk));
    }
    await finalized;
    const zip = Buffer.concat(chunks);
    const names: string[] = [];
    let offset = 0;
    const centralDirectorySignature = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
    while ((offset = zip.indexOf(centralDirectorySignature, offset)) !== -1) {
      const nameLength = zip.readUInt16LE(offset + 28);
      const extraLength = zip.readUInt16LE(offset + 30);
      const commentLength = zip.readUInt16LE(offset + 32);
      names.push(zip.toString("utf8", offset + 46, offset + 46 + nameLength));
      offset += 46 + nameLength + extraLength + commentLength;
    }
    assert.deepEqual(names.sort(), [
      "analysis.qmd",
      "dataset.rds",
      "figures/.gitkeep",
      "variable_map.csv",
    ]);
  });
});
