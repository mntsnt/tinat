import crypto from "node:crypto";
import { z } from "zod";
import type { GameQuestion } from "./packs";
import { generateAIResponse } from "@/lib/ai/aiService";

export const GAME_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const MAX_PLAYERS_PER_ROOM = 100;
export const DEFAULT_WRONG_PENALTY_MS = 3000;
export const ROOM_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

const PLAYER_COLORS = [
  "#059669",
  "#0284c7",
  "#d97706",
  "#e11d48",
  "#0d9488",
  "#4f46e5",
  "#ca8a04",
  "#be123c",
];

export const GameQuestionSchema = z.object({
  prompt: z.string().trim().min(5).max(400),
  options: z.tuple([
    z.string().trim().min(1).max(200),
    z.string().trim().min(1).max(200),
    z.string().trim().min(1).max(200),
    z.string().trim().min(1).max(200),
  ]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().trim().min(3).max(400),
});

export const GameQuestionsArraySchema = z
  .array(GameQuestionSchema)
  .min(3)
  .max(20);

export function generateRoomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += GAME_CODE_ALPHABET[bytes[i] % GAME_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export function sanitizeNickname(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}

export function pickPlayerColor(seed: number): string {
  return PLAYER_COLORS[Math.abs(seed) % PLAYER_COLORS.length];
}

export function generatePlayerToken(): string {
  return crypto.randomBytes(16).toString("hex");
}

/**
 * Race scoring: correct answers award 600..1000 points based on response speed;
 * wrong answers award 0 points and apply a time penalty so spamming cannot win.
 */
export function computeRaceScore(params: {
  isCorrect: boolean;
  responseMs: number;
  wrongPenaltyMs?: number;
}): { points: number; penaltyMs: number } {
  const wrongPenaltyMs = params.wrongPenaltyMs ?? DEFAULT_WRONG_PENALTY_MS;
  if (!params.isCorrect) {
    return { points: 0, penaltyMs: wrongPenaltyMs };
  }
  const clampedMs = Math.max(0, Math.min(params.responseMs, 20_000));
  const speedBonus = Math.round(((20_000 - clampedMs) / 20_000) * 400);
  return { points: 600 + speedBonus, penaltyMs: 0 };
}

export interface RankablePlayer {
  id: string;
  nickname: string;
  color: string;
  currentIndex: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  penaltyMs: number;
  finishedAt: Date | string | null;
}

export interface RankedPlayer extends RankablePlayer {
  rank: number;
  effectiveTimeMs: number | null;
}

export function rankPlayers(
  players: RankablePlayer[],
  startedAt: Date | string | null
): RankedPlayer[] {
  const startMs = startedAt ? new Date(startedAt).getTime() : null;

  const withTiming = players.map((player) => {
    const finishMs = player.finishedAt ? new Date(player.finishedAt).getTime() : null;
    const effectiveTimeMs =
      startMs !== null && finishMs !== null
        ? Math.max(0, finishMs - startMs) + player.penaltyMs
        : null;
    return { player, effectiveTimeMs };
  });

  withTiming.sort((a, b) => {
    const aFinished = a.effectiveTimeMs !== null;
    const bFinished = b.effectiveTimeMs !== null;
    if (aFinished && !bFinished) return -1;
    if (!aFinished && bFinished) return 1;
    if (aFinished && bFinished) {
      if (b.player.correctCount !== a.player.correctCount) {
        return b.player.correctCount - a.player.correctCount;
      }
      if (a.effectiveTimeMs! !== b.effectiveTimeMs!) {
        return a.effectiveTimeMs! - b.effectiveTimeMs!;
      }
      return b.player.score - a.player.score;
    }
    if (b.player.currentIndex !== a.player.currentIndex) {
      return b.player.currentIndex - a.player.currentIndex;
    }
    if (b.player.correctCount !== a.player.correctCount) {
      return b.player.correctCount - a.player.correctCount;
    }
    return b.player.score - a.player.score;
  });

  return withTiming.map((entry, idx) => ({
    ...entry.player,
    rank: idx + 1,
    effectiveTimeMs: entry.effectiveTimeMs,
  }));
}

export function formatElapsedMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "—";
  const totalSeconds = Math.max(0, ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds.toFixed(1)}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

export const SUPPORTED_GAME_LANGUAGES = [
  "English",
  "Amharic",
  "Afaan Oromo",
  "Tigrinya",
  "Somali",
] as const;

export type SupportedGameLanguage = (typeof SUPPORTED_GAME_LANGUAGES)[number];

/**
 * Generates a custom multiple-choice quiz pack via Tinat's multi-provider AI router.
 */
export async function generateCustomGamePack(params: {
  topic: string;
  questionCount: number;
  language: SupportedGameLanguage;
}): Promise<{ title: string; questions: GameQuestion[] }> {
  const count = Math.min(Math.max(Math.round(params.questionCount), 4), 12);
  const topic = params.topic.trim().slice(0, 160);
  const languageNote =
    params.language === "English"
      ? "Write in clear academic/clinical English."
      : `Write all prompts, options, and explanations in ${params.language}. Keep established medical abbreviations (e.g., ECG, HbA1c, p-value, ANOVA) clear where helpful.`;

  const prompt = `Create a fast-paced educational multiple-choice quiz game on: "${topic}".
Target audience: health researchers, medical students, and public health teams.
${languageNote}
Return STRICT JSON ONLY (no markdown fences, no commentary) matching this exact shape:
{
  "title": "Short catchy title (max 6 words)",
  "questions": [
    {
      "prompt": "Clear concise question (1-2 sentences)",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "One crisp educational sentence explaining why the answer is right."
    }
  ]
}
Requirements:
- Generate exactly ${count} questions.
- Every question MUST have exactly 4 distinct options and only 1 unambiguously correct answer.
- Varying correctIndex across 0, 1, 2, 3.
- Do NOT invent unsafe exact drug dosing regimens or fake citations.`;

  const result = await generateAIResponse({
    taskType: "general",
    maxTokens: 2800,
    temperature: 0.35,
    messages: [
      {
        role: "system",
        content:
          "You generate accurate research and clinical education quizzes as strict valid JSON.",
      },
      { role: "user", content: prompt },
    ],
  });

  const stripped = result.reply
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const jsonStart = stripped.indexOf("{");
  const jsonEnd = stripped.lastIndexOf("}");
  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
    throw new Error("AI did not return valid quiz JSON. Please try again.");
  }

  const parsedRaw: unknown = JSON.parse(stripped.slice(jsonStart, jsonEnd + 1));
  const EnvelopeSchema = z.object({
    title: z.string().trim().min(3).max(80).optional(),
    questions: GameQuestionsArraySchema,
  });
  const parsed = EnvelopeSchema.parse(parsedRaw);

  return {
    title: parsed.title || topic,
    questions: parsed.questions as GameQuestion[],
  };
}
