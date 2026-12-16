import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ProjectDataset } from "@/lib/projects/projectDatasetExport";
import {
  buildStataArtifacts,
  createStataDirectToken,
  generateStataDoFile,
  sanitizeStataVariableNames,
  validateStataDirectToken,
} from "@/lib/export/stata";

describe("Stata export helpers", () => {
  it("sanitizes, truncates, and deduplicates Stata variable names", () => {
    const longName = "Study title with a very long question text that exceeds 32 characters";
    const mapping = sanitizeStataVariableNames([
      "if",
      "2nd answer",
      longName,
      longName,
      "str12",
    ]);

    assert.equal(mapping[0].stataName, "v_if");
    assert.match(mapping[1].stataName, /^[A-Za-z_][A-Za-z0-9_]*$/);
    assert.ok(mapping.every(({ stataName }) => stataName.length <= 32));
    assert.notEqual(mapping[2].stataName, mapping[3].stataName);
    assert.notEqual(mapping[4].stataName.toLowerCase(), "str12");
    assert.equal(new Set(mapping.map(({ stataName }) => stataName.toLowerCase())).size, mapping.length);
  });

  it("writes Stata 118 UTF-8 data with variable, categorical, and missing-value labels", async () => {
    const questionText = "How satisfied are you with your overall care?";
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
        { originalName: "Submitted At", label: "Submission timestamp", type: "datetime" },
        { originalName: "Visit Date", label: "Visit date", type: "date" },
        {
          originalName: `Community Health Study - Q1: ${questionText}`,
          label: questionText,
          type: "categorical",
          question: {
            id: "question_1",
            studyId: "study_1",
            studyTitle: "Community Health Study",
            text: questionText,
            order: 0,
            type: "SINGLE_CHOICE",
            options: [
              { value: "satisfied", text: "Très satisfait – excellent", order: 0 },
              { value: "unsure", text: "Not sure", order: 1 },
            ],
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
          new Date("2026-05-01T10:30:00.000Z"),
          "2026-04-30",
          "satisfied",
        ],
        [
          "Community Health Study",
          2,
          new Date("2026-05-02T10:30:00.000Z"),
          "2026-05-01",
          "PREFER_NOT_TO_ANSWER",
        ],
      ],
      responseCount: 2,
    };

    const artifacts = await buildStataArtifacts(dataset);
    const { readDta } = await import("@irbisadm/statfmt");
    const decoded = readDta(artifacts.dataset);
    const satisfaction = decoded.variables[4];

    assert.equal(decoded.metadata.fileFormatVersion, 118);
    assert.equal(decoded.variables[2].format, "%tcCCYY-NN-DD_HH:MM:SS");
    assert.equal(decoded.variables[3].format, "%tdCCYY-NN-DD");
    assert.equal(satisfaction.label, questionText);
    assert.ok(
      satisfaction.valueLabels?.some(
        ({ label }) => label === "Très satisfait – excellent"
      )
    );
    assert.ok(
      satisfaction.valueLabels?.some(
        ({ label }) => label === "Prefer not to answer"
      )
    );
    assert.equal(decoded.rows[0][4], 1);
    assert.equal(decoded.rows[1][4], null);
    assert.match(artifacts.variableMapCsv, /original_column_name,stata_variable_name/);
    assert.ok(artifacts.variableMapCsv.includes(questionText));
  });

  it("creates a reproducible starter analysis script", () => {
    const script = generateStataDoFile();

    assert.match(script, /^version 18$/m);
    assert.match(script, /^clear all$/m);
    assert.match(script, /^set more off$/m);
    assert.match(script, /log using "analysis_log\.smcl", replace/);
    assert.match(script, /use "dataset\.dta", clear/);
    assert.match(script, /^codebook, compact$/m);
    assert.match(script, /^misstable summarize$/m);
    assert.match(script, /esttab/);
    assert.match(script, /putexcel/);
  });

  it("rejects expired, tampered, and cross-project direct-load tokens", () => {
    const secret = "test-stata-direct-token-secret";
    const now = 1_800_000_000_000;
    const token = createStataDirectToken("project_1", secret, now);

    assert.equal(validateStataDirectToken(token, "project_1", secret, now), true);
    assert.equal(
      validateStataDirectToken(token, "project_1", secret, now + 15 * 60 * 1000),
      false
    );
    assert.equal(validateStataDirectToken(token, "project_2", secret, now), false);
    const [payload, signature] = token.split(".");
    const changedPayload = `${payload.slice(0, -1)}${payload.endsWith("A") ? "B" : "A"}`;
    assert.equal(
      validateStataDirectToken(
        `${changedPayload}.${signature}`,
        "project_1",
        secret,
        now
      ),
      false
    );
  });
});
