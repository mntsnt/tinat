import { AIProvider } from "./provider";
import { GeminiProvider } from "./gemini";
import { getAIModel } from "../models";
import { getGeminiApiKeys } from "../gemini";
import { getGroqApiKeys, GroqProvider } from "./groq";
import { getOpenRouterApiKeys, OpenRouterProvider } from "./openrouter";

export function getProviderForModel(modelId?: string): AIProvider {
  const model = getAIModel(modelId);
  if (!model) {
    throw new Error("The selected AI model is not available.");
  }

  switch (model.providerId) {
    case "GROQ":
      return new GroqProvider();
    case "OPENROUTER":
      return new OpenRouterProvider();
    case "GEMINI":
      return new GeminiProvider();
    default:
      throw new Error("The selected AI provider is not available.");
  }
}

export function isAIModelConfigured(modelId?: string): boolean {
  const model = getAIModel(modelId);
  if (!model) return false;

  switch (model.providerId) {
    case "GROQ":
      return getGroqApiKeys().length > 0;
    case "OPENROUTER":
      return getOpenRouterApiKeys().length > 0;
    case "GEMINI":
      return getGeminiApiKeys().length > 0;
    default:
      return false;
  }
}

export function getAIModelEnvironmentVariables(modelId?: string): string[] {
  const model = getAIModel(modelId);
  if (!model) return [];

  switch (model.providerId) {
    case "GROQ":
      return ["GROQ_API_KEY", "GROQ_API_KEY_1", "GROQ_API_KEY_2", "GROQ_API_KEY_3"];
    case "OPENROUTER":
      return [
        "OPENROUTER_API_KEY",
        "OPENROUTER_API_KEY_1",
        "OPENROUTER_API_KEY_2",
        "OPENROUTER_API_KEY_3",
      ];
    case "GEMINI":
      return [
        "GEMINI_API_KEY_1",
        "GEMINI_API_KEY_2",
        "GEMINI_API_KEY_3",
        "GEMINI_API_KEY",
      ];
    default:
      return [];
  }
}

export * from "./provider";
export * from "./gemini";
export * from "./groq";
export * from "./openrouter";
