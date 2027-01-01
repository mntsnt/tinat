export const MAX_SOURCE_CONTENT_CHARS = 12_000;
export const MIN_SOURCE_CONTENT_CHARS = 80;
export const MAX_SOURCE_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

export const SUPPORTED_GAME_LANGUAGES = [
  "English",
  "Amharic",
  "Afaan Oromo",
  "Tigrinya",
  "Somali",
] as const;

export type SupportedGameLanguage = (typeof SUPPORTED_GAME_LANGUAGES)[number];

export const GAME_DIFFICULTIES = ["intro", "mixed", "challenging"] as const;
export type GameDifficulty = (typeof GAME_DIFFICULTIES)[number];

export function formatElapsedMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "—";
  const totalSeconds = Math.max(0, ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds.toFixed(1)}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}
