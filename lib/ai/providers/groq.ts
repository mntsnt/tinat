import {
  AIProviderError,
  type AIChatMessage,
  type AIProvider,
  type AIProviderConfig,
  type AIProviderResponse,
  type AIStreamChunk,
} from "./provider";

const GROQ_CHAT_COMPLETIONS_URL =
  "https://api.groq.com/openai/v1/chat/completions";
const GROQ_API_KEY_ENV_VARS = [
  "GROQ_API_KEY_1",
  "GROQ_API_KEY_2",
  "GROQ_API_KEY_3",
] as const;

let nextKeyIndex = 0;

export function getGroqApiKeys(): string[] {
  return Array.from(
    new Set(
      GROQ_API_KEY_ENV_VARS.map((name) => process.env[name]?.trim()).filter(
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

const GROQ_REQUEST_TIMEOUT_MS = 20_000;

export class GroqProvider implements AIProvider {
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

  private async fetchWithFailover(
    messages: AIChatMessage[],
    config: AIProviderConfig,
    stream: boolean
  ): Promise<Response> {
    const keys = getGroqApiKeys();
    if (keys.length === 0) {
      throw new AIProviderError(
        "Groq models are not configured. Add one or more GROQ_API_KEY_1, GROQ_API_KEY_2, or GROQ_API_KEY_3 values to the server environment.",
        "GROQ_API_KEY_NOT_CONFIGURED",
        503
      );
    }

    const requestMessages = this.buildRequestMessages(messages, config.systemPrompt);
    let response: Response | null = null;
    const failedStatuses: number[] = [];

    for (const apiKey of getNextKeyOrder(keys)) {
      try {
        response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: config.model,
            messages: requestMessages,
            temperature: config.temperature ?? 0.25,
            max_tokens: config.maxTokens ?? 2500,
            stream,
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(GROQ_REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        const timedOut =
          error instanceof Error &&
          (error.name === "TimeoutError" || error.name === "AbortError");
        throw new AIProviderError(
          timedOut
            ? "Groq took too long to respond. Please try again."
            : "Could not connect to Groq AI. Please try again later.",
          timedOut ? "GROQ_TIMEOUT" : "GROQ_UNAVAILABLE",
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

      throw new AIProviderError(
        "Groq could not complete the request. Please check the request and try again.",
        "GROQ_REQUEST_FAILED",
        502
      );
    }

    if (failedStatuses.every((status) => status === 401 || status === 403)) {
      throw new AIProviderError(
        "Groq rejected the configured API keys. Check GROQ_API_KEY_1, GROQ_API_KEY_2, and GROQ_API_KEY_3 on the server.",
        "GROQ_AUTH_FAILED",
        502
      );
    }
    if (failedStatuses.some((status) => status === 429)) {
      throw new AIProviderError(
        "Groq request limits were reached for the configured API keys. Please try again later.",
        "GROQ_RATE_LIMITED",
        429
      );
    }
    throw new AIProviderError(
      "Groq is temporarily unavailable. Please try again later.",
      "GROQ_UNAVAILABLE",
      503
    );
  }

  async chat(
    messages: AIChatMessage[],
    config: AIProviderConfig
  ): Promise<AIProviderResponse> {
    const response = await this.fetchWithFailover(messages, config, false);

    const payload: unknown = await response.json().catch(() => null);
    const content = getMessageContent(payload);
    if (!content) {
      throw new AIProviderError(
        "Groq returned an empty response. Please try again.",
        "GROQ_EMPTY_RESPONSE",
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
        if (!trimmed.startsWith("data:")) continue;
        const payloadText = trimmed.slice(5).trim();
        if (!payloadText || payloadText === "[DONE]") continue;

        let parsed: unknown = null;
        try {
          parsed = JSON.parse(payloadText);
        } catch {
          continue;
        }
        if (!isRecord(parsed)) continue;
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
        "Groq returned an empty response. Please try again.",
        "GROQ_EMPTY_RESPONSE",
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
