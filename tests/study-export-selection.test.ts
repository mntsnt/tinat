import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import { deidentifyDataset } from "@/lib/export/deidentify";
import {
  buildStudyCsvContent,
  buildStudyExcelBuffer,
  filterDeidentifiedColumns,
  filterStudyDatasetColumns,
  parseStudyExportSelection,
} from "@/lib/export/selection";
import { parseRowRangeIndices } from "@/lib/rowSelection";
import type { StudyDataset } from "@/lib/projects/projectDatasetExport";

test("parseRowRangeIndices parses ranges and single rows cleanly", () => {
  assert.deepEqual(parseRowRangeIndices("1-3, 5, 8-9, 99", 10), [0, 1, 2, 4, 7, 8]);
  assert.deepEqual(parseRowRangeIndices("4-2", 5), [1, 2, 3]);
  assert.deepEqual(parseRowRangeIndices("", 5), []);
});

test("parseStudyExportSelection validates row and column options", () => {
  const parsed = parseStudyExportSelection({
    includedResponseIds: ["resp_1", "resp_2"],
    includedQuestionIds: ["q_age"],
    includeRespondentCode: false,
    includeSubmittedAt: true,
  });

  assert.deepEqual(parsed.includedResponseIds, ["resp_1", "resp_2"]);
  assert.deepEqual(parsed.includedQuestionIds, ["q_age"]);
  assert.equal(parsed.includeRespondentCode, false);
  assert.equal(parsed.includeSubmittedAt, true);

  assert.throws(
    () =>
      parseStudyExportSelection({
        includedQuestionIds: [],
        includeRespondentCode: false,
        includeSubmittedAt: false,
      }),
    /at least 1 column/i
  );

  assert.throws(
    () =>
      parseStudyExportSelection({
        includedResponseIds: [],
      }),
    /between 1 and/i
  );
});

test("filterDeidentifiedColumns and tabular builders export only selected columns", () => {
  const deidentified = deidentifyDataset({
    study: { id: "s1", title: "Hypertension Survey", objective: null },
    questions: [
      { id: "q1", text: "Age", type: "NUMBER" },
      { id: "q2", text: "Region", type: "SINGLE_CHOICE" },
    ],
    responses: [
      {
        id: "r1",
        respondentCode: "RC-1",
        submittedAt: "2026-12-18T10:00:00.000Z",
        answers: { q1: 31, q2: "Addis Ababa" },
      },
    ],
  });

  const filtered = filterDeidentifiedColumns(deidentified, {
    includedQuestionIds: ["q1"],
    includeRespondentCode: false,
    includeSubmittedAt: false,
  });

  assert.deepEqual(filtered.headers, ["Age"]);
  assert.deepEqual(filtered.rows, [{ Age: "25-34" }]);
  assert.equal(filtered.codebook.columns.length, 1);

  const csv = buildStudyCsvContent(
    { id: "s1", title: "Hypertension Survey", responses: { length: 1 } },
    filtered
  );
  assert.match(csv, /^# TINAT DE-IDENTIFIED DATA EXPORT/m);
  assert.match(csv, /^"Age"$/m);
  assert.match(csv, /^"25-34"$/m);
  assert.doesNotMatch(csv, /"Respondent Code"/);

  const excelBuf = buildStudyExcelBuffer(
    {
      id: "s1",
      title: "Hypertension Survey",
      status: "ACTIVE",
      fundingType: "FREE",
      questions: { length: 2 },
      responses: { length: 1 },
    },
    filtered
  );
  const wb = XLSX.read(excelBuf, { type: "buffer" });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    wb.Sheets["De-Identified Responses"]
  );
  assert.deepEqual(rows, [{ "Record #": 1, Age: "25-34" }]);
});

test("filterStudyDatasetColumns slices R/Stata/SPSS StudyDataset to chosen columns", () => {
  const dataset: StudyDataset = {
    study: { id: "s1", title: "Cohort" },
    title: "Cohort",
    responseCount: 1,
    columns: [
      { originalName: "Respondent Code", label: "Respondent Code", type: "string" },
      { originalName: "Submission Timestamp", label: "Submission Timestamp", type: "datetime" },
      {
        originalName: "Q1: Age",
        label: "Age",
        type: "categorical",
        question: {
          id: "q1",
          studyId: "s1",
          studyTitle: "Cohort",
          text: "Age",
          order: 0,
          type: "NUMBER",
          options: [],
          rows: [],
          scaleMin: null,
          scaleMinLabel: null,
          scaleMax: null,
          scaleMaxLabel: null,
        },
      },
      {
        originalName: "Q2: Score",
        label: "Score",
        type: "number",
        question: {
          id: "q2",
          studyId: "s1",
          studyTitle: "Cohort",
          text: "Score",
          order: 1,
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
    rows: [["RC-1", new Date("2026-12-18T10:00:00.000Z"), "25-34", 88]],
  };

  const sliced = filterStudyDatasetColumns(dataset, {
    includedQuestionIds: ["q2"],
    includeRespondentCode: true,
    includeSubmittedAt: false,
  });

  assert.deepEqual(
    sliced.columns.map((c) => c.originalName),
    ["Respondent Code", "Q2: Score"]
  );
  assert.deepEqual(sliced.rows, [["RC-1", 88]]);
});
