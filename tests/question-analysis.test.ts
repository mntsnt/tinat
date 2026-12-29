import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  analyzeSingleQuestion,
  buildQuestionCsv,
  buildQuestionD3Figure,
  buildQuestionMarkdownSummary,
  normalizeFormResponses,
  stratifyQuestionAnalysis,
  wilsonConfidenceInterval,
  type NormalizedQuestionResponse,
} from "../lib/questionAnalysis";
import type { QuestionData } from "../app/researcher/studies/[id]/studyAnalysisHelpers";

test("wilsonConfidenceInterval returns bounded 95% confidence percentages", () => {
  const ci = wilsonConfidenceInterval(15, 20);
  assert.ok(ci.lowPct > 50 && ci.lowPct < 75);
  assert.ok(ci.highPct > 75 && ci.highPct <= 100);

  const empty = wilsonConfidenceInterval(0, 0);
  assert.deepEqual(empty, { lowPct: 0, highPct: 0 });
});

test("analyzeSingleQuestion computes full numeric statistics, percentiles, outliers, and D3 figures", () => {
  const sleepQuestion: QuestionData = {
    id: "q_sleep",
    text: "Hours of sleep per night",
    type: "NUMBER",
    order: 1,
    required: true,
  };

  const responses: NormalizedQuestionResponse[] = [
    { id: "r1", respondentCode: "resp_a", collectionMethod: "SELF", submittedAt: "2026-12-20T10:00:00Z", answers: [{ questionId: "q_sleep", numberValue: 6 }] },
    { id: "r2", respondentCode: "resp_b", collectionMethod: "SELF", submittedAt: "2026-12-20T11:00:00Z", answers: [{ questionId: "q_sleep", numberValue: 7 }] },
    { id: "r3", respondentCode: "resp_c", collectionMethod: "FIELD_COLLECTED", submittedAt: "2026-12-21T09:00:00Z", answers: [{ questionId: "q_sleep", numberValue: 7 }] },
    { id: "r4", respondentCode: "resp_d", collectionMethod: "FIELD_COLLECTED", submittedAt: "2026-12-21T12:00:00Z", answers: [{ questionId: "q_sleep", numberValue: 8 }] },
    { id: "r5", respondentCode: "resp_e", collectionMethod: "SELF", submittedAt: "2026-12-22T08:00:00Z", answers: [{ questionId: "q_sleep", numberValue: 7.5 }] },
    { id: "r6", respondentCode: "resp_f", collectionMethod: "SELF", submittedAt: "2026-12-22T09:00:00Z", answers: [{ questionId: "q_sleep", numberValue: 18 }] },
    { id: "r7", respondentCode: "resp_g", collectionMethod: "SELF", submittedAt: "2026-12-22T10:00:00Z", answers: [{ questionId: "q_sleep", textValue: "PREFER_NOT_TO_ANSWER" }] },
  ];

  const result = analyzeSingleQuestion(sleepQuestion, responses);
  assert.equal(result.kind, "numeric");
  assert.equal(result.totalResponses, 7);
  assert.equal(result.answeredCount, 6);
  assert.equal(result.missingCount, 1);
  assert.equal(result.preferNotCount, 1);
  assert.ok(result.numeric);
  assert.equal(result.numeric.n, 6);
  assert.equal(result.numeric.min, 6);
  assert.equal(result.numeric.max, 18);
  assert.ok(result.numeric.outliers.includes(18));
  assert.equal(result.timeline.length, 3);

  const hist = buildQuestionD3Figure(result, "hist", null);
  assert.equal(hist.kind, "hist");
  const box = buildQuestionD3Figure(result, "box", null);
  assert.equal(box.kind, "box");

  const csv = buildQuestionCsv(result);
  assert.match(csv, /Hours of sleep per night/);
  assert.match(csv, /Prefer not to answer/);

  const md = buildQuestionMarkdownSummary(result, "Sleep Cohort Study");
  assert.match(md, /Sleep Cohort Study/);
  assert.match(md, /Mean ± SD/);
});

test("analyzeSingleQuestion handles form multi-choice, grids, text keywords, and subgroup stratification", () => {
  const qGroup: QuestionData = {
    id: "q_sex",
    text: "Biological sex",
    type: "SINGLE_CHOICE",
    order: 1,
    options: [
      { id: "o1", text: "Female", value: "Female", order: 1 },
      { id: "o2", text: "Male", value: "Male", order: 2 },
    ],
  };

  const qSymptoms: QuestionData = {
    id: "q_symp",
    text: "Reported symptoms",
    type: "MULTIPLE_CHOICE",
    order: 2,
    options: [
      { id: "s1", text: "Fatigue", value: "Fatigue", order: 1 },
      { id: "s2", text: "Headache", value: "Headache", order: 2 },
      { id: "s3", text: "Fever", value: "Fever", order: 3 },
    ],
  };

  const qNotes: QuestionData = {
    id: "q_notes",
    text: "Clinical notes",
    type: "LONG_TEXT",
    order: 3,
  };

  const formResponses = normalizeFormResponses([
    {
      id: "f1",
      respondentCode: "resp_1",
      isGuest: true,
      submittedAt: "2026-12-25T10:00:00Z",
      answers: {
        q_sex: { textValue: "Female", numberValue: null },
        q_symp: { textValue: "Fatigue, Headache", numberValue: null },
        q_notes: { textValue: "Persistent migraine and fatigue morning symptoms", numberValue: null },
      },
    },
    {
      id: "f2",
      respondentCode: "resp_2",
      isGuest: true,
      submittedAt: "2026-12-25T11:00:00Z",
      answers: {
        q_sex: { textValue: "Male", numberValue: null },
        q_symp: { textValue: "Fatigue", numberValue: null },
        q_notes: { textValue: "Mild fatigue after clinical shift", numberValue: null },
      },
    },
    {
      id: "f3",
      respondentCode: "resp_3",
      isGuest: false,
      submittedAt: "2026-12-26T09:00:00Z",
      answers: {
        q_sex: { textValue: "Female", numberValue: null },
        q_symp: { textValue: "Headache, Fever", numberValue: null },
        q_notes: { textValue: "High fever overnight", numberValue: null },
      },
    },
  ]);

  const sympAnalysis = analyzeSingleQuestion(qSymptoms, formResponses);
  assert.equal(sympAnalysis.kind, "multichoice");
  assert.equal(sympAnalysis.categorical?.totalSelections, 5);
  assert.equal(sympAnalysis.categorical?.coOccurrences.length, 2);

  const strat = stratifyQuestionAnalysis(sympAnalysis, qGroup, formResponses);
  assert.equal(strat.mode, "categorical_crosstab");
  assert.ok((strat.crosstab?.grandTotal ?? 0) > 0);
  const groupedBar = buildQuestionD3Figure(sympAnalysis, "grouped_bar", strat);
  assert.equal(groupedBar.kind, "grouped_bar");

  const notesAnalysis = analyzeSingleQuestion(qNotes, formResponses);
  assert.equal(notesAnalysis.kind, "text");
  assert.ok(notesAnalysis.textStats?.topKeywords.some((k) => k.word === "fatigue"));
});

test("Question analysis pages and Responses tab links exist", () => {
  const studyRoute = path.join(
    process.cwd(),
    "app/researcher/studies/[id]/questions/[questionId]/page.tsx"
  );
  const formRoute = path.join(
    process.cwd(),
    "app/forms/[id]/responses/questions/[questionId]/page.tsx"
  );
  assert.equal(fs.existsSync(studyRoute), true);
  assert.equal(fs.existsSync(formRoute), true);

  const studyPageSrc = fs.readFileSync(
    path.join(process.cwd(), "app/researcher/studies/[id]/page.tsx"),
    "utf8"
  );
  const formResponsesSrc = fs.readFileSync(
    path.join(process.cwd(), "app/forms/[id]/responses/page.tsx"),
    "utf8"
  );

  assert.match(studyPageSrc, /\/researcher\/studies\/\$\{study\.id\}\/questions\/\$\{question\.id\}/);
  assert.match(formResponsesSrc, /\/forms\/\$\{formId\}\/responses\/questions\/\$\{question\.id\}/);

  const studyQuestionPageSrc = fs.readFileSync(studyRoute, "utf8");
  assert.match(studyQuestionPageSrc, /StudyDetailSidebar/);
  assert.match(studyQuestionPageSrc, /activeView="responses"/);

  const formQuestionPageSrc = fs.readFileSync(formRoute, "utf8");
  assert.match(formQuestionPageSrc, /lg:overflow-hidden/);

  const landingSrc = fs.readFileSync(path.join(process.cwd(), "app/page.tsx"), "utf8");
  assert.doesNotMatch(landingSrc, /From responses to research findings/);
});
