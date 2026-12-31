import { checkRateLimit } from "@/lib/rateLimit";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeStudyStatistics } from "@/lib/ai/data-analysis";
import { formatStudyContext } from "@/lib/ai/context";
import { MEDICAL_RESEARCH_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { ChatMessage } from "@/lib/ai/gemini";
import { executeAIChat } from "@/lib/ai/execution";
import { FEATURES } from "@/lib/config/features";
import { getAIModel } from "@/lib/ai/models";
import {
  getAIModelEnvironmentVariables,
  isAIModelConfigured,
} from "@/lib/ai/providers";
import {
  AIRouterExhaustedError,
  generateAIResponse,
  type AIRouterMessage,
  type AIRouterTaskType,
} from "@/lib/ai/aiService";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

export const dynamic = "force-dynamic";

const VALID_TASK_TYPES = new Set<AIRouterTaskType>(["general", "fast", "vision"]);

export async function POST(request: Request) {
  try {
    const rateCheck = checkRateLimit(request, "CHAT");
    if (!rateCheck.allowed) return rateCheck.response;

    if (!FEATURES.AI_EXTERNAL_ENABLED) {
      return NextResponse.json(
        {
          error:
            "External AI analysis is disabled by default to protect participant health data under Ethiopian Personal Data Protection Proclamation 1321/2024. Enable AI_EXTERNAL_ENABLED in server environment to allow transmission.",
          code: "AI_EXTERNAL_DISABLED",
        },
        { status: 403 }
      );
    }
    // 1. Authenticate user
    const session = await getSession();
    if (!session || !session.userId) {
      return NextResponse.json(
        { error: "Authentication required to access the AI Research Assistant." },
        { status: 401 }
      );
    }

    // 2. Parse request body
    const body = await request.json().catch(() => ({}));

    // Multi-provider router mode: { messages, taskType?, maxTokens? }
    if (body && typeof body === "object" && "messages" in body) {
      const { messages, taskType = "general", maxTokens } = body as {
        messages?: unknown;
        taskType?: unknown;
        maxTokens?: unknown;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        return NextResponse.json(
          { error: "messages must be a non-empty array." },
          { status: 400 }
        );
      }

      const normalizedTaskType: AIRouterTaskType =
        typeof taskType === "string" && VALID_TASK_TYPES.has(taskType as AIRouterTaskType)
          ? (taskType as AIRouterTaskType)
          : "general";

      const normalizedMessages: AIRouterMessage[] = messages
        .slice(-20)
        .filter(
          (item): item is AIRouterMessage =>
            typeof item === "object" &&
            item !== null &&
            "role" in item &&
            (item.role === "system" || item.role === "user" || item.role === "assistant") &&
            "content" in item &&
            (typeof item.content === "string" || Array.isArray(item.content))
        );

      if (normalizedMessages.length === 0) {
        return NextResponse.json(
          { error: "messages must contain at least one valid message with role and content." },
          { status: 400 }
        );
      }

      const result = await generateAIResponse({
        messages: normalizedMessages,
        taskType: normalizedTaskType,
        maxTokens: typeof maxTokens === "number" ? maxTokens : undefined,
      });

      return NextResponse.json({
        reply: result.reply,
        provider: result.provider,
        modelUsed: result.modelUsed,
      });
    }

    const { studyId, message, history = [], model } = body as {
      studyId?: string;
      message?: string;
      history?: ChatMessage[];
      model?: string;
    };

    if (!studyId || typeof studyId !== "string") {
      return NextResponse.json({ error: "A valid studyId is required." }, { status: 400 });
    }

    if (!message || typeof message !== "string" || !message.trim()) {
      return NextResponse.json({ error: "A message is required." }, { status: 400 });
    }

    const modelInfo = getAIModel(model);
    if (!modelInfo) {
      return NextResponse.json({ error: "The selected AI model is not available." }, { status: 400 });
    }
    if (!isAIModelConfigured(modelInfo.id)) {
      const environmentVariables = getAIModelEnvironmentVariables(modelInfo.id);
      const keyNames =
        environmentVariables.length > 1
          ? `one or more of ${environmentVariables.join(", ")}`
          : environmentVariables[0];
      return NextResponse.json(
        { error: `${modelInfo.provider} is not configured. Add ${keyNames} to the server environment.` },
        { status: 503 }
      );
    }

    // 3. Fetch study with questions and responses
    const study = await prisma.study.findFirst({
      where: { id: studyId, ...NON_FORM_STUDY_WHERE },
      include: {
        questions: {
          include: { options: true, rows: true },
          orderBy: { order: "asc" },
        },
        responses: {
          include: { answers: true },
          orderBy: { submittedAt: "asc" },
        },
      },
    });

    if (!study) {
      return NextResponse.json({ error: "Study not found." }, { status: 404 });
    }

    // 4. Enforce strict researcher authorization
    const currentUser = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { role: true },
    });

    if (study.researcherId !== session.userId && currentUser?.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Access denied. You can only analyze studies that you own." },
        { status: 403 }
      );
    }

    if (study.responses.length === 0) {
      return NextResponse.json(
        {
          error: "No participant responses have been recorded yet. The research assistant requires study data.",
        },
        { status: 400 }
      );
    }

    // 5. Compute deterministic summary and format context
    const summary = computeStudyStatistics(study);
    const contextText = formatStudyContext(summary);

    // Dynamic system prompt combining general medical research rules + specific study dataset
    const studySystemPrompt = `${MEDICAL_RESEARCH_SYSTEM_PROMPT}

=======================================================
CURRENT AUTHORIZED STUDY DATASET (STRICT GROUNDING CONTEXT):
${contextText}
=======================================================
Always ground your answers in the numbers and distributions above. If the user asks about a variable, relationship, or subgroup not collected in the data, state clearly: "The available dataset is insufficient to determine this."
`;

    // 6. Sanitize and cap conversation history (last 10 messages)
    const sanitizedHistory: ChatMessage[] = Array.isArray(history)
      ? history.slice(-10).map((h) => ({
          role: h.role === "assistant" || h.role === "model" ? "model" : "user",
          content: String(h.content || "").slice(0, 3000),
        }))
      : [];

    // Append current user message
    sanitizedHistory.push({
      role: "user",
      content: message.trim().slice(0, 2000),
    });

    // 7. Invoke the selected AI provider
    const aiResult = await executeAIChat({
      modelId: modelInfo.id,
      systemPrompt: studySystemPrompt,
      messages: sanitizedHistory,
      temperature: 0.25,
    });

    return NextResponse.json({
      success: true,
      reply: aiResult.content,
      provider: modelInfo.providerId,
      modelUsed: aiResult.modelUsed,
      timestamp: new Date().toISOString(),
    });
  } catch (err: unknown) {
    console.error("AI Chat API Error:", err);
    if (err instanceof AIRouterExhaustedError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    const status =
      typeof err === "object" && err !== null && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    const message =
      err instanceof Error && err.message
        ? err.message
        : "An error occurred in the AI Research Assistant.";
    const code =
      typeof err === "object" && err !== null && "code" in err && typeof err.code === "string"
        ? err.code
        : "INTERNAL_ERROR";

    return NextResponse.json({ error: message, code }, { status });
  }
}
