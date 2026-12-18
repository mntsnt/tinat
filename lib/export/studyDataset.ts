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

export interface StudyOperationalizedScore {
  name: string;
  sourceQuestionIds: string[];
  method: "sum" | "mean";
  reverseQuestionIds: string[];
}

export interface StudyAnalysisDatasetOptions {
  includedResponseIds?: string[];
  operationalizedScores?: StudyOperationalizedScore[];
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
  responses: StudyExportResponse[],
  options: Pick<StudyAnalysisDatasetOptions, "operationalizedScores"> = {}
): StudyDataset {
  const operationalizedScores = options.operationalizedScores || [];
  if (operationalizedScores.length > 50) {
    throw new ResearchDatasetExportError(
      "An export can include at most 50 operationalized variables.",
      400
    );
  }

  const questionById = new Map(questions.map((question) => [question.id, question]));
  const derivedQuestions = operationalizedScores.map((score, index) => {
    const name = score.name.trim();
    const sourceIds = [...new Set(score.sourceQuestionIds)];
    if (
      !name ||
      name.length > 80 ||
      sourceIds.length < 2 ||
      sourceIds.length !== score.sourceQuestionIds.length ||
      !["sum", "mean"].includes(score.method)
    ) {
      throw new ResearchDatasetExportError(
        "An operationalized score has an invalid name, method, or set of source questions.",
        400
      );
    }

    const sourceQuestions = sourceIds.map((id) => questionById.get(id));
    if (
      sourceQuestions.some(
        (question) =>
          !question ||
          (question.type !== "NUMBER" && question.type !== "LINEAR_SCALE")
      )
    ) {
      throw new ResearchDatasetExportError(
        "Operationalized scores can only use numeric or linear-scale questions from this study.",
        400
      );
    }
    if (
      sourceQuestions.some(
        (question) =>
          question !== undefined &&
          /\bage\b|how old|year of birth/i.test(question.text)
      )
    ) {
      throw new ResearchDatasetExportError(
        "Age questions cannot be used to create exported scores because exports apply age banding.",
        400
      );
    }

    const reverseIds = [...new Set(score.reverseQuestionIds)];
    if (
      reverseIds.length !== score.reverseQuestionIds.length ||
      reverseIds.some(
        (id) =>
          !sourceIds.includes(id) ||
          questionById.get(id)?.type !== "LINEAR_SCALE"
      )
    ) {
      throw new ResearchDatasetExportError(
        "Only selected linear-scale items can be reverse-coded.",
        400
      );
    }

    return {
      id: `operationalized_${index + 1}`,
      studyId: study.id,
      studyTitle: study.title,
      text: name,
      order: questions.length + index,
      type: "NUMBER",
      options: [],
      rows: [],
      scaleMin: null,
      scaleMinLabel: null,
      scaleMax: null,
      scaleMaxLabel: null,
      sourceQuestionIds: sourceIds,
      reverseQuestionIds: reverseIds,
      method: score.method,
    };
  });

  const normalizedResponses = responses.map((response) => {
    const answers: Record<string, string | number | null> = {};
    for (const answer of response.answers) {
      answers[answer.questionId] = answerValue(answer);
    }

    for (const [index, score] of operationalizedScores.entries()) {
      const derivedQuestion = derivedQuestions[index];
      const values = derivedQuestion.sourceQuestionIds.map((questionId) => {
        const rawValue = answers[questionId];
        const numericValue =
          typeof rawValue === "number"
            ? rawValue
            : typeof rawValue === "string" && rawValue.trim()
              ? Number(rawValue)
              : Number.NaN;
        if (!Number.isFinite(numericValue)) return null;
        if (!derivedQuestion.reverseQuestionIds.includes(questionId)) {
          return numericValue;
        }
        const source = questionById.get(questionId)!;
        const minimum = source.scaleMin ?? 1;
        const maximum = source.scaleMax ?? 5;
        return minimum + maximum - numericValue;
      });
      if (values.every((value): value is number => value !== null)) {
        const total = values.reduce((sum, value) => sum + value, 0);
        answers[derivedQuestion.id] =
          score.method === "mean" ? total / values.length : total;
      } else {
        answers[derivedQuestion.id] = null;
      }
    }

    return {
      id: response.id,
      respondentCode: response.respondentCode,
      submittedAt: response.submittedAt,
      answers,
    };
  });
  const analysisQuestions = [...questions, ...derivedQuestions].map((question) => {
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
    deidentified.headers.map((header) => {
      const value = row[header];
      return value === undefined || value === "" ? null : value;
    })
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
  studyId: string,
  options: StudyAnalysisDatasetOptions = {}
): Promise<StudyDataset> {
  if (
    options.includedResponseIds &&
    options.includedResponseIds.length > MAX_RESEARCH_EXPORT_RESPONSES
  ) {
    throw new ResearchDatasetExportError(
      `This export is limited to ${MAX_RESEARCH_EXPORT_RESPONSES.toLocaleString()} responses.`,
      413
    );
  }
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
        ...(options.includedResponseIds
          ? { where: { id: { in: options.includedResponseIds } } }
          : {}),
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

  return createStudyAnalysisDataset(study, questions, study.responses, options);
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
