import {
  AIProviderError,
  type AIChatMessage,
  type AIProvider,
  type AIProviderConfig,
  type AIProviderResponse,
  type AIStreamChunk,
} from "./provider";

const OPENROUTER_CHAT_COMPLETIONS_URL =
  "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_API_KEY_ENV_VARS = [
  "OPENROUTER_API_KEY",
  "OPENROUTER_API_KEY_1",
  "OPENROUTER_API_KEY_2",
  "OPENROUTER_API_KEY_3",
] as const;

let nextKeyIndex = 0;

export function getOpenRouterApiKeys(): string[] {
  return Array.from(
    new Set(
      OPENROUTER_API_KEY_ENV_VARS.map((name) => process.env[name]?.trim()).filter(
        (key): key is string => Boolean(key)
      )
    )
  );
}

function getNextKeyOrder(keys: string[]): string[] {
  const startIndex = nextKeyIndex % keys.length;
  nextKeyIndex = (startIndex + 1) % keys.length;
  return [...keys.slice(startIndex), ...keys.slice(0, startIndex)];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getMessageContent(payload: unknown): string {
  const choices =
    isRecord(payload) && Array.isArray(payload.choices) ? payload.choices : null;
  const firstChoice = choices?.[0];
  const message =
    isRecord(firstChoice) && isRecord(firstChoice.message)
      ? firstChoice.message
      : null;
  return message && typeof message.content === "string"
    ? message.content.trim()
    : "";
}

function getErrorDetails(payload: unknown): { code: string; message: string } {
  const errObj =
    isRecord(payload) && isRecord(payload.error) ? payload.error : null;
  const rawCode = errObj?.code;
  const code =
    typeof rawCode === "string"
      ? rawCode.toLowerCase()
      : typeof rawCode === "number"
        ? String(rawCode)
        : "";
  const message =
    errObj && typeof errObj.message === "string" ? errObj.message : "";
  return { code, message };
}

const OPENROUTER_REQUEST_TIMEOUT_MS = 45_000;

export class OpenRouterProvider implements AIProvider {
  private buildRequestMessages(
    messages: AIChatMessage[],
    systemPrompt?: string
  ) {
    return [
      ...(systemPrompt?.trim()
        ? [{ role: "system" as const, content: systemPrompt }]
        : []),
      ...messages.map((message) => ({
        role:
          message.role === "assistant"
            ? ("assistant" as const)
            : message.role === "system"
              ? ("system" as const)
              : ("user" as const),
        content: message.content,
      })),
    ];
  }

  private getRefererUrl(): string {
    const raw =
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
      "https://tinat.et";
    return raw.startsWith("http://") || raw.startsWith("https://")
      ? raw
      : "https://tinat.et";
  }

  private async fetchWithFailover(
    messages: AIChatMessage[],
    config: AIProviderConfig,
    stream: boolean
  ): Promise<Response> {
    const keys = getOpenRouterApiKeys();
    if (keys.length === 0) {
      throw new AIProviderError(
        "OpenRouter is not configured. Add OPENROUTER_API_KEY to the server environment.",
        "OPENROUTER_API_KEY_NOT_CONFIGURED",
        503
      );
    }

    const requestBody: Record<string, unknown> = {
      model: config.model,
      messages: this.buildRequestMessages(messages, config.systemPrompt),
      temperature: config.temperature ?? 0.25,
      max_tokens: config.maxTokens ?? 2500,
      stream,
    };

    const referer = this.getRefererUrl();
    let response: Response | null = null;
    const failedStatuses: number[] = [];

    for (const apiKey of getNextKeyOrder(keys)) {
      try {
        response = await fetch(OPENROUTER_CHAT_COMPLETIONS_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": referer,
            "X-Title": "Tinat Research Platform",
          },
          body: JSON.stringify(requestBody),
          cache: "no-store",
          signal: AbortSignal.timeout(OPENROUTER_REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        const timedOut =
          error instanceof Error &&
          (error.name === "TimeoutError" || error.name === "AbortError");
        throw new AIProviderError(
          timedOut
            ? "OpenRouter took too long to respond. Please try again or switch to Gemini."
            : "Could not connect to OpenRouter AI. Please try again later.",
          timedOut ? "OPENROUTER_TIMEOUT" : "OPENROUTER_UNAVAILABLE",
          timedOut ? 504 : 503
        );
      }

      if (response.ok) return response;
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.status === 429 ||
        response.status >= 500
      ) {
        failedStatuses.push(response.status);
        continue;
      }

      const errPayload: unknown = await response.json().catch(() => null);
      const { code: errCode, message: errMessage } = getErrorDetails(errPayload);
      const errLower = `${errCode} ${errMessage}`.toLowerCase();

      console.error("[OpenRouterProvider] Non-retryable error", {
        status: response.status,
        model: config.model,
        code: errCode || undefined,
        message: errMessage ? errMessage.slice(0, 300) : undefined,
      });

      if (
        response.status === 413 ||
        errCode === "context_length_exceeded" ||
        errLower.includes("maximum context length") ||
        errLower.includes("prompt is too long")
      ) {
        throw new AIProviderError(
          "This conversation or attached context is too large for the selected OpenRouter model. Try a shorter prompt, switch to Data only, or use Gemini.",
          "OPENROUTER_REQUEST_TOO_LARGE",
          413
        );
      }

      if (
        response.status === 404 ||
        errLower.includes("no endpoints found") ||
        errLower.includes("not a valid model")
      ) {
        throw new AIProviderError(
          "No active OpenRouter model endpoint is available right now. Please try again shortly or switch to Gemini.",
          "OPENROUTER_MODEL_UNAVAILABLE",
          502
        );
      }

      throw new AIProviderError(
        "OpenRouter could not complete the request. Please try again or switch to Gemini.",
        "OPENROUTER_REQUEST_FAILED",
        502
      );
    }

    if (failedStatuses.every((status) => status === 401 || status === 403)) {
      throw new AIProviderError(
        "OpenRouter rejected the configured API key. Check OPENROUTER_API_KEY on the server.",
        "OPENROUTER_AUTH_FAILED",
        502
      );
    }
    if (failedStatuses.some((status) => status === 429)) {
      throw new AIProviderError(
        "OpenRouter free-tier rate limit was reached. Wait a moment, try again later, or switch to Gemini.",
        "OPENROUTER_RATE_LIMITED",
        429
      );
    }
    throw new AIProviderError(
      "OpenRouter is temporarily unavailable. Please try again later or switch to Gemini.",
      "OPENROUTER_UNAVAILABLE",
      503
    );
  }

  async chat(
    messages: AIChatMessage[],
    config: AIProviderConfig
  ): Promise<AIProviderResponse> {
    const response = await this.fetchWithFailover(messages, config, false);

    const payload: unknown = await response.json().catch(() => null);
    const { code: errCode, message: errMessage } = getErrorDetails(payload);
    if (errMessage) {
      console.error("[OpenRouterProvider] Response body error", {
        model: config.model,
        code: errCode || undefined,
        message: errMessage.slice(0, 300),
      });
      throw new AIProviderError(
        "OpenRouter could not complete the request. Please try again or switch to Gemini.",
        "OPENROUTER_REQUEST_FAILED",
        502
      );
    }

    const content = getMessageContent(payload);
    if (!content) {
      throw new AIProviderError(
        "OpenRouter returned an empty response. Please try again.",
        "OPENROUTER_EMPTY_RESPONSE",
        502
      );
    }

    const usage = isRecord(payload) && isRecord(payload.usage) ? payload.usage : null;
    return {
      content,
      modelUsed:
        isRecord(payload) && typeof payload.model === "string"
          ? payload.model
          : config.model,
      tokensUsed:
        usage && typeof usage.total_tokens === "number"
          ? usage.total_tokens
          : undefined,
    };
  }

  async *chatStream(
    messages: AIChatMessage[],
    config: AIProviderConfig
  ): AsyncGenerator<AIStreamChunk> {
    const response = await this.fetchWithFailover(messages, config, true);
    if (!response.body) {
      const full = await this.chat(messages, config);
      yield { delta: full.content, modelUsed: full.modelUsed };
      yield { done: true, modelUsed: full.modelUsed, tokensUsed: full.tokensUsed };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let modelUsed = config.model;
    let tokensUsed: number | undefined;
    let emitted = false;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        // Skip blank lines and OpenRouter SSE keep-alive comments (": OPENROUTER PROCESSING").
        if (!trimmed || trimmed.startsWith(":") || !trimmed.startsWith("data:")) {
          continue;
        }
        const payloadText = trimmed.slice(5).trim();
        if (!payloadText || payloadText === "[DONE]") continue;

        let parsed: unknown = null;
        try {
          parsed = JSON.parse(payloadText);
        } catch {
          continue;
        }
        if (!isRecord(parsed)) continue;

        const { code: errCode, message: errMessage } = getErrorDetails(parsed);
        if (errMessage) {
          console.error("[OpenRouterProvider] Mid-stream error", {
            model: modelUsed,
            code: errCode || undefined,
            message: errMessage.slice(0, 300),
          });
          throw new AIProviderError(
            errCode === "429"
              ? "OpenRouter free-tier rate limit was reached. Please try again later or switch to Gemini."
              : "OpenRouter interrupted the response. Please try again or switch to Gemini.",
            errCode === "429" ? "OPENROUTER_RATE_LIMITED" : "OPENROUTER_STREAM_ERROR",
            errCode === "429" ? 429 : 502
          );
        }

        if (typeof parsed.model === "string") modelUsed = parsed.model;
        if (isRecord(parsed.usage) && typeof parsed.usage.total_tokens === "number") {
          tokensUsed = parsed.usage.total_tokens;
        }
        const choices = Array.isArray(parsed.choices) ? parsed.choices : null;
        const firstChoice = choices?.[0];
        const deltaObj =
          isRecord(firstChoice) && isRecord(firstChoice.delta) ? firstChoice.delta : null;
        const deltaText =
          deltaObj && typeof deltaObj.content === "string" ? deltaObj.content : "";
        if (deltaText) {
          emitted = true;
          yield { delta: deltaText, modelUsed };
        }
      }
    }

    if (!emitted) {
      throw new AIProviderError(
        "OpenRouter returned an empty response. Please try again.",
        "OPENROUTER_EMPTY_RESPONSE",
        502
      );
    }

    yield { done: true, modelUsed, tokensUsed };
  }

  async generateText(
    prompt: string,
    config: AIProviderConfig
  ): Promise<AIProviderResponse> {
    return this.chat([{ role: "user", content: prompt }], config);
  }
}
