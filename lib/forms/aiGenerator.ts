import {
  normalizeFormSkipRule,
  type FormSkipRule,
} from "./skipLogic";

export const FORM_AI_QUESTION_TYPES = [
  "SHORT_TEXT",
  "LONG_TEXT",
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "DROPDOWN",
  "LINEAR_SCALE",
  "YES_NO",
  "DATE",
  "NUMBER",
] as const;

export type FormAiQuestionType = (typeof FORM_AI_QUESTION_TYPES)[number];

export interface FormAiLiteratureItem {
  id?: string;
  title: string;
  abstract?: string | null;
  authorsOrSponsor?: string | null;
  year?: number | string | null;
  source?: string | null;
  conditions?: string[];
  interventions?: string[];
  url?: string | null;
}

export interface FormAiGenerateRequest {
  mode: "prompt" | "literature";
  target: "form" | "study";
  prompt: string;
  literature: FormAiLiteratureItem[];
  questionCount: number;
  language: string;
  bilingual?: boolean;
  modelId: string;
}

export interface GeneratedFormQuestion {
  text: string;
  type: FormAiQuestionType;
  required: boolean;
  options: string[];
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
  showIf?: FormSkipRule;
}

export interface GeneratedFormPayload {
  title: string;
  description: string;
  questions: GeneratedFormQuestion[];
}

export class FormAiValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "FormAiValidationError";
    this.status = status;
  }
}

const VALID_TYPE_SET = new Set<string>(FORM_AI_QUESTION_TYPES);
const CHOICE_TYPES = new Set<string>([
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "DROPDOWN",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseFormAiRequest(body: unknown): FormAiGenerateRequest {
  if (!isRecord(body)) {
    throw new FormAiValidationError("Invalid request body.", 400);
  }

  const rawTarget =
    body.target === "form"
      ? "form"
      : body.target === "study"
        ? "study"
        : body.mode === "literature"
          ? "study"
          : "form";
  const requestedMode = body.mode === "literature" ? "literature" : "prompt";
  if (rawTarget === "form" && requestedMode === "literature") {
    throw new FormAiValidationError(
      "Tinat Forms generate questions from a prompt only. Describe your form idea directly.",
      400
    );
  }
  const mode = rawTarget === "form" ? "prompt" : requestedMode;
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 2000) : "";

  const rawLiterature = rawTarget === "study" && Array.isArray(body.literature) ? body.literature : [];
  const literature: FormAiLiteratureItem[] = rawLiterature
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.title === "string" && item.title.trim().length > 0)
    .slice(0, 8)
    .map((item) => ({
      id: typeof item.id === "string" ? item.id.slice(0, 80) : undefined,
      title: String(item.title).trim().slice(0, 300),
      abstract: typeof item.abstract === "string" ? item.abstract.trim().slice(0, 2000) : null,
      authorsOrSponsor: typeof item.authorsOrSponsor === "string" ? item.authorsOrSponsor.trim().slice(0, 240) : null,
      year: typeof item.year === "number" || typeof item.year === "string" ? item.year : null,
      source: typeof item.source === "string" ? item.source.trim().slice(0, 60) : null,
      conditions: Array.isArray(item.conditions)
        ? item.conditions.filter((c): c is string => typeof c === "string").slice(0, 8)
        : undefined,
      interventions: Array.isArray(item.interventions)
        ? item.interventions.filter((i): i is string => typeof i === "string").slice(0, 8)
        : undefined,
      url: typeof item.url === "string" ? item.url.trim().slice(0, 300) : undefined,
    }));

  if (mode === "prompt" && prompt.length < 5) {
    throw new FormAiValidationError("Describe your form idea in at least 5 characters.", 400);
  }

  if (mode === "literature" && literature.length === 0) {
    throw new FormAiValidationError("Select at least one paper or trial from literature.", 400);
  }

  const parsedCount =
    typeof body.questionCount === "number"
      ? body.questionCount
      : Number(body.questionCount || 8);
  const questionCount = Number.isFinite(parsedCount)
    ? Math.max(3, Math.min(20, Math.round(parsedCount)))
    : 8;

  const language =
    typeof body.language === "string" && body.language.trim()
      ? body.language.trim().slice(0, 40)
      : "English";

  const bilingual = language !== "English" && body.bilingual === true;

  const modelId =
    typeof body.modelId === "string" && body.modelId.trim()
      ? body.modelId.trim()
      : "gemini";

  return {
    mode,
    target: rawTarget,
    prompt,
    literature,
    questionCount,
    language,
    bilingual,
    modelId,
  };
}

export function buildFormGenerationPrompts(input: FormAiGenerateRequest): {
  systemPrompt: string;
  userPrompt: string;
} {
  const isStudy = input.target === "study";
  const roleLine = isStudy
    ? "You are a survey methodology expert building structured research questionnaires for the Tinat platform."
    : "You are a practical form designer building clean, everyday digital forms (registrations, RSVPs, feedback, intake, applications, signups, polls, or short surveys) for Tinat Forms. Do NOT assume this is a medical or academic research study unless the user's prompt explicitly asks for one.";
  const descriptionGuide = isStudy
    ? "1-2 sentence participant-facing instructions"
    : "1-2 sentence clear respondent-facing description explaining what the form is for";
  const wordingGuide = isStudy
    ? "plain, respectful health-survey wording"
    : "plain, natural, everyday wording suited to the form's audience";

  const systemPrompt = `${roleLine}
Output ONLY a single valid JSON object (no markdown fences, no commentary) matching this exact TypeScript shape:
{
  "title": "Concise, clear ${isStudy ? "questionnaire" : "form"} title",
  "description": "${descriptionGuide}",
  "questions": [
    {
      "text": "Clear, concise question",
      "type": "SHORT_TEXT | LONG_TEXT | SINGLE_CHOICE | MULTIPLE_CHOICE | DROPDOWN | LINEAR_SCALE | YES_NO | DATE | NUMBER",
      "required": true,
      "options": ["Option A", "Option B"],
      "scaleMin": 1,
      "scaleMax": 5,
      "scaleMinLabel": "Lowest",
      "scaleMaxLabel": "Highest",
      "showIf": { "questionIndex": 0, "operator": "EQUALS", "value": "Option A" }
    }
  ]
}

Strict Rules:
1. "type" MUST be one of: ${FORM_AI_QUESTION_TYPES.join(", ")}.
2. Choose diverse, natural question types matched to each item (e.g. NUMBER for counts/quantity/age, YES_NO for binary questions, SINGLE_CHOICE/DROPDOWN for mutually exclusive choices, MULTIPLE_CHOICE for multi-select checkboxes, LINEAR_SCALE for ratings/satisfaction, DATE for schedules/dates, SHORT_TEXT/LONG_TEXT for names/notes/open answers).
3. For SINGLE_CHOICE, MULTIPLE_CHOICE, and DROPDOWN: include 2 to 7 concise, mutually exclusive "options" strings.
4. For YES_NO: ${
    input.language === "English"
      ? `set "options": ["Yes", "No"].`
      : input.bilingual
        ? `set "options" to bilingual Yes/No pairs (e.g. localized Yes followed by " (Yes)", localized No followed by " (No)").`
        : `set "options" to natural ${input.language} equivalents of Yes and No.`
  }
5. For LINEAR_SCALE: set "scaleMin" (default 1), "scaleMax" (5 or 7 or 10), "scaleMinLabel", and "scaleMaxLabel", with "options": [].
6. For SHORT_TEXT, LONG_TEXT, NUMBER, and DATE: set "options": [].
7. ${
    input.language === "English"
      ? `Write all title, description, question stems, options, and scale labels in English.`
      : input.bilingual
        ? `Write all title, description, question stems, options, and scale labels bilingually with natural ${input.language} first followed by its concise English translation in parentheses, e.g. "Local phrase (English translation)". Use standard script (Ge'ez for Amharic and Tigrinya, Qubee for Afaan Oromo, standard Latin orthography for Somali) and ${wordingGuide}.`
        : `Write all title, description, question stems, options, and scale labels in natural ${input.language}. Use standard script (Ge'ez for Amharic and Tigrinya, Qubee for Afaan Oromo, standard Latin orthography for Somali) and ${wordingGuide}.`
  }
8. Optional "showIf" skip logic: Omit "showIf" on standalone questions. Add "showIf" ONLY when a follow-up question genuinely depends on a previous question's answer (e.g. "If yes, specify...", "If other, explain...", pickup point when transport = Yes). Use a 0-based "questionIndex" strictly smaller than the current question's index, an "operator" from EQUALS, NOT_EQUALS, CONTAINS, GREATER_THAN, LESS_THAN_OR_EQUAL, and for YES_NO / SINGLE_CHOICE / MULTIPLE_CHOICE / DROPDOWN an exact matching option string as "value" (for YES_NO always use "Yes" or "No").`;

  const lines: string[] = [
    `Generate a ${input.questionCount}-question ${isStudy ? "research study questionnaire" : "form"}.`,
    `Language: ${input.language}${input.bilingual ? " (bilingual: include English translation in parentheses)" : ""}.`,
  ];

  if (input.prompt) {
    lines.push("", `User prompt:\n${input.prompt}`);
  }

  if (isStudy && input.literature.length > 0) {
    lines.push("", "Reference literature selected by the user:");
    input.literature.forEach((paper, idx) => {
      const metaParts = [
        paper.source || null,
        paper.year ? String(paper.year) : null,
        paper.authorsOrSponsor || null,
      ].filter(Boolean);
      lines.push(`\n[${idx + 1}] ${paper.title}`);
      if (metaParts.length > 0) lines.push(`Metadata: ${metaParts.join(" · ")}`);
      if (paper.conditions?.length) lines.push(`Conditions: ${paper.conditions.join(", ")}`);
      if (paper.interventions?.length) lines.push(`Interventions: ${paper.interventions.join(", ")}`);
      if (paper.abstract) lines.push(`Abstract: ${paper.abstract}`);
    });
    lines.push(
      "",
      "Ground the questionnaire constructs, risk factors, outcomes, eligibility criteria, or measures directly in the selected literature above while keeping items understandable to survey respondents."
    );
  }

  return {
    systemPrompt,
    userPrompt: lines.join("\n"),
  };
}

function extractJsonObjectText(raw: string): string {
  const trimmed = raw.trim();
  // Strip markdown code block fences if present
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new FormAiValidationError("AI response did not contain structured form JSON.", 502);
  }
  return candidate.slice(firstBrace, lastBrace + 1);
}

export function parseAndSanitizeGeneratedForm(
  rawAiText: string,
  fallbackTitle = "AI Generated Form"
): GeneratedFormPayload {
  const jsonText = extractJsonObjectText(rawAiText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new FormAiValidationError("Failed to parse generated questionnaire JSON. Please try again.", 502);
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.questions)) {
    throw new FormAiValidationError("Generated output is missing a valid questions list.", 502);
  }

  const title =
    typeof parsed.title === "string" && parsed.title.trim()
      ? parsed.title.trim().slice(0, 160)
      : fallbackTitle.slice(0, 160);

  const description =
    typeof parsed.description === "string" ? parsed.description.trim().slice(0, 600) : "";

  const questions: GeneratedFormQuestion[] = [];

  for (const rawQ of parsed.questions.slice(0, 25)) {
    if (!isRecord(rawQ) || typeof rawQ.text !== "string" || !rawQ.text.trim()) {
      continue;
    }

    const rawType = typeof rawQ.type === "string" ? rawQ.type.trim().toUpperCase() : "SHORT_TEXT";
    const type: FormAiQuestionType = VALID_TYPE_SET.has(rawType)
      ? (rawType as FormAiQuestionType)
      : "SHORT_TEXT";

    const required = typeof rawQ.required === "boolean" ? rawQ.required : true;

    let options: string[] = Array.isArray(rawQ.options)
      ? rawQ.options
          .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
          .map((o) => o.trim().slice(0, 160))
          .slice(0, 12)
      : [];

    if (CHOICE_TYPES.has(type)) {
      if (options.length === 0) options = ["Option 1", "Option 2"];
      else if (options.length === 1) options = [options[0], "Other"];
    } else if (type === "YES_NO") {
      options = ["Yes", "No"];
    } else {
      options = [];
    }

    let scaleMin: number | undefined;
    let scaleMax: number | undefined;
    let scaleMinLabel: string | undefined;
    let scaleMaxLabel: string | undefined;

    if (type === "LINEAR_SCALE") {
      const minNum = typeof rawQ.scaleMin === "number" && Number.isFinite(rawQ.scaleMin)
        ? Math.max(0, Math.min(1, Math.round(rawQ.scaleMin)))
        : 1;
      const maxNum = typeof rawQ.scaleMax === "number" && Number.isFinite(rawQ.scaleMax)
        ? Math.max(minNum + 2, Math.min(10, Math.round(rawQ.scaleMax)))
        : 5;
      scaleMin = minNum;
      scaleMax = maxNum;
      scaleMinLabel =
        typeof rawQ.scaleMinLabel === "string" && rawQ.scaleMinLabel.trim()
          ? rawQ.scaleMinLabel.trim().slice(0, 60)
          : "Strongly Disagree";
      scaleMaxLabel =
        typeof rawQ.scaleMaxLabel === "string" && rawQ.scaleMaxLabel.trim()
          ? rawQ.scaleMaxLabel.trim().slice(0, 60)
          : "Strongly Agree";
    }

    const currentIndex = questions.length;
    let showIf: FormSkipRule | undefined;
    const normalizedRule = normalizeFormSkipRule(rawQ.showIf, currentIndex);
    if (normalizedRule) {
      const parent = questions[normalizedRule.dependsOnOrder];
      if (parent && (CHOICE_TYPES.has(parent.type) || parent.type === "YES_NO")) {
        if (normalizedRule.operator === "EQUALS" || normalizedRule.operator === "NOT_EQUALS") {
          const exact = parent.options.find(
            (opt) => opt.toLowerCase() === normalizedRule.value.toLowerCase()
          );
          if (exact) {
            showIf = { ...normalizedRule, value: exact };
          }
        } else if (normalizedRule.operator === "CONTAINS") {
          showIf = normalizedRule;
        }
      } else if (parent) {
        showIf = normalizedRule;
      }
    }

    questions.push({
      text: rawQ.text.trim().slice(0, 400),
      type,
      required,
      options,
      ...(type === "LINEAR_SCALE"
        ? { scaleMin, scaleMax, scaleMinLabel, scaleMaxLabel }
        : {}),
      ...(showIf ? { showIf } : {}),
    });
  }

  if (questions.length === 0) {
    throw new FormAiValidationError("AI did not return any usable questions. Try rephrasing your prompt.", 502);
  }

  return {
    title,
    description,
    questions,
  };
}
