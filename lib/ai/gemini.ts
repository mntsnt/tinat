import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const GEMINI_API_KEY_ENV_VARS = [
  "GEMINI_API_KEY_1",
  "GEMINI_API_KEY_2",
  "GEMINI_API_KEY_3",
] as const;

let nextGeminiApiKeyIndex = 0;

const MODEL_COOLDOWN_MS = 60_000;
const REQUEST_TIMEOUT_MS = 12_000;
const STREAM_START_TIMEOUT_MS = 10_000;

export const GEMINI_DEFAULT_MODEL = "gemini-3-flash-preview";
export const GEMINI_FALLBACK_MODELS = [
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
] as const;

const modelCooldownUntil = new Map<string, number>();

/**
 * Resolves all configured Google Gemini API keys in rotation order.
 * Numbered keys are preferred and rotated per process; legacy key names remain supported.
 */
export function getGeminiApiKeys(): string[] {
  const numberedKeys = Array.from(
    new Set(
      GEMINI_API_KEY_ENV_VARS.map((name) => process.env[name]?.trim()).filter(
        (key): key is string => Boolean(key)
      )
    )
  );
  if (numberedKeys.length > 0) return numberedKeys;

  // Check common explicit names
  const direct =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_GEMINI_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
    process.env.GEMINI_KEY ||
    process.env.GEMINI_API ||
    process.env.GEMINI ||
    process.env.GOOGLE_AI_API_KEY;

  if (direct && direct.trim().length > 0) {
    return [direct.trim()];
  }

  // Scan process.env for any key with GEMINI or GOOGLE AI
  for (const [key, val] of Object.entries(process.env)) {
    if (val && typeof val === "string" && val.trim().length > 10) {
      const upper = key.toUpperCase();
      if (
        (upper.includes("GEMINI") && upper.includes("KEY")) ||
        (upper.includes("GEMINI") && upper.includes("API")) ||
        upper.includes("GOOGLE_API")
      ) {
        return [val.trim()];
      }
    }
  }

  return [];
}

/**
 * Selects one configured key for the next Gemini request.
 */
export function getGeminiApiKey(): string | null {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) return null;

  const selectedIndex = nextGeminiApiKeyIndex % keys.length;
  nextGeminiApiKeyIndex = (selectedIndex + 1) % keys.length;
  return keys[selectedIndex];
}

function getNextGeminiKeyOrder(keys: string[]): string[] {
  if (keys.length <= 1) return keys;
  const startIndex = nextGeminiApiKeyIndex % keys.length;
  nextGeminiApiKeyIndex = (startIndex + 1) % keys.length;
  return [...keys.slice(startIndex), ...keys.slice(0, startIndex)];
}

/**
 * Orders candidate models, pushing temporarily unhealthy models to the back during cooldown.
 */
export function getGeminiCandidateModels(primaryModel?: string): string[] {
  const primary = primaryModel?.trim() || GEMINI_DEFAULT_MODEL;
  const unique = [
    primary,
    ...GEMINI_FALLBACK_MODELS.filter((candidate) => candidate !== primary),
  ];
  const now = Date.now();
  const healthy: string[] = [];
  const coolingDown: string[] = [];

  for (const model of unique) {
    const until = modelCooldownUntil.get(model) ?? 0;
    if (until > now) {
      coolingDown.push(model);
    } else {
      healthy.push(model);
    }
  }

  return [...healthy, ...coolingDown];
}

/**
 * Minimizes reasoning delay on Gemini 3.x models that spend time thinking by default.
 */
export function getGeminiThinkingConfig(model: string) {
  if (model === "gemini-3-flash-preview" || model === "gemini-3.1-flash-lite") {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  return undefined;
}

export function clearGeminiModelCooldownsForTest() {
  modelCooldownUntil.clear();
}

function classifyGeminiError(err: unknown): {
  isKeyError: boolean;
  isModelError: boolean;
} {
  const msg = (
    err instanceof Error ? err.message : String(err ?? "")
  ).toLowerCase();

  const isKeyError =
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("api key") ||
    msg.includes("unauthorized") ||
    msg.includes("401") ||
    msg.includes("403");

  const isModelError =
    msg.includes("404") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("high demand") ||
    msg.includes("not found") ||
    msg.includes("unsupported") ||
    msg.includes("deprecated") ||
    msg.includes("timeout") ||
    msg.includes("aborted") ||
    msg.includes("aborterror") ||
    msg.includes("timeouterror");

  return { isKeyError, isModelError };
}

function markModelUnhealthy(model: string) {
  modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
}

/**
 * Standard AI Generation Options
 */
export interface GenerateOptions {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  model?: string;
}

export interface ChatMessage {
  role: "user" | "model" | "assistant";
  content: string;
}

export interface GenerateChatOptions {
  systemPrompt: string;
  messages: ChatMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  model?: string;
}

export interface AIResponse {
  content: string;
  modelUsed: string;
  tokensUsed?: number;
}

export interface GeminiContentRequest {
  contents:
    | string[]
    | Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
  systemPrompt?: string;
  temperature?: number;
  maxOutputTokens?: number;
  model?: string;
}

export async function executeGeminiWithFailover(
  request: GeminiContentRequest
): Promise<AIResponse> {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  }

  const orderedKeys = getNextGeminiKeyOrder(keys);
  const modelsToTry = getGeminiCandidateModels(request.model);
  let lastError: unknown = null;

  for (const model of modelsToTry) {
    const thinkingConfig = getGeminiThinkingConfig(model);
    let triedAnyKeyForModel = false;

    for (const apiKey of orderedKeys) {
      triedAnyKeyForModel = true;
      const client = new GoogleGenAI({ apiKey });
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        const response = await client.models.generateContent({
          model,
          config: {
            systemInstruction: request.systemPrompt,
            temperature: request.temperature ?? 0.25,
            maxOutputTokens: request.maxOutputTokens ?? 2500,
            ...(thinkingConfig ? { thinkingConfig } : {}),
            abortSignal: controller.signal,
          },
          contents: request.contents,
        });

        const text = response.text || "";
        if (!text.trim()) {
          throw new Error("Empty response from AI model.");
        }

        modelCooldownUntil.delete(model);
        return {
          content: text,
          modelUsed: model,
          tokensUsed: response.usageMetadata?.totalTokenCount,
        };
      } catch (err: unknown) {
        lastError = err;
        const { isKeyError, isModelError } = classifyGeminiError(err);
        if (isKeyError) {
          continue; // Try next configured Gemini key before switching models
        }
        if (isModelError) {
          markModelUnhealthy(model);
          break; // Switch immediately to next healthy model
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (triedAnyKeyForModel && lastError) {
      const { isKeyError } = classifyGeminiError(lastError);
      if (isKeyError) {
        markModelUnhealthy(model);
      }
    }
  }

  throw lastError ?? new Error("Gemini request failed.");
}

export async function* streamGeminiWithFailover(
  request: GeminiContentRequest
): AsyncGenerator<{
  delta?: string;
  done?: boolean;
  modelUsed?: string;
  tokensUsed?: number;
}> {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  }

  const orderedKeys = getNextGeminiKeyOrder(keys);
  const modelsToTry = getGeminiCandidateModels(request.model);
  let lastError: unknown = null;

  for (const model of modelsToTry) {
    const thinkingConfig = getGeminiThinkingConfig(model);

    for (const apiKey of orderedKeys) {
      const client = new GoogleGenAI({ apiKey });
      const controller = new AbortController();
      let timeoutId: ReturnType<typeof setTimeout> | null = setTimeout(
        () => controller.abort(),
        STREAM_START_TIMEOUT_MS
      );
      let emittedText = false;

      try {
        const stream = await client.models.generateContentStream({
          model,
          config: {
            systemInstruction: request.systemPrompt,
            temperature: request.temperature ?? 0.25,
            maxOutputTokens: request.maxOutputTokens ?? 2500,
            ...(thinkingConfig ? { thinkingConfig } : {}),
            abortSignal: controller.signal,
          },
          contents: request.contents,
        });

        let totalTokens: number | undefined;
        for await (const chunk of stream) {
          if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
          if (typeof chunk.usageMetadata?.totalTokenCount === "number") {
            totalTokens = chunk.usageMetadata.totalTokenCount;
          }
          const delta = chunk.text;
          if (delta) {
            emittedText = true;
            yield { delta, modelUsed: model };
          }
        }

        if (!emittedText) {
          throw new Error("Empty response from AI model.");
        }

        modelCooldownUntil.delete(model);
        yield { done: true, modelUsed: model, tokensUsed: totalTokens };
        return;
      } catch (err: unknown) {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        lastError = err;
        // Once partial text was delivered to the caller, do not replay from scratch on another model.
        if (emittedText) {
          throw err;
        }
        const { isKeyError, isModelError } = classifyGeminiError(err);
        if (isKeyError) {
          continue;
        }
        if (isModelError) {
          markModelUnhealthy(model);
          break;
        }
        throw err;
      }
    }
  }

  throw lastError ?? new Error("Gemini streaming request failed.");
}

/**
 * Initializes and executes a Gemini generation request.
 */
export async function generateGeminiResponse(options: GenerateOptions): Promise<AIResponse> {
  try {
    return await executeGeminiWithFailover({
      contents: [options.userPrompt],
      systemPrompt: options.systemPrompt,
      temperature: options.temperature ?? 0.2,
      maxOutputTokens: options.maxOutputTokens ?? 2500,
      model: options.model,
    });
  } catch (err: any) {
    handleGeminiError(err);
    throw err;
  }
}

/**
 * Multi-turn Conversational Generation for the Research Assistant
 */
export async function generateGeminiChatResponse(options: GenerateChatOptions): Promise<AIResponse> {
  try {
    return await executeGeminiWithFailover({
      contents: options.messages.map((msg) => ({
        role: (msg.role === "assistant" || msg.role === "model" ? "model" : "user") as
          | "user"
          | "model",
        parts: [{ text: msg.content }],
      })),
      systemPrompt: options.systemPrompt,
      temperature: options.temperature ?? 0.25,
      maxOutputTokens: options.maxOutputTokens ?? 2500,
      model: options.model,
    });
  } catch (err: any) {
    handleGeminiError(err);
    throw err;
  }
}

/**
 * Maps raw provider errors into safe, readable messages for researchers.
 * Never leaks API keys, secrets, or internal stack traces.
 */
function handleGeminiError(err: any): void {
  const message = (err?.message || "").toLowerCase();

  if (message === "gemini_api_key_not_configured") {
    throw err;
  }

  if (message.includes("api key") || message.includes("unauthorized") || message.includes("401")) {
    const safeError: any = new Error("AI service authentication failed. Please verify the Gemini API configuration.");
    safeError.code = "AUTH_FAILED";
    safeError.statusCode = 401;
    throw safeError;
  }

  if (message.includes("quota") || message.includes("429") || message.includes("rate limit") || message.includes("resource_exhausted")) {
    const safeError: any = new Error("AI request limit reached. Please wait a moment before requesting further analysis.");
    safeError.code = "RATE_LIMITED";
    safeError.statusCode = 429;
    throw safeError;
  }

  if (
    message.includes("timeout") ||
    message.includes("deadline") ||
    message.includes("network") ||
    message.includes("aborted")
  ) {
    const safeError: any = new Error("The AI service timed out while analyzing data. Please try again with a narrower question.");
    safeError.code = "TIMEOUT";
    safeError.statusCode = 504;
    throw safeError;
  }

  const genericError: any = new Error("AI Research Analysis is currently unavailable. Your study data has not been modified.");
  genericError.code = "SERVICE_UNAVAILABLE";
  genericError.statusCode = 503;
  throw genericError;
}
