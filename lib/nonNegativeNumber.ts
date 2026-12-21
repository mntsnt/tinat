/**
 * Parses a numeric question answer and enforces non-negative finite values (>= 0).
 * Returns `null` for non-numeric, NaN, infinite, or negative inputs.
 */
export function parseNonNegativeNumber(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Object.is(value, -0) ? 0 : value;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Object.is(parsed, -0) ? 0 : parsed;
  }

  return null;
}

/**
 * Strips negative signs and clamps negative pastes from `<input type="number" min={0}>` strings
 * while preserving empty string and valid decimals like "7.5".
 */
export function sanitizeNonNegativeNumberInput(raw: string): string {
  if (!raw) return "";
  const cleaned = raw.replace(/-/g, "");
  if (!cleaned) return "";
  const parsed = Number(cleaned);
  if (Number.isFinite(parsed) && parsed < 0) return "0";
  return cleaned;
}
