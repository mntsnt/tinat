const DIGEST_WINDOW_KEY = "windowStart=";

export function digestWindowStartFromDescription(
  description: string | null | undefined
): Date | null {
  if (!description) return null;
  const start = description.indexOf(DIGEST_WINDOW_KEY);
  if (start === -1) return null;

  const value = description
    .slice(start + DIGEST_WINDOW_KEY.length)
    .split(/\s/, 1)[0];
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export function formatDigestActivity(
  status: string,
  studyCount: number,
  windowStart: Date
): string {
  return `${status} with ${studyCount} ${studyCount === 1 ? "study" : "studies"}; ${DIGEST_WINDOW_KEY}${windowStart.toISOString()}`;
}
