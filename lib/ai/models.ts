export type AIModelId =
  | "gemini"
  | "groq-llama-3.3-70b";

export type AIProviderId = "GEMINI" | "GROQ";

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
    id: "groq-llama-3.3-70b",
    name: "Llama 3.3 70B",
    provider: "Groq",
    providerId: "GROQ",
    badge: "Fast",
    description: "A fast general-purpose model for research chat and drafting",
    modelCode: "llama-3.3-70b-versatile",
  },
];

const LEGACY_GEMINI_MODEL_CODES = new Set([
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
]);

export function getAIModel(modelId?: string | null): AIModelInfo | null {
  if (!modelId) return AVAILABLE_MODELS[0];
  if (LEGACY_GEMINI_MODEL_CODES.has(modelId)) {
    return AVAILABLE_MODELS[0];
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
