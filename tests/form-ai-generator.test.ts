import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildFormGenerationPrompts,
  FormAiValidationError,
  parseAndSanitizeGeneratedForm,
  parseFormAiRequest,
} from "../lib/forms/aiGenerator";

test("parseFormAiRequest validates prompt and literature modes strictly", () => {
  assert.throws(
    () => parseFormAiRequest({ mode: "prompt", prompt: "hi" }),
    FormAiValidationError
  );
  assert.throws(
    () => parseFormAiRequest({ mode: "literature", literature: [] }),
    FormAiValidationError
  );

  assert.throws(
    () => parseFormAiRequest({ target: "form", mode: "literature", literature: [{ title: "Some paper" }] }),
    FormAiValidationError
  );

  const fromPrompt = parseFormAiRequest({
    target: "form",
    mode: "prompt",
    prompt: "Event registration form with name, session choice, and dietary needs",
    questionCount: 25,
    language: "Amharic",
  });
  assert.equal(fromPrompt.target, "form");
  assert.equal(fromPrompt.mode, "prompt");
  assert.equal(fromPrompt.questionCount, 20);
  assert.equal(fromPrompt.language, "Amharic");
  const formPrompts = buildFormGenerationPrompts(fromPrompt);
  assert.match(formPrompts.systemPrompt, /Do NOT assume this is a medical or academic research study/);
  assert.doesNotMatch(formPrompts.userPrompt, /Reference literature/);

  const fromLit = parseFormAiRequest({
    mode: "literature",
    literature: [
      {
        id: "NCT04852770",
        title: "Hypertension Adherence Trial",
        abstract: "Evaluates daily BP check and medication adherence.",
        source: "ClinicalTrials.gov",
        year: 2024,
        conditions: ["Hypertension"],
      },
    ],
  });
  assert.equal(fromLit.target, "study");
  assert.equal(fromLit.mode, "literature");
  assert.equal(fromLit.literature.length, 1);
  assert.equal(fromLit.questionCount, 8);
});

test("buildFormGenerationPrompts embeds literature metadata and abstract", () => {
  const req = parseFormAiRequest({
    mode: "literature",
    prompt: "Focus on medication barriers",
    questionCount: 6,
    literature: [
      {
        title: "Sleep Quality in Medical Students",
        abstract: "Assesses PSQI sleep duration and stress.",
        authorsOrSponsor: "Addis Ababa Health Cohort",
        source: "PubMed",
        year: 2025,
      },
    ],
  });

  const { systemPrompt, userPrompt } = buildFormGenerationPrompts(req);
  assert.match(systemPrompt, /SINGLE_CHOICE/);
  assert.match(userPrompt, /Sleep Quality in Medical Students/);
  assert.match(userPrompt, /Focus on medication barriers/);
  assert.match(userPrompt, /PubMed/);
});

test("parseAndSanitizeGeneratedForm normalizes fenced JSON and enforces valid Tinat question shapes", () => {
  const rawModelOutput = `Here is your JSON:
\`\`\`json
{
  "title": "Clinic Follow-up Survey",
  "description": "Quick check-in for returning patients.",
  "questions": [
    {
      "text": "How many days in the past week did you miss a dose?",
      "type": "NUMBER",
      "required": true
    },
    {
      "text": "Rate how easy it was to get your refill",
      "type": "LINEAR_SCALE",
      "scaleMin": 1,
      "scaleMax": 5,
      "scaleMinLabel": "Very Hard",
      "scaleMaxLabel": "Very Easy"
    },
    {
      "text": "Which clinic did you visit?",
      "type": "SINGLE_CHOICE",
      "options": ["Main Hospital"]
    },
    {
      "text": "Do you have another appointment scheduled?",
      "type": "YES_NO",
      "options": ["Yeah", "Nope"]
    },
    {
      "text": "Any extra feedback?",
      "type": "UNSUPPORTED_CUSTOM_TYPE"
    }
  ]
}
\`\`\``;

  const result = parseAndSanitizeGeneratedForm(rawModelOutput);
  assert.equal(result.title, "Clinic Follow-up Survey");
  assert.equal(result.questions.length, 5);
  assert.equal(result.questions[0].type, "NUMBER");
  assert.deepEqual(result.questions[0].options, []);
  assert.equal(result.questions[1].type, "LINEAR_SCALE");
  assert.equal(result.questions[1].scaleMax, 5);
  assert.deepEqual(result.questions[2].options, ["Main Hospital", "Other"]);
  assert.deepEqual(result.questions[3].options, ["Yes", "No"]);
  assert.equal(result.questions[4].type, "SHORT_TEXT");
});

test("parseAndSanitizeGeneratedForm keeps valid AI showIf rules and drops invalid ones", () => {
  const raw = JSON.stringify({
    title: "Event RSVP",
    description: "Register for our upcoming workshop.",
    questions: [
      {
        text: "Do you need transport?",
        type: "YES_NO",
        required: true,
        options: ["Yes", "No"],
        showIf: { questionIndex: 1, operator: "EQUALS", value: "Yes" },
      },
      {
        text: "Which pickup point?",
        type: "SINGLE_CHOICE",
        required: true,
        options: ["Bole", "Piazza"],
        showIf: { questionIndex: 0, operator: "EQUALS", value: "yes" },
      },
      {
        text: "Other notes",
        type: "SHORT_TEXT",
        required: false,
        showIf: { questionIndex: 1, operator: "EQUALS", value: "NonExistentOption" },
      },
    ],
  });

  const parsed = parseAndSanitizeGeneratedForm(raw);
  assert.equal(parsed.questions[0].showIf, undefined);
  assert.deepEqual(parsed.questions[1].showIf, {
    dependsOnOrder: 0,
    operator: "EQUALS",
    value: "Yes",
  });
  assert.equal(parsed.questions[2].showIf, undefined);
});

test("AI form generation endpoint and UI modal are wired into form builders", () => {
  const apiSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/forms/ai-generate/route.ts"),
    "utf8"
  );
  const newFormSrc = fs.readFileSync(
    path.join(process.cwd(), "app/forms/new/page.tsx"),
    "utf8"
  );
  const editFormSrc = fs.readFileSync(
    path.join(process.cwd(), "app/forms/[id]/edit/page.tsx"),
    "utf8"
  );

  const modalSrc = fs.readFileSync(
    path.join(process.cwd(), "app/forms/components/FormAiGeneratorModal.tsx"),
    "utf8"
  );

  assert.match(apiSrc, /export async function GET/);
  assert.match(apiSrc, /export async function POST/);
  assert.match(apiSrc, /searchUnifiedLiterature/);
  assert.match(newFormSrc, /FormAiGeneratorModal/);
  assert.match(newFormSrc, /entityLabel="form"/);
  assert.match(editFormSrc, /FormAiGeneratorModal/);
  assert.match(editFormSrc, /entityLabel="form"/);
  assert.match(modalSrc, /isStudy && \(/);
  assert.match(modalSrc, /FORM_PROMPT_EXAMPLES/);
});
