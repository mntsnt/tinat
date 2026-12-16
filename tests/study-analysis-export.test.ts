import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createStudyAnalysisDataset } from "@/lib/export/studyDataset";
import type { ProjectDatasetQuestion } from "@/lib/projects/projectDatasetExport";

const study = {
  id: "study_1",
  title: "Community Health Study",
  objective: "Evaluate community health.",
};

const questions: ProjectDatasetQuestion[] = [
  {
    id: "age",
    studyId: study.id,
    studyTitle: study.title,
    text: "What is your age?",
    order: 0,
    type: "NUMBER",
    options: [],
    rows: [],
    scaleMin: null,
    scaleMinLabel: null,
    scaleMax: null,
    scaleMaxLabel: null,
  },
  {
    id: "group",
    studyId: study.id,
    studyTitle: study.title,
    text: "Study group",
    order: 1,
    type: "SINGLE_CHOICE",
    options: [
      { text: "Control", value: "control", order: 0 },
      { text: "Rare group", value: "rare", order: 1 },
    ],
    rows: [],
    scaleMin: null,
    scaleMinLabel: null,
    scaleMax: null,
    scaleMaxLabel: null,
  },
];

describe("study analysis export dataset", () => {
  it("uses the study privacy transformations and retains analysis-friendly types", () => {
    const responses = Array.from({ length: 6 }, (_, index) => ({
      id: `response_${index + 1}`,
      respondentCode: `resp_code_${index + 1}`,
      submittedAt: new Date(`2026-06-0${index + 1}T12:00:00.000Z`),
      answers: [
        {
          questionId: "age",
          textValue: null,
          numberValue: index === 5 ? 55 : 24,
        },
        {
          questionId: "group",
          textValue: index === 5 ? "rare" : "control",
          numberValue: null,
        },
      ],
    }));

    const dataset = createStudyAnalysisDataset(study, questions, responses);

    assert.equal(dataset.study.id, study.id);
    assert.equal(dataset.title, study.title);
    assert.equal(dataset.responseCount, 6);
    assert.equal(dataset.columns[2].type, "categorical");
    assert.equal(dataset.rows[0][2], "18-24");
    assert.equal(dataset.rows[5][2], "55-64");
    assert.equal(dataset.rows[0][3], "control");
    assert.equal(dataset.rows[5][3], "<5 (Suppressed for Privacy)");
    assert.equal(dataset.rows[0][0], "resp_code_1");
    assert.equal(dataset.columns[2].originalName, "Q1: What is your age?");
    assert.deepEqual(dataset.columns[3].question?.options, [
      { text: "Control", value: "control", order: 0 },
    ]);
  });
});
