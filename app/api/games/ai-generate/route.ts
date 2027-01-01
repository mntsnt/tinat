import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { FEATURES } from "@/lib/config/features";
import { jsonError } from "@/lib/validation";
import { AIRouterExhaustedError } from "@/lib/ai/aiService";
import {
  ALLOWED_QUIZ_UPLOAD_MIMES,
  GAME_DIFFICULTIES,
  generateCustomGamePack,
  MAX_SOURCE_FILE_BYTES,
  MIN_SOURCE_CONTENT_CHARS,
  sanitizeSourceContent,
  SUPPORTED_GAME_LANGUAGES,
  type GameDifficulty,
  type SupportedGameLanguage,
} from "@/lib/games/core";

export const dynamic = "force-dynamic";

function normalizeLanguage(raw: unknown): SupportedGameLanguage {
  return typeof raw === "string" &&
    SUPPORTED_GAME_LANGUAGES.includes(raw as SupportedGameLanguage)
    ? (raw as SupportedGameLanguage)
    : "English";
}

function normalizeDifficulty(raw: unknown): GameDifficulty {
  return typeof raw === "string" &&
    GAME_DIFFICULTIES.includes(raw as GameDifficulty)
    ? (raw as GameDifficulty)
    : "mixed";
}

function normalizeCount(raw: unknown): number {
  const num = typeof raw === "string" ? Number(raw) : raw;
  return typeof num === "number" && Number.isFinite(num)
    ? Math.min(Math.max(Math.round(num), 4), 12)
    : 8;
}

export async function POST(request: Request) {
  const rateCheck = checkRateLimit(request, "CHAT");
  if (!rateCheck.allowed) return rateCheck.response;

  if (!FEATURES.AI_EXTERNAL_ENABLED) {
    return jsonError("AI generation is disabled in this environment.", 403);
  }

  const session = await getSession();
  if (!session?.userId) {
    return jsonError("Authentication required.", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true },
  });
  if (!user || (user.role !== "RESEARCHER" && user.role !== "ADMIN")) {
    return jsonError("Researcher access required.", 403);
  }

  let topic = "";
  let sourceContent = "";
  let language: SupportedGameLanguage = "English";
  let difficulty: GameDifficulty = "mixed";
  let questionCount = 8;
  let attachment:
    | { mimeType: string; base64Data: string; fileName: string }
    | undefined;

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData().catch(() => null);
    if (!formData) return jsonError("Invalid multipart upload.", 400);

    topic = String(formData.get("topic") ?? "").trim();
    sourceContent = sanitizeSourceContent(String(formData.get("sourceContent") ?? ""));
    language = normalizeLanguage(formData.get("language"));
    difficulty = normalizeDifficulty(formData.get("difficulty"));
    questionCount = normalizeCount(formData.get("questionCount"));

    const uploaded = formData.get("file");
    if (uploaded instanceof File && uploaded.size > 0) {
      if (uploaded.size > MAX_SOURCE_FILE_BYTES) {
        return jsonError("File must be 4 MB or smaller.", 400);
      }
      const mimeType = uploaded.type || "";
      if (!ALLOWED_QUIZ_UPLOAD_MIMES.has(mimeType)) {
        return jsonError(
          "Upload a PDF, PNG, JPG, or WebP file (or paste .txt/.md content directly).",
          400
        );
      }
      const buffer = Buffer.from(await uploaded.arrayBuffer());
      attachment = {
        mimeType,
        base64Data: buffer.toString("base64"),
        fileName: uploaded.name || "document",
      };
    }
  } else {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("Invalid request body.", 400);
    }
    const payload = body as Record<string, unknown>;
    topic = typeof payload.topic === "string" ? payload.topic.trim() : "";
    sourceContent =
      typeof payload.sourceContent === "string"
        ? sanitizeSourceContent(payload.sourceContent)
        : "";
    language = normalizeLanguage(payload.language);
    difficulty = normalizeDifficulty(payload.difficulty);
    questionCount = normalizeCount(payload.questionCount);
  }

  const hasTopic = topic.length >= 3;
  const hasContent = sourceContent.length >= MIN_SOURCE_CONTENT_CHARS;
  const hasFile = Boolean(attachment);

  if (!hasTopic && !hasContent && !hasFile) {
    return jsonError(
      sourceContent.length > 0
        ? `Paste at least ${MIN_SOURCE_CONTENT_CHARS} characters of content, upload a file, or enter a topic.`
        : "Enter a topic, paste lecture/study content, or upload a file.",
      400
    );
  }

  try {
    const generated = await generateCustomGamePack({
      topic: topic || undefined,
      sourceContent: sourceContent || undefined,
      difficulty,
      questionCount,
      language,
      attachment,
    });

    return NextResponse.json({
      title: generated.title,
      questions: generated.questions,
      language,
      difficulty,
      groundedInContent: hasContent || hasFile,
    });
  } catch (err) {
    console.error("[POST /api/games/ai-generate]", err);
    if (err instanceof AIRouterExhaustedError) {
      return jsonError(err.message, err.statusCode);
    }
    if (err instanceof ZodError || err instanceof SyntaxError) {
      return jsonError(
        "The AI returned an unexpected quiz format. Please try again.",
        502
      );
    }
    return jsonError(
      err instanceof Error ? err.message : "Could not generate quiz questions.",
      502
    );
  }
}
