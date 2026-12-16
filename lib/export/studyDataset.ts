import { prisma } from "@/lib/prisma";
import { deidentifyDataset } from "@/lib/export/deidentify";
import {
  MAX_RESEARCH_EXPORT_RESPONSES,
  ResearchDatasetExportError,
  type ProjectDatasetQuestion,
  type ProjectDatasetColumn,
  type StudyDataset,
} from "@/lib/projects/projectDatasetExport";

interface StudyExportResponse {
  id: string;
  respondentCode: string;
  submittedAt: Date;
  answers: Array<{
    questionId: string;
    textValue: string | null;
    numberValue: number | null;
  }>;
}

interface StudyExportData {
  id: string;
  title: string;
  objective: string | null;
  questions: ProjectDatasetQuestion[];
  responses: StudyExportResponse[];
}

function answerValue(
  answer: StudyExportResponse["answers"][number]
): string | number | null {
  if (answer.numberValue !== null) return answer.numberValue;
  if (!answer.textValue) return null;

  try {
    const parsed: unknown = JSON.parse(answer.textValue);
    return Array.isArray(parsed) ? parsed.join("; ") : answer.textValue;
  } catch {
    return answer.textValue;
  }
}

function questionDataType(
  question: ProjectDatasetQuestion
): ProjectDatasetColumn["type"] {
  if (
    question.type === "SINGLE_CHOICE" ||
    question.type === "DROPDOWN" ||
    question.type === "YES_NO" ||
    /\bage\b|how old|year of birth/i.test(question.text)
  ) {
    return "categorical";
  }
  if (question.type === "NUMBER" || question.type === "LINEAR_SCALE") {
    return "number";
  }
  if (question.type === "DATE") return "date";
  return "string";
}

export function createStudyAnalysisDataset(
  study: Pick<StudyExportData, "id" | "title" | "objective">,
  questions: ProjectDatasetQuestion[],
  responses: StudyExportResponse[]
): StudyDataset {
  const normalizedResponses = responses.map((response) => {
    const answers: Record<string, string | number | null> = {};
    for (const answer of response.answers) {
      answers[answer.questionId] = answerValue(answer);
    }
    return {
      id: response.id,
      respondentCode: response.respondentCode,
      submittedAt: response.submittedAt,
      answers,
    };
  });
  const analysisQuestions = questions.map((question) => {
    if (
      !["SINGLE_CHOICE", "DROPDOWN", "YES_NO"].includes(question.type)
    ) {
      return question;
    }

    const frequencies = new Map<string, number>();
    for (const response of normalizedResponses) {
      const value = response.answers[question.id];
      if (value !== null && value !== undefined && String(value).trim()) {
        const key = String(value).trim();
        frequencies.set(key, (frequencies.get(key) ?? 0) + 1);
      }
    }
    return {
      ...question,
      options: question.options.filter(
        (option) =>
          (frequencies.get(option.value) ?? frequencies.get(option.text) ?? 0) >= 5
      ),
    };
  });

  const deidentified = deidentifyDataset({
    study,
    questions: analysisQuestions.map((question, index) => ({
      id: question.id,
      text: `Q${index + 1}: ${question.text}`,
      type: question.type,
      options: question.options,
      rows: question.rows,
    })),
    responses: normalizedResponses,
    options: { minCellSize: 5, generalizeGeography: true, bandAges: true },
  });

  const columns: ProjectDatasetColumn[] = [
    {
      originalName: deidentified.headers[0],
      label: deidentified.headers[0],
      type: "string",
    },
    {
      originalName: deidentified.headers[1],
      label: deidentified.headers[1],
      type: "datetime",
    },
    ...analysisQuestions.map((question, index) => ({
      originalName: deidentified.headers[index + 2],
      label: question.text,
      type: questionDataType(question),
      question,
    })),
  ];

  const rows = deidentified.rows.map((row) =>
    deidentified.headers.map((header) => row[header] ?? null)
  );

  return {
    study: { id: study.id, title: study.title },
    title: study.title,
    columns,
    rows,
    responseCount: responses.length,
  };
}

export async function loadStudyAnalysisDataset(
  studyId: string
): Promise<StudyDataset> {
  const study = await prisma.study.findUnique({
    where: { id: studyId },
    select: {
      id: true,
      title: true,
      objective: true,
      questions: {
        select: {
          id: true,
          text: true,
          order: true,
          type: true,
          scaleMin: true,
          scaleMinLabel: true,
          scaleMax: true,
          scaleMaxLabel: true,
          options: {
            select: { text: true, value: true, order: true },
            orderBy: { order: "asc" },
          },
          rows: {
            select: { text: true, value: true, order: true },
            orderBy: { order: "asc" },
          },
        },
        orderBy: { order: "asc" },
      },
      responses: {
        select: {
          id: true,
          respondentCode: true,
          submittedAt: true,
          answers: {
            select: { questionId: true, textValue: true, numberValue: true },
          },
        },
        orderBy: { submittedAt: "asc" },
        take: MAX_RESEARCH_EXPORT_RESPONSES + 1,
      },
    },
  });
  if (!study) {
    throw new ResearchDatasetExportError("Study not found.", 404);
  }
  if (study.responses.length > MAX_RESEARCH_EXPORT_RESPONSES) {
    throw new ResearchDatasetExportError(
      `This export is limited to ${MAX_RESEARCH_EXPORT_RESPONSES.toLocaleString()} responses.`,
      413
    );
  }

  const questions: ProjectDatasetQuestion[] = study.questions.map(
    (question) => ({
      ...question,
      studyId: study.id,
      studyTitle: study.title,
    })
  );

  return createStudyAnalysisDataset(study, questions, study.responses);
}

export function studyExportSlug(title: string): string {
  const normalized = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "tinat-study";
}
