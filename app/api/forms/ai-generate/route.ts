import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { checkRateLimit } from "@/lib/rateLimit";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activityLog";
import { FEATURES } from "@/lib/config/features";
import { executeAIAnalysis } from "@/lib/ai/execution";
import { AVAILABLE_MODELS, getAIModel } from "@/lib/ai/models";
import {
  getAIModelEnvironmentVariables,
  isAIModelConfigured,
} from "@/lib/ai/providers";
import {
  buildFormGenerationPrompts,
  FormAiValidationError,
  parseAndSanitizeGeneratedForm,
  parseFormAiRequest,
} from "@/lib/forms/aiGenerator";
import {
  getLiteratureIdentifier,
  getLiteraturePaperLinks,
} from "@/lib/scholarxiv";
import {
  LiteratureSearchUpstreamError,
  parseLiteratureSearchSource,
  searchUnifiedLiterature,
} from "@/lib/literatureSearch";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { searchParams } = new URL(req.url);
    const saved = searchParams.get("saved") === "true";

    if (saved) {
      const refs = await prisma.projectLiteratureReference.findMany({
        where: { addedById: user.id },
        orderBy: { savedAt: "desc" },
        take: 40,
      });

      const papers = refs.map((ref) => {
        const links = getLiteraturePaperLinks(ref.arxivId);
        return {
          id: getLiteratureIdentifier(ref.arxivId),
          title: ref.title,
          abstract: ref.abstract,
          authorsOrSponsor: ref.authors?.join(", ") || "Author not listed",
          year: ref.publishedAt ? new Date(ref.publishedAt).getUTCFullYear() : null,
          source: links.source,
          url: links.paperUrl,
        };
      });

      return NextResponse.json({ papers });
    }

    const q = searchParams.get("q")?.trim() || "";
    const parsedSource = parseLiteratureSearchSource(searchParams.get("source") || "all");
    if (!parsedSource) {
      return NextResponse.json({ error: "Unsupported literature source." }, { status: 400 });
    }
    if (!q || q.length < 2) {
      return NextResponse.json({ papers: [], warnings: [] });
    }
    if (q.length > 300) {
      return NextResponse.json(
        { error: "Search query must be 300 characters or fewer." },
        { status: 400 }
      );
    }

    const rateCheck = checkRateLimit(req, "SCHOLARXIV", `form_ai_lit:${user.id}`);
    if (!rateCheck.allowed) return rateCheck.response;

    try {
      const result = await searchUnifiedLiterature({
        source: parsedSource,
        query: q,
        limit: 8,
        page: 0,
        scholarxivApiKey: process.env.SCHOLARXIV_API_KEY,
        pubmedApiKey: process.env.PUBMED_API_KEY,
      });

      const papers = result.papers.map((p) => ({
        id: p.id || p.arxivId,
        title: p.title,
        abstract: p.abstract || null,
        authorsOrSponsor: p.authorsOrSponsor || p.authors?.slice(0, 4).join(", ") || null,
        year: p.year ?? (p.publishedAt ? new Date(p.publishedAt).getUTCFullYear() : null),
        source: p.source,
        url: p.url || p.paperUrl || null,
        conditions: p.metadata?.conditions ?? [],
        interventions: p.metadata?.interventions ?? [],
      }));

      return NextResponse.json({
        papers,
        warnings: result.warnings,
      });
    } catch (upstreamError) {
      if (upstreamError instanceof LiteratureSearchUpstreamError) {
        return NextResponse.json(
          { error: upstreamError.message },
          { status: upstreamError.status }
        );
      }
      throw upstreamError;
    }
  } catch (error) {
    console.error("GET /api/forms/ai-generate error:", error);
    return NextResponse.json({ error: "Failed to load literature for AI generator." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    if (!FEATURES.AI_EXTERNAL_ENABLED) {
      return NextResponse.json(
        {
          error:
            "AI form generation requires external AI to be enabled (configure GEMINI_API_KEY or GROQ_API_KEY).",
          code: "AI_EXTERNAL_DISABLED",
        },
        { status: 403 }
      );
    }

    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const rateCheck = checkRateLimit(req, "CHAT", `form_ai:${user.id}`);
    if (!rateCheck.allowed) return rateCheck.response;

    const rawBody = await req.json().catch(() => null);
    const parsedInput = parseFormAiRequest(rawBody);

    const requestedModel = getAIModel(parsedInput.modelId) ?? AVAILABLE_MODELS[0];
    const orderedModels = [
      requestedModel,
      ...AVAILABLE_MODELS.filter((m) => m.id !== requestedModel.id),
    ].filter((m) => isAIModelConfigured(m.id));

    if (orderedModels.length === 0) {
      const envVars = getAIModelEnvironmentVariables(requestedModel.id);
      return NextResponse.json(
        {
          error: `No AI model key is configured on the server. Add ${envVars.join(" or ")}.`,
        },
        { status: 503 }
      );
    }

    const { systemPrompt, userPrompt } = buildFormGenerationPrompts(parsedInput);

    let aiResult: { content: string; modelUsed: string } | null = null;
    let lastError: unknown = null;

    for (const model of orderedModels) {
      try {
        aiResult = await executeAIAnalysis({
          modelId: model.id,
          systemPrompt,
          userPrompt,
          temperature: 0.35,
        });
        if (aiResult?.content?.trim()) break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!aiResult?.content?.trim()) {
      const msg =
        lastError instanceof Error
          ? lastError.message
          : "AI provider failed to generate form questions.";
      return NextResponse.json({ error: msg }, { status: 502 });
    }

    const generated = parseAndSanitizeGeneratedForm(
      aiResult.content,
      parsedInput.target === "study" && parsedInput.mode === "literature"
        ? parsedInput.literature[0]?.title || "Literature Study Questionnaire"
        : parsedInput.target === "study"
          ? "AI Generated Study Questionnaire"
          : "AI Generated Form"
    );

    await logActivity({
      userId: user.id,
      action: "FORM_AI_GENERATED",
      description: `Generated ${generated.questions.length} ${parsedInput.target} questions using AI (${parsedInput.mode} mode).`,
      metadata: {
        target: parsedInput.target,
        mode: parsedInput.mode,
        questionCount: generated.questions.length,
        literatureCount: parsedInput.literature.length,
        modelUsed: aiResult.modelUsed,
      },
    });

    return NextResponse.json({
      ...generated,
      modelUsed: aiResult.modelUsed,
    });
  } catch (error) {
    if (error instanceof FormAiValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/forms/ai-generate error:", error);
    return NextResponse.json({ error: "Failed to generate form questions." }, { status: 500 });
  }
}
