import { prisma } from "@/lib/prisma";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

export const MAX_PROJECT_EXPORT_RESPONSES = 10_000;

export const MAX_RESEARCH_EXPORT_RESPONSES = MAX_PROJECT_EXPORT_RESPONSES;

export class ResearchDatasetExportError extends Error {
  constructor(
    message: string,
    readonly statusCode: number
  ) {
    super(message);
    this.name = "ResearchDatasetExportError";
  }
}

export class ProjectDatasetExportError extends ResearchDatasetExportError {
  constructor(message: string, statusCode: number) {
    super(message, statusCode);
    this.name = "ProjectDatasetExportError";
  }
}

export type ProjectDatasetCell = string | number | Date | null;

export interface ProjectDatasetQuestion {
  id: string;
  studyId: string;
  studyTitle: string;
  text: string;
  order: number;
  type: string;
  options: Array<{ text: string; value: string; order: number }>;
  rows: Array<{ text: string; value: string; order: number }>;
  scaleMin: number | null;
  scaleMinLabel: string | null;
  scaleMax: number | null;
  scaleMaxLabel: string | null;
}

export interface ProjectDatasetColumn {
  originalName: string;
  label: string;
  type: "string" | "number" | "date" | "datetime" | "categorical";
  question?: ProjectDatasetQuestion;
}

export interface ResearchDataset {
  title: string;
  columns: ProjectDatasetColumn[];
  rows: ProjectDatasetCell[][];
  responseCount: number;
}

export interface ProjectDataset extends ResearchDataset {
  project: {
    id: string;
    title: string;
    slug: string | null;
    driveFolderId: string | null;
  };
}

export interface StudyDataset extends ResearchDataset {
  study: {
    id: string;
    title: string;
  };
}

function questionDataType(type: string): ProjectDatasetColumn["type"] {
  if (type === "NUMBER" || type === "LINEAR_SCALE") return "number";
  if (type === "DATE") return "date";
  if (
    type === "SINGLE_CHOICE" ||
    type === "DROPDOWN" ||
    type === "YES_NO"
  ) {
    return "categorical";
  }
  return "string";
}

export async function loadProjectDataset(
  projectId: string
): Promise<ProjectDataset> {
  const project = await prisma.researchProject.findUnique({
    where: { id: projectId },
    select: { id: true, title: true, slug: true, driveFolderId: true },
  });
  if (!project) {
    throw new ProjectDatasetExportError("Project not found.", 404);
  }

  const linkedStudies = await prisma.projectLinkedStudy.findMany({
    where: { projectId, study: NON_FORM_STUDY_WHERE },
    select: {
      study: {
        select: {
          id: true,
          title: true,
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
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  if (linkedStudies.length === 0) {
    throw new ProjectDatasetExportError(
      "Link at least one data-collection study before exporting.",
      400
    );
  }

  const questions: ProjectDatasetQuestion[] = linkedStudies.flatMap(
    ({ study }) =>
      study.questions.map((question) => ({
        ...question,
        studyId: study.id,
        studyTitle: study.title,
      }))
  );
  const columns: ProjectDatasetColumn[] = [
    { originalName: "Study", label: "Data-collection study title", type: "string" },
    { originalName: "Submission #", label: "Submission number", type: "number" },
    { originalName: "Submitted At", label: "Response submission timestamp", type: "datetime" },
    ...questions.map((question) => ({
      originalName: `${question.studyTitle} - Q${question.order + 1}: ${question.text}`,
      label: question.text,
      type: questionDataType(question.type),
      question,
    })),
  ];

  const rows: ProjectDatasetCell[][] = [];
  let responseCount = 0;
  for (const { study } of linkedStudies) {
    const remaining = MAX_PROJECT_EXPORT_RESPONSES - responseCount;
    const responses = await prisma.response.findMany({
      where: { studyId: study.id },
      orderBy: { submittedAt: "asc" },
      take: remaining + 1,
      select: {
        submittedAt: true,
        answers: {
          select: { questionId: true, textValue: true, numberValue: true },
        },
      },
    });
    if (responses.length > remaining) {
      throw new ProjectDatasetExportError(
        `This export is limited to ${MAX_PROJECT_EXPORT_RESPONSES.toLocaleString()} responses.`,
        413
      );
    }

    for (const [index, response] of responses.entries()) {
      const answerByQuestionId = new Map(
        response.answers.map((answer) => [
          answer.questionId,
          answer.numberValue !== null
            ? answer.numberValue
            : answer.textValue,
        ])
      );
      rows.push([
        study.title,
        index + 1,
        response.submittedAt,
        ...questions.map((question) =>
          question.studyId === study.id
            ? answerByQuestionId.get(question.id) ?? null
            : null
        ),
      ]);
    }
    responseCount += responses.length;
  }

  return { project, title: project.title, columns, rows, responseCount };
}

export function toGoogleSheetRows(dataset: ProjectDataset): string[][] {
  const formatCell = (value: ProjectDatasetCell): string => {
    if (value === null) return "";
    return value instanceof Date ? value.toISOString() : String(value);
  };

  return [
    dataset.columns.map((column) => column.originalName),
    ...dataset.rows.map((row) => row.map(formatCell)),
  ];
}
