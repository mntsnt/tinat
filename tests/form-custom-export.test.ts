import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildFormExportBinary,
  buildFormExportRows,
  filterFormResponses,
  FormExportValidationError,
  parseFormExportSelection,
  type FormExportQuestion,
  type FormExportResponseItem,
} from "../lib/forms/exportSelection";

const SAMPLE_QUESTIONS: FormExportQuestion[] = [
  { id: "q1", text: "Age", type: "NUMBER" },
  { id: "q2", text: "Facility", type: "SINGLE_CHOICE" },
  { id: "q3", text: "Notes", type: "SHORT_TEXT" },
];

const SAMPLE_RESPONSES: FormExportResponseItem[] = [
  {
    id: "r1",
    respondentCode: "resp_aaaa1111",
    collectionMethod: "SELF",
    submittedAt: "2026-12-20T09:00:00Z",
    answers: [
      { questionId: "q1", textValue: "24", numberValue: 24 },
      { questionId: "q2", textValue: "Clinic A", numberValue: null },
      { questionId: "q3", textValue: "First visit", numberValue: null },
    ],
  },
  {
    id: "r2",
    respondentCode: "resp_bbbb2222",
    collectionMethod: "SELF",
    submittedAt: "2026-12-22T12:00:00Z",
    answers: [
      { questionId: "q1", textValue: "38", numberValue: 38 },
      { questionId: "q2", textValue: "Clinic B", numberValue: null },
      { questionId: "q3", textValue: "", numberValue: null },
    ],
  },
  {
    id: "r3",
    respondentCode: "resp_cccc3333",
    collectionMethod: "SELF",
    submittedAt: "2026-12-24T15:30:00Z",
    answers: [
      { questionId: "q1", textValue: "31", numberValue: 31 },
      { questionId: "q2", textValue: "Clinic A", numberValue: null },
      { questionId: "q3", textValue: "Follow-up", numberValue: null },
    ],
  },
];

test("parseFormExportSelection validates columns and rows strictly", () => {
  assert.throws(
    () =>
      parseFormExportSelection({
        format: "csv",
        includedQuestionIds: [],
        includeSubmissionNumber: false,
        includeRespondentCode: false,
        includeCollectionMethod: false,
        includeSubmittedAt: false,
      }),
    FormExportValidationError
  );

  assert.throws(
    () =>
      parseFormExportSelection({
        format: "xlsx",
        includedResponseIds: [],
      }),
    FormExportValidationError
  );

  const parsed = parseFormExportSelection({
    format: "csv",
    includedResponseIds: ["r1", "r3"],
    includedQuestionIds: ["q1", "q2"],
    includeSubmissionNumber: false,
    includeRespondentCode: true,
    includeCollectionMethod: false,
    includeSubmittedAt: false,
  });

  assert.equal(parsed.format, "csv");
  assert.deepEqual(parsed.includedResponseIds, ["r1", "r3"]);
  assert.deepEqual(parsed.includedQuestionIds, ["q1", "q2"]);
});

test("filterFormResponses supports search, date range, and question conditions", () => {
  const byFacility = filterFormResponses(SAMPLE_RESPONSES, {
    answerFilter: { questionId: "q2", operator: "equals", value: "Clinic A" },
  });
  assert.deepEqual(
    byFacility.map((r) => r.id),
    ["r1", "r3"]
  );

  const byAge = filterFormResponses(SAMPLE_RESPONSES, {
    answerFilter: { questionId: "q1", operator: "gte", value: "30" },
  });
  assert.deepEqual(
    byAge.map((r) => r.id),
    ["r2", "r3"]
  );

  const byMissingNote = filterFormResponses(SAMPLE_RESPONSES, {
    answerFilter: { questionId: "q3", operator: "is_missing" },
  });
  assert.deepEqual(
    byMissingNote.map((r) => r.id),
    ["r2"]
  );

  const byDate = filterFormResponses(SAMPLE_RESPONSES, {
    dateFrom: "2026-12-21",
    dateTo: "2026-12-23",
  });
  assert.deepEqual(
    byDate.map((r) => r.id),
    ["r2"]
  );
});

test("buildFormExportRows & buildFormExportBinary export only selected rows and columns", () => {
  const selection = parseFormExportSelection({
    format: "csv",
    includedResponseIds: ["r3"],
    includedQuestionIds: ["q1", "q2"],
    includeSubmissionNumber: true,
    includeRespondentCode: false,
    includeCollectionMethod: false,
    includeSubmittedAt: false,
  });

  const table = buildFormExportRows({
    questions: SAMPLE_QUESTIONS,
    responses: SAMPLE_RESPONSES,
    selection,
  });

  assert.equal(table.selectedRowCount, 1);
  assert.equal(table.selectedColumnCount, 3); // Submission # + Age + Facility
  assert.deepEqual(table.rows[0], {
    "Submission #": 3,
    Age: 31,
    Facility: "Clinic A",
  });

  const binaryCsv = buildFormExportBinary({
    formTitle: "Clinic Intake Form",
    formDescription: null,
    totalFormResponses: SAMPLE_RESPONSES.length,
    questions: SAMPLE_QUESTIONS,
    responses: SAMPLE_RESPONSES,
    selection,
  });

  assert.equal(typeof binaryCsv.body, "string");
  assert.match(String(binaryCsv.body), /Submission #,Age,Facility/);
  assert.match(String(binaryCsv.body), /3,31,Clinic A/);
  assert.doesNotMatch(String(binaryCsv.body), /Respondent Code|Notes|Clinic B/);

  const binaryXlsx = buildFormExportBinary({
    formTitle: "Clinic Intake Form",
    formDescription: null,
    totalFormResponses: SAMPLE_RESPONSES.length,
    questions: SAMPLE_QUESTIONS,
    responses: SAMPLE_RESPONSES,
    selection: { ...selection, format: "xlsx" },
  });
  assert.equal(Buffer.isBuffer(binaryXlsx.body), true);
});

test("Forms export API supports POST and Responses page embeds FormCustomExportModal", () => {
  const exportRoute = fs.readFileSync(
    path.join(process.cwd(), "app/api/forms/[id]/export/route.ts"),
    "utf8"
  );
  const responsesPage = fs.readFileSync(
    path.join(process.cwd(), "app/forms/[id]/responses/page.tsx"),
    "utf8"
  );

  assert.match(exportRoute, /export async function POST/);
  assert.match(exportRoute, /parseFormExportSelection/);
  assert.match(responsesPage, /FormCustomExportModal/);
});
