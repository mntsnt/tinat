import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { FEATURES } from "@/lib/config/features";
import { jsonError } from "@/lib/validation";
import { AIRouterExhaustedError } from "@/lib/ai/aiService";
import {
  generateCustomGamePack,
  SUPPORTED_GAME_LANGUAGES,
  type SupportedGameLanguage,
} from "@/lib/games/core";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rateCheck = checkRateLimit(request, "CHAT");
  if (!rateCheck.allowed) return rateCheck.response;

  if (!FEATURES.AI_EXTERNAL_ENABLED) {
    return jsonError(
      "AI generation is disabled in this environment.",
      403
    );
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

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Invalid request body.", 400);
  }

  const { topic, questionCount = 8, language = "English" } = body as {
    topic?: unknown;
    questionCount?: unknown;
    language?: unknown;
  };

  if (typeof topic !== "string" || topic.trim().length < 3) {
    return jsonError("Enter a topic of at least 3 characters.", 400);
  }

  const normalizedLanguage: SupportedGameLanguage =
    typeof language === "string" &&
    SUPPORTED_GAME_LANGUAGES.includes(language as SupportedGameLanguage)
      ? (language as SupportedGameLanguage)
      : "English";

  const count =
    typeof questionCount === "number" && Number.isFinite(questionCount)
      ? Math.min(Math.max(Math.round(questionCount), 4), 12)
      : 8;

  try {
    const generated = await generateCustomGamePack({
      topic: topic.trim(),
      questionCount: count,
      language: normalizedLanguage,
    });

    return NextResponse.json({
      title: generated.title,
      questions: generated.questions,
      language: normalizedLanguage,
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
