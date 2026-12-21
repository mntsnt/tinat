import {
  AIProvider,
  AIProviderConfig,
  AIProviderResponse,
  AIStreamChunk,
  AIChatMessage,
} from "./provider";
import {
  GEMINI_DEFAULT_MODEL,
  executeGeminiWithFailover,
  getGeminiApiKeys,
  streamGeminiWithFailover,
} from "../gemini";

function formatGeminiMessages(messages: AIChatMessage[]) {
  return messages.map((msg) => ({
    role: (msg.role === "assistant" || msg.role === "system" ? "model" : "user") as
      | "user"
      | "model",
    parts: [{ text: msg.content }],
  }));
}

export class GeminiProvider implements AIProvider {
  constructor() {
    if (getGeminiApiKeys().length === 0) {
      throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
    }
  }

  async chat(messages: AIChatMessage[], config: AIProviderConfig): Promise<AIProviderResponse> {
    return executeGeminiWithFailover({
      contents: formatGeminiMessages(messages),
      systemPrompt: config.systemPrompt,
      temperature: config.temperature ?? 0.25,
      maxOutputTokens: config.maxTokens ?? 2500,
      model: config.model || GEMINI_DEFAULT_MODEL,
    });
  }

  async *chatStream(
    messages: AIChatMessage[],
    config: AIProviderConfig
  ): AsyncGenerator<AIStreamChunk> {
    yield* streamGeminiWithFailover({
      contents: formatGeminiMessages(messages),
      systemPrompt: config.systemPrompt,
      temperature: config.temperature ?? 0.25,
      maxOutputTokens: config.maxTokens ?? 2500,
      model: config.model || GEMINI_DEFAULT_MODEL,
    });
  }

  async generateText(prompt: string, config: AIProviderConfig): Promise<AIProviderResponse> {
    return executeGeminiWithFailover({
      contents: [prompt],
      systemPrompt: config.systemPrompt,
      temperature: config.temperature ?? 0.2,
      maxOutputTokens: config.maxTokens ?? 2500,
      model: config.model || GEMINI_DEFAULT_MODEL,
    });
  }
}
