import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { jsonError, validateBody } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAIModelEnvironmentVariables,
  getProviderForModel,
  isAIModelConfigured,
} from "@/lib/ai/providers";
import { MEDICAL_RESEARCH_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { computeStudyStatistics } from "@/lib/ai/data-analysis";
import { formatStudyContext } from "@/lib/ai/context";
import { getAIModel } from "@/lib/ai/models";
import {
  extractLiteratureQuery,
  formatLiteratureContext,
  shouldSearchLiterature,
} from "@/lib/ai/literatureContext";
import { runDeterministicAiStats } from "@/lib/ai/inferentialStats";
import {
  runDataQualityAudit,
  shouldRunDataQualityAudit,
} from "@/lib/ai/dataQualityAudit";
import {
  buildPlatformGuideContext,
  shouldIncludePlatformGuide,
} from "@/lib/ai/platformGuide";
import { searchUnifiedLiterature } from "@/lib/literatureSearch";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { FEATURES } from "@/lib/config/features";
import { z } from "zod";

const postMessageSchema = z.object({
  content: z.string().min(1, "Message content is required"),
  literatureMode: z.enum(["off", "auto", "on"]).optional(),
});

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;

    const { id: conversationId } = await params;

    const conversation = await prisma.aIConversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      return jsonError("Conversation not found", 404);
    }

    if (conversation.userId !== auth.user.id && auth.user.role !== "ADMIN") {
      return jsonError("Forbidden: you cannot access another user's conversation messages", 403);
    }

    const messages = await prisma.aIMessage.findMany({
      where: {
        conversationId,
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ messages });
  } catch (err: any) {
    console.error("Error fetching messages:", err);
    return jsonError("Failed to fetch messages", 500);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;

    if (!FEATURES.AI_EXTERNAL_ENABLED) {
      return jsonError(
        "External AI is disabled to protect research data. Enable AI_EXTERNAL_ENABLED only after approving external processing.",
        403
      );
    }

    const rateCheck = checkRateLimit(request, "CHAT", auth.user.id);
    if (!rateCheck.allowed) return rateCheck.response;

    const { id: conversationId } = await params;

    const conversation = await prisma.aIConversation.findUnique({
      where: { id: conversationId },
      include: {
        study: {
          include: {
            questions: { include: { options: true, rows: true } },
            responses: { include: { answers: true } },
          },
        },
      },
    });

    if (!conversation) {
      return jsonError("Conversation not found", 404);
    }

    if (conversation.userId !== auth.user.id && auth.user.role !== "ADMIN") {
      return jsonError("Forbidden: you cannot post to another user's conversation", 403);
    }

    const validation = await validateBody(postMessageSchema, request);
    if (!validation.ok) return validation.response;
    const { content, literatureMode = "auto" } = validation.data;

    const modelInfo = getAIModel(conversation.model);
    if (!modelInfo) {
      return jsonError("This conversation's AI model is no longer available. Start a new chat.", 409);
    }
    if (!isAIModelConfigured(modelInfo.id)) {
      const environmentVariables = getAIModelEnvironmentVariables(modelInfo.id);
      const keyNames =
        environmentVariables.length > 1
          ? `one or more of ${environmentVariables.join(", ")}`
          : environmentVariables[0];
      return jsonError(`${modelInfo.provider} is not configured. Add ${keyNames} to the server environment.`, 503);
    }

    // Save user message and fetch recent conversation history concurrently after validation.
    const [userMessage, historyRaw] = await Promise.all([
      prisma.aIMessage.create({
        data: { conversationId, role: "USER", content },
      }),
      prisma.aIMessage.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
      }),
    ]);

    // Build system prompt
    let systemPrompt = MEDICAL_RESEARCH_SYSTEM_PROMPT;
    const isAttachedForm = conversation.study ? isTinatFormRecord(conversation.study) : false;
    const statsResult = conversation.study
      ? runDeterministicAiStats(conversation.study, content)
      : null;
    const shouldAudit = Boolean(conversation.study) && shouldRunDataQualityAudit(content);
    const auditResult =
      conversation.study && shouldAudit
        ? runDataQualityAudit(conversation.study)
        : null;
    const shouldLoadGuide = shouldIncludePlatformGuide(content);
    const guideContext = shouldLoadGuide
      ? buildPlatformGuideContext(
          conversation.study
            ? {
                id: conversation.study.id,
                title: conversation.study.title,
                isForm: isAttachedForm,
              }
            : null
        )
      : null;

    if (guideContext) {
      systemPrompt += `\n\n=======================================================\n${guideContext}\n=======================================================`;
    }

    if (conversation.study) {
      const summary = computeStudyStatistics(conversation.study);
      const contextText = formatStudyContext(summary);
      const datasetLabel = isAttachedForm ? "FORM" : "STUDY";
      systemPrompt += `\n\n=======================================================\nCURRENT AUTHORIZED ${datasetLabel} DATASET (STRICT GROUNDING CONTEXT):\n${contextText}\n=======================================================\nAlways ground your answers in the numbers and distributions above. If the user asks about a variable, relationship, or subgroup not collected in the data, state clearly: "The available dataset is insufficient to determine this."`;
      if (statsResult) {
        systemPrompt += `\n\n=======================================================\n${statsResult.contextBlock}\n=======================================================`;
      }
      if (auditResult) {
        systemPrompt += `\n\n=======================================================\n${auditResult.contextBlock}\n=======================================================`;
      }
    }

    const priorMessages = historyRaw
      .filter((msg) => msg.id !== userMessage.id)
      .slice(0, 19)
      .reverse();

    const aiMessages = [
      ...priorMessages.map((msg) => ({
        role: msg.role.toLowerCase() as "user" | "assistant" | "system" | "tool",
        content: msg.content,
      })),
      { role: "user" as const, content },
    ];

    const provider = getProviderForModel(modelInfo.id);
    const wantsStream =
      request.headers.get("accept")?.includes("text/event-stream") ?? false;
    const willSearchLiterature = shouldSearchLiterature(content, literatureMode);
    const literatureQuery = willSearchLiterature ? extractLiteratureQuery(content) : "";

    const runLiteratureSearch = async () => {
      if (!willSearchLiterature || literatureQuery.length < 2) return null;
      try {
        const result = await searchUnifiedLiterature({
          source: "all",
          query: literatureQuery,
          limit: 8,
          page: 0,
          scholarxivApiKey: process.env.SCHOLARXIV_API_KEY,
          pubmedApiKey: process.env.PUBMED_API_KEY,
        });
        const papers = result.papers.slice(0, 8);
        const sourceBreakdown = [
          result.sourceStatuses.pubmed?.ok && result.sourceStatuses.pubmed.count > 0
            ? `PubMed ${result.sourceStatuses.pubmed.count}`
            : null,
          result.sourceStatuses.scholarxiv?.ok && result.sourceStatuses.scholarxiv.count > 0
            ? `ScholarXiv ${result.sourceStatuses.scholarxiv.count}`
            : null,
          result.sourceStatuses.clinicaltrials?.ok && result.sourceStatuses.clinicaltrials.count > 0
            ? `ClinicalTrials.gov ${result.sourceStatuses.clinicaltrials.count}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return { papers, sourceBreakdown };
      } catch (err) {
        console.error("[Tinat AI] literature search failed:", err);
        return { papers: [], sourceBreakdown: "" };
      }
    };

    if (wantsStream && provider.chatStream) {
      const encoder = new TextEncoder();
      const formatEvent = (event: string, data: unknown) =>
        encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      const stream = new ReadableStream({
        async start(controller) {
          controller.enqueue(formatEvent("meta", { userMessage }));

          // Emit real, authentic backend progress steps
          controller.enqueue(
            formatEvent("step", {
              id: "history",
              kind: "history",
              label:
                priorMessages.length > 0
                  ? `Reviewed ${priorMessages.length} prior ${priorMessages.length === 1 ? "message" : "messages"}`
                  : "Started new research context",
              status: "done",
            })
          );

          if (guideContext) {
            controller.enqueue(
              formatEvent("step", {
                id: "guide",
                kind: "guide",
                label: "Looked up Tinat platform guide",
                detail: "Verified links & instructions",
                status: "done",
              })
            );
          }

          if (conversation.study) {
            controller.enqueue(
              formatEvent("step", {
                id: "study",
                kind: "study",
                label: isAttachedForm ? "Loaded attached form" : "Loaded attached study",
                detail: `${conversation.study.title} · ${conversation.study.questions.length} questions · ${conversation.study.responses.length} responses`,
                status: "done",
              })
            );
            controller.enqueue(
              formatEvent("step", {
                id: "stats",
                kind: "stats",
                label: isAttachedForm
                  ? "Prepared form response summary"
                  : "Prepared descriptive statistics",
                detail: isAttachedForm ? "Grounded form data" : "Grounded study context",
                status: "done",
              })
            );
            if (statsResult) {
              controller.enqueue(
                formatEvent("step", {
                  id: "inferential",
                  kind: "stats",
                  label: `Computed ${statsResult.totalTestsRun} inferential ${statsResult.totalTestsRun === 1 ? "test" : "tests"}`,
                  detail: statsResult.testFamilies.join(" · "),
                  status: "done",
                })
              );
            }
            if (auditResult) {
              controller.enqueue(
                formatEvent("step", {
                  id: "audit",
                  kind: "audit",
                  label:
                    auditResult.flagCount > 0
                      ? `Audited data quality & bias (${auditResult.flagCount} ${auditResult.flagCount === 1 ? "flag" : "flags"})`
                      : "Audited data quality & bias (clean)",
                  detail: "Missingness, wording, skew & skip logic",
                  status: "done",
                })
              );
            }
          }

          let activeSystemPrompt = systemPrompt;
          if (willSearchLiterature && literatureQuery.length >= 2) {
            controller.enqueue(
              formatEvent("step", {
                id: "literature",
                kind: "literature",
                label: `Searching PubMed, ScholarXiv & ClinicalTrials.gov`,
                detail: `"${literatureQuery}"`,
                status: "running",
              })
            );

            const litResult = await runLiteratureSearch();
            const papers = litResult?.papers ?? [];
            const links = papers
              .filter((p) => Boolean(p.paperUrl || p.url))
              .map((p) => ({
                title: p.title,
                source:
                  p.source === "clinicaltrials"
                    ? "ClinicalTrials.gov"
                    : p.source === "pubmed"
                      ? "PubMed"
                      : "ScholarXiv",
                year: p.year ?? (p.publishedAt ? new Date(p.publishedAt).getUTCFullYear() : null),
                url: p.paperUrl || p.url || "",
              }));

            controller.enqueue(
              formatEvent("step", {
                id: "literature",
                kind: "literature",
                label:
                  papers.length > 0
                    ? `Found ${papers.length} ${papers.length === 1 ? "paper" : "papers"} for "${literatureQuery}"`
                    : `No live papers found for "${literatureQuery}"`,
                detail: litResult?.sourceBreakdown || (papers.length === 0 ? "Proceeding without external citations" : undefined),
                status: "done",
                links,
              })
            );

            if (papers.length > 0) {
              activeSystemPrompt += `\n\n=======================================================\n${formatLiteratureContext(literatureQuery, papers)}\n=======================================================`;
            }
          }

          controller.enqueue(
            formatEvent("step", {
              id: "generate",
              kind: "generate",
              label: `Thinking with ${modelInfo.name}`,
              status: "running",
            })
          );

          let fullContent = "";
          let modelUsed = modelInfo.modelCode;
          let tokensUsed = 0;

          try {
            for await (const chunk of provider.chatStream!(aiMessages, {
              model: modelInfo.modelCode,
              systemPrompt: activeSystemPrompt,
            })) {
              if (chunk.modelUsed) modelUsed = chunk.modelUsed;
              if (typeof chunk.tokensUsed === "number") tokensUsed = chunk.tokensUsed;
              if (chunk.delta) {
                fullContent += chunk.delta;
                controller.enqueue(formatEvent("delta", { text: chunk.delta }));
              }
            }

            controller.enqueue(
              formatEvent("step", {
                id: "generate",
                kind: "generate",
                label: `Answered with ${modelInfo.name}`,
                status: "done",
              })
            );

            if (!fullContent.trim()) {
              throw new Error("Empty response from AI model.");
            }

            const [assistantMessage] = await Promise.all([
              prisma.aIMessage.create({
                data: {
                  conversationId,
                  role: "ASSISTANT",
                  content: fullContent,
                },
              }),
              prisma.aIUsage.create({
                data: {
                  conversationId,
                  userId: auth.user.id,
                  provider: modelInfo.providerId,
                  model: modelUsed,
                  totalTokens: tokensUsed,
                },
              }),
              prisma.aIConversation.update({
                where: { id: conversationId },
                data: { updatedAt: new Date() },
              }),
            ]);

            controller.enqueue(
              formatEvent("done", {
                message: assistantMessage,
                userMessage,
                modelUsed,
              })
            );
          } catch (streamErr: any) {
            console.error("Error streaming AI message:", streamErr);
            const message =
              typeof streamErr?.statusCode === "number" &&
              typeof streamErr?.code === "string" &&
              (streamErr.code.startsWith("GROQ_") ||
                streamErr.code.startsWith("OPENROUTER_")) &&
              typeof streamErr?.message === "string"
                ? streamErr.message
                : "Failed to generate response";
            controller.enqueue(formatEvent("error", { error: message }));
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    // Standard JSON fallback for non-streaming clients
    const litFallback = await runLiteratureSearch();
    const nonStreamSystemPrompt =
      litFallback && litFallback.papers.length > 0
        ? `${systemPrompt}\n\n=======================================================\n${formatLiteratureContext(literatureQuery, litFallback.papers)}\n=======================================================`
        : systemPrompt;

    const aiResponse = await provider.chat(aiMessages, {
      model: modelInfo.modelCode,
      systemPrompt: nonStreamSystemPrompt,
    });

    const [assistantMessage] = await Promise.all([
      prisma.aIMessage.create({
        data: {
          conversationId,
          role: "ASSISTANT",
          content: aiResponse.content,
        },
      }),
      prisma.aIUsage.create({
        data: {
          conversationId,
          userId: auth.user.id,
          provider: modelInfo.providerId,
          model: aiResponse.modelUsed,
          totalTokens: aiResponse.tokensUsed || 0,
        },
      }),
      prisma.aIConversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);

    return NextResponse.json({ message: assistantMessage, userMessage });
  } catch (err: any) {
    console.error("Error creating message:", err);
    if (
      typeof err?.statusCode === "number" &&
      typeof err?.code === "string" &&
      (err.code.startsWith("GROQ_") || err.code.startsWith("OPENROUTER_")) &&
      typeof err?.message === "string"
    ) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return jsonError("Failed to generate response", 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;

    const { id: conversationId } = await params;

    const conversation = await prisma.aIConversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      return jsonError("Conversation not found", 404);
    }

    if (conversation.userId !== auth.user.id && auth.user.role !== "ADMIN") {
      return jsonError("Forbidden: you cannot delete messages in another user's conversation", 403);
    }

    const { searchParams } = new URL(request.url);
    const messageId = searchParams.get("messageId");

    if (messageId) {
      const message = await prisma.aIMessage.findFirst({
        where: { id: messageId, conversationId },
      });

      if (!message) {
        return jsonError("Message not found", 404);
      }

      await prisma.aIMessage.delete({
        where: { id: messageId },
      });

      return NextResponse.json({ success: true, messageId });
    }

    // Delete all messages in this conversation (clear history)
    await prisma.aIMessage.deleteMany({
      where: { conversationId },
    });

    return NextResponse.json({ success: true, cleared: true });
  } catch (err: any) {
    console.error("Error deleting message:", err);
    return jsonError("Failed to delete message", 500);
  }
}
