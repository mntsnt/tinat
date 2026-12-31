import OpenAI from "openai";
import type {
  ChatCompletionContentPart,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import { getGeminiApiKeys } from "./gemini";
import { getGroqApiKeys } from "./providers/groq";
import { getOpenRouterApiKeys } from "./providers/openrouter";

export type AIRouterProviderId = "GEMINI" | "GROQ" | "OPENROUTER";
export type AIRouterTaskType = "general" | "fast" | "vision";

export interface AIRouterRoute {
  provider: AIRouterProviderId;
  model: string;
}

export interface AIRouterMessage {
  role: "system" | "user" | "assistant";
  content: string | ChatCompletionContentPart[];
}

export interface GenerateAIResponseParams {
  messages: AIRouterMessage[];
  taskType?: AIRouterTaskType;
  maxTokens?: number;
  temperature?: number;
}

export interface GenerateAIResponseResult {
  reply: string;
  provider: AIRouterProviderId;
  modelUsed: string;
}

export class AIRouterExhaustedError extends Error {
  readonly code: "AI_PROVIDERS_EXHAUSTED" | "AI_NOT_CONFIGURED";
  readonly statusCode: 429 | 503;

  constructor(
    message: string,
    code: "AI_PROVIDERS_EXHAUSTED" | "AI_NOT_CONFIGURED" = "AI_PROVIDERS_EXHAUSTED",
    statusCode: 429 | 503 = 429
  ) {
    super(message);
    this.name = "AIRouterExhaustedError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

const PROVIDER_BASE_URLS: Record<AIRouterProviderId, string> = {
  GEMINI: "https://generativelanguage.googleapis.com/v1beta/openai/",
  GROQ: "https://api.groq.com/openai/v1",
  OPENROUTER: "https://openrouter.ai/api/v1",
};

const REQUEST_TIMEOUT_MS = 25_000;

/**
 * Fallback chains ordered by quota, latency, and modality capability.
 * Uses active free-tier model IDs (llama-3.3-70b-versatile was retired on Groq free tier).
 */
export const AI_ROUTING_CHAINS: Record<AIRouterTaskType, readonly AIRouterRoute[]> = {
  general: [
    { provider: "GEMINI", model: "gemini-3-flash-preview" },
    { provider: "GROQ", model: "openai/gpt-oss-120b" },
    { provider: "OPENROUTER", model: "z-ai/glm-5.3:free" },
    { provider: "OPENROUTER", model: "prime-intellect/intellect-4:free" },
    { provider: "OPENROUTER", model: "openrouter/free" },
  ],
  fast: [
    { provider: "GROQ", model: "openai/gpt-oss-20b" },
    { provider: "GEMINI", model: "gemini-3.5-flash-lite" },
    { provider: "OPENROUTER", model: "nvidia/nemotron-3.5-lightning:free" },
    { provider: "OPENROUTER", model: "openrouter/free" },
  ],
  vision: [
    { provider: "GEMINI", model: "gemini-3-flash-preview" },
    { provider: "OPENROUTER", model: "google/gemma-4-31b-it:free" },
    { provider: "OPENROUTER", model: "nvidia/nemotron-3.5-super-vl:free" },
    { provider: "OPENROUTER", model: "openrouter/free" },
  ],
};

/**
 * Lightweight PII sanitization before transmitting text prompts to external free tiers.
 * Preserves statistical values (sample sizes, p-values, decimals, ISO dates).
 */
export function sanitizeTextForExternalAI(input: string): string {
  return (
    input
      // Email addresses
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[EMAIL_REDACTED]")
      // Ethiopian mobile numbers (+2519/09/07) and general international phone numbers (10-15 digits)
      .replace(/(?:\+251|251|0)(?:9|7)\d(?:[\s-]?\d){7}\b/g, "[PHONE_REDACTED]")
      .replace(/\+\d{1,3}[\s.-]?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}\b/g, "[PHONE_REDACTED]")
      // National ID / Fayda-style 12-to-16-digit standalone identifiers
      .replace(/\b\d{12,16}\b/g, "[ID_REDACTED]")
      // Common bearer/API secret patterns if accidentally pasted into chat
      .replace(/\b(?:sk|gsk|AIza)[A-Za-z0-9_-]{20,}\b/g, "[SECRET_REDACTED]")
  );
}

export function sanitizeMessagesForExternalAI(
  messages: AIRouterMessage[]
): ChatCompletionMessageParam[] {
  return messages.map((msg) => {
    const content =
      typeof msg.content === "string"
        ? sanitizeTextForExternalAI(msg.content)
        : msg.content.map((part) =>
            part.type === "text"
              ? { ...part, text: sanitizeTextForExternalAI(part.text) }
              : part
          );

    if (msg.role === "system") {
      return {
        role: "system" as const,
        content:
          typeof content === "string"
            ? content
            : content
                .filter((p) => p.type === "text")
                .map((p) => p.text)
                .join("\n"),
      };
    }
    if (msg.role === "assistant") {
      return {
        role: "assistant" as const,
        content:
          typeof content === "string"
            ? content
            : content
                .filter((p) => p.type === "text")
                .map((p) => p.text)
                .join("\n"),
      };
    }
    return {
      role: "user" as const,
      content,
    };
  });
}

function getProviderApiKey(provider: AIRouterProviderId): string | null {
  switch (provider) {
    case "GEMINI": {
      const keys = getGeminiApiKeys();
      return keys[0] ?? null;
    }
    case "GROQ": {
      const keys = getGroqApiKeys();
      return keys[0] ?? null;
    }
    case "OPENROUTER": {
      const keys = getOpenRouterApiKeys();
      return keys[0] ?? null;
    }
  }
}

function createProviderClient(provider: AIRouterProviderId, apiKey: string): OpenAI {
  const defaultHeaders: Record<string, string> | undefined =
    provider === "OPENROUTER"
      ? {
          "HTTP-Referer": "https://tinat.et",
          "X-OpenRouter-Title": "Tinat",
          "X-Title": "Tinat",
        }
      : undefined;

  return new OpenAI({
    apiKey,
    baseURL: PROVIDER_BASE_URLS[provider],
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: 0, // Router handles failover directly without stalling on SDK retries.
    defaultHeaders,
  });
}

export function getConfiguredAIRouterClients(): Partial<Record<AIRouterProviderId, OpenAI>> {
  const clients: Partial<Record<AIRouterProviderId, OpenAI>> = {};
  for (const provider of ["GEMINI", "GROQ", "OPENROUTER"] as const) {
    const apiKey = getProviderApiKey(provider);
    if (apiKey) {
      clients[provider] = createProviderClient(provider, apiKey);
    }
  }
  return clients;
}

function extractRetryableStatus(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const status = "status" in err && typeof err.status === "number" ? err.status : null;
  return status;
}

function isFailoverEligibleError(err: unknown): boolean {
  const status = extractRetryableStatus(err);
  if (
    status === 404 ||
    status === 408 ||
    status === 413 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }
  if (err instanceof Error) {
    const lower = `${err.name} ${err.message}`.toLowerCase();
    if (
      lower.includes("timeout") ||
      lower.includes("timed out") ||
      lower.includes("aborted") ||
      lower.includes("rate limit") ||
      lower.includes("overloaded") ||
      lower.includes("econnreset") ||
      lower.includes("fetch failed") ||
      lower.includes("connection")
    ) {
      return true;
    }
  }
  return false;
}

export interface AIRouterDependencies {
  clients?: Partial<Record<AIRouterProviderId, Pick<OpenAI, "chat">>>;
}

/**
 * Generates an AI response using resilient multi-provider failover across
 * Google AI Studio (Gemini), Groq, and OpenRouter.
 */
export async function generateAIResponse(
  params: GenerateAIResponseParams,
  deps?: AIRouterDependencies
): Promise<GenerateAIResponseResult> {
  const taskType: AIRouterTaskType = params.taskType ?? "general";
  const maxTokens = Math.min(Math.max(Math.round(params.maxTokens ?? 1024), 1), 8192);
  const chain = AI_ROUTING_CHAINS[taskType] ?? AI_ROUTING_CHAINS.general;
  const clients = deps?.clients ?? getConfiguredAIRouterClients();

  const availableRoutes = chain.filter((route) => Boolean(clients[route.provider]));
  if (availableRoutes.length === 0) {
    throw new AIRouterExhaustedError(
      "No AI provider API keys are configured. Add GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY to the server environment.",
      "AI_NOT_CONFIGURED",
      503
    );
  }

  const sanitizedMessages = sanitizeMessagesForExternalAI(params.messages);
  const attemptedErrors: Array<{ provider: AIRouterProviderId; model: string; status: number | null }> = [];

  for (const route of availableRoutes) {
    const client = clients[route.provider];
    if (!client) continue;

    try {
      const isGroqReasoningModel =
        route.provider === "GROQ" && route.model.startsWith("openai/gpt-oss-");

      const completion = await client.chat.completions.create(
        isGroqReasoningModel
          ? ({
              model: route.model,
              messages: sanitizedMessages,
              max_completion_tokens: maxTokens,
              temperature: params.temperature ?? 0.25,
              reasoning_effort: "low",
            } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming)
          : {
              model: route.model,
              messages: sanitizedMessages,
              max_tokens: maxTokens,
              temperature: params.temperature ?? 0.25,
            }
      );

      const rawContent = completion.choices?.[0]?.message?.content;
      const reply = typeof rawContent === "string" ? rawContent.trim() : "";
      if (!reply) {
        attemptedErrors.push({ provider: route.provider, model: route.model, status: 502 });
        console.warn("[aiService] Empty completion; failing over", {
          provider: route.provider,
          model: route.model,
          taskType,
        });
        continue;
      }

      return {
        reply,
        provider: route.provider,
        modelUsed: completion.model || route.model,
      };
    } catch (err) {
      const status = extractRetryableStatus(err);
      const errMessage = err instanceof Error ? err.message.slice(0, 200) : "Unknown error";
      attemptedErrors.push({ provider: route.provider, model: route.model, status });

      console.warn("[aiService] Provider attempt failed", {
        provider: route.provider,
        model: route.model,
        taskType,
        status,
        message: errMessage,
      });

      if (!isFailoverEligibleError(err)) {
        // Non-transient error (e.g., invalid request shape / bad key) — still try other providers
        // so a single bad key or model quirk doesn't stall the user.
        continue;
      }
    }
  }

  console.error("[aiService] All providers exhausted", {
    taskType,
    attempts: attemptedErrors,
  });

  throw new AIRouterExhaustedError(
    "All configured AI providers are temporarily rate-limited or unavailable. Please try again in a moment.",
    "AI_PROVIDERS_EXHAUSTED",
    429
  );
}
