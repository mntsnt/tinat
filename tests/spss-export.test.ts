import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { ResearchDataset } from "@/lib/projects/projectDatasetExport";
import {
  buildSpssExport,
  buildSpssExportPayload,
  sanitizeSpssVariableNames,
} from "@/lib/export/spss";

const question = {
  id: "gender",
  studyId: "study_1",
  studyTitle: "Community Health Study",
  text: "Participant gender",
  order: 0,
  type: "SINGLE_CHOICE",
  options: [
    { value: "woman", text: "Woman", order: 0 },
    { value: "man", text: "Man", order: 1 },
  ],
  rows: [],
  scaleMin: null,
  scaleMinLabel: null,
  scaleMax: null,
  scaleMaxLabel: null,
};

const dataset: ResearchDataset = {
  title: "Community Health Study",
  responseCount: 2,
  columns: [
    { originalName: "Respondent Code", label: "Respondent code", type: "string" },
    {
      originalName: "Participant gender",
      label: question.text,
      type: "categorical",
      question,
    },
    { originalName: "Health score", label: "Health score", type: "number" },
    { originalName: "Submitted At", label: "Submission timestamp", type: "datetime" },
  ],
  rows: [
    ["RC-1", "woman", 4.5, new Date("2026-12-18T10:30:00.000Z")],
    ["RC-2", "PREFER_NOT_TO_ANSWER", null, new Date("2026-12-18T11:30:00.000Z")],
  ],
};

function pythonExecutable(): string {
  return process.env.R_EXPORT_PYTHON ||
    (process.platform === "win32" ? "python" : "python3");
}

describe("SPSS export", () => {
  it("creates legal unique names and maps categories to labelled values", () => {
    const names = sanitizeSpssVariableNames([
      "2nd answer",
      "AND",
      "Participant gender",
      "Participant gender",
    ]);
    assert.ok(names.every((name) => /^[A-Za-z@#$][A-Za-z0-9_@#$]{0,63}$/.test(name)));
    assert.notEqual(names[2].toUpperCase(), names[3].toUpperCase());

    const payload = buildSpssExportPayload(dataset);
    assert.deepEqual(payload.columns[1].levels, [
      { rawValue: "woman", code: 1, label: "Woman" },
    ]);
    assert.equal(payload.rows[0][1], 1);
    assert.equal(payload.rows[1][1], null);
    assert.equal(payload.rows[1][2], null);
  });

  it("writes a native SAV file readable with variable and value labels", async () => {
    const sav = await buildSpssExport(dataset);
    assert.equal(sav.toString("ascii", 0, 4), "$FL2");

    const directory = await mkdtemp(join(tmpdir(), "tinat-spss-test-"));
    const path = join(directory, "dataset.sav");
    try {
      await writeFile(path, sav);
      const readback = spawnSync(
        pythonExecutable(),
        [
          "-c",
          "import json,sys,pyreadstat; frame,meta=pyreadstat.read_sav(sys.argv[1]); print(json.dumps({'columns':list(frame.columns),'labels':meta.column_labels,'values':meta.variable_value_labels,'gender':frame.iloc[0,1]}))",
          path,
        ],
        { encoding: "utf8", windowsHide: true }
      );
      assert.equal(readback.status, 0, readback.stderr);
      const decoded = JSON.parse(readback.stdout.trim()) as {
        columns: string[];
        labels: string[];
        values: Record<string, Record<string, string>>;
        gender: number;
      };
      assert.deepEqual(decoded.columns, ["Respondent_Code", "Participant_gender", "Health_score", "Submitted_At"]);
      assert.equal(decoded.labels[1], "Participant gender");
      assert.ok(Object.values(decoded.values).flatMap(Object.values).includes("Woman"));
      assert.equal(decoded.gender, 1);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
