export type AIModelId =
  | "gemini"
  | "groq-gpt-oss-120b"
  | "openrouter-free";

export type AIProviderId = "GEMINI" | "GROQ" | "OPENROUTER";

export interface AIModelInfo {
  id: AIModelId;
  name: string;
  provider: string;
  providerId: AIProviderId;
  badge: string;
  description: string;
  modelCode: string;
}

export const AVAILABLE_MODELS: AIModelInfo[] = [
  {
    id: "gemini",
    name: "Google Gemini Flash",
    provider: "Google Cloud",
    providerId: "GEMINI",
    badge: "Clinical Intelligence",
    description: "Fast, highly grounded clinical research synthesis and biostatistical analysis",
    modelCode: "gemini-3-flash-preview",
  },
  {
    id: "groq-gpt-oss-120b",
    name: "GPT-OSS 120B",
    provider: "Groq",
    providerId: "GROQ",
    badge: "Fast",
    description: "Fast open-weight reasoning model on Groq for research chat and drafting",
    modelCode: "openai/gpt-oss-120b",
  },
  {
    id: "openrouter-free",
    name: "OpenRouter Free",
    provider: "OpenRouter",
    providerId: "OPENROUTER",
    badge: "Free",
    description: "Automatically routes across currently available free open-weight models on OpenRouter",
    modelCode: "openrouter/free",
  },
];

const LEGACY_GEMINI_MODEL_CODES = new Set([
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
]);

const LEGACY_GROQ_MODEL_IDS = new Set([
  "groq-llama-3.3-70b",
  "llama-3.3-70b-versatile",
]);

export function getAIModel(modelId?: string | null): AIModelInfo | null {
  if (!modelId) return AVAILABLE_MODELS[0];
  if (LEGACY_GEMINI_MODEL_CODES.has(modelId)) {
    return AVAILABLE_MODELS[0];
  }
  if (LEGACY_GROQ_MODEL_IDS.has(modelId)) {
    return AVAILABLE_MODELS.find((model) => model.id === "groq-gpt-oss-120b") ?? null;
  }
  return AVAILABLE_MODELS.find(
    (model) => model.id === modelId || model.modelCode === modelId
  ) ?? null;
}

export interface UnifiedAnalysisParams {
  modelId?: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}

export interface UnifiedChatParams {
  modelId?: string;
  systemPrompt: string;
  messages: Array<{ role: "user" | "model" | "assistant"; content: string }>;
  temperature?: number;
}
