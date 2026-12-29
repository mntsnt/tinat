import { getAllModules } from "./academy/content";

export interface DailyQuickCheck {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DailyAcademyNote {
  dateKey: string;
  moduleNumber: number;
  moduleSlug: string;
  moduleTitle: string;
  lessonSlug: string;
  lessonTitle: string;
  readingTimeMinutes: number;
  takeaway: string;
  quickCheck: DailyQuickCheck | null;
  href: string;
}

type AcademyNoteCandidate = Omit<DailyAcademyNote, "dateKey">;

function getAddisDateKey(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function hashDateKey(dateKey: string): number {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return hash;
}

let cachedCandidates: AcademyNoteCandidate[] | null = null;

function getCandidates(): AcademyNoteCandidate[] {
  if (cachedCandidates) return cachedCandidates;

  const candidates: AcademyNoteCandidate[] = [];
  for (const mod of getAllModules()) {
    for (const lesson of mod.lessons) {
      const rawTakeaway =
        lesson.keyTakeaways.find((item) => item.trim().length > 0) ||
        lesson.sections.find((sec) => sec.callout?.type === "key-idea")?.callout?.content ||
        lesson.learningObjectives[0] ||
        "";

      const takeaway = stripInlineMarkdown(rawTakeaway);
      if (!takeaway) continue;

      const firstCheck = lesson.checkUnderstanding?.[0];
      const quickCheck: DailyQuickCheck | null =
        firstCheck &&
        firstCheck.question.trim() &&
        Array.isArray(firstCheck.options) &&
        firstCheck.options.length >= 2 &&
        firstCheck.correctIndex >= 0 &&
        firstCheck.correctIndex < firstCheck.options.length
          ? {
              question: stripInlineMarkdown(firstCheck.question),
              options: firstCheck.options.map((opt) => stripInlineMarkdown(opt)),
              correctIndex: firstCheck.correctIndex,
              explanation: stripInlineMarkdown(firstCheck.explanation || ""),
            }
          : null;

      candidates.push({
        moduleNumber: mod.number,
        moduleSlug: mod.slug,
        moduleTitle: mod.title,
        lessonSlug: lesson.slug,
        lessonTitle: lesson.title,
        readingTimeMinutes: lesson.readingTimeMinutes,
        takeaway,
        quickCheck,
        href: `/academy/${mod.slug}/${lesson.slug}`,
      });
    }
  }

  cachedCandidates = candidates;
  return candidates;
}

export function getDailyAcademyNote(dateKey?: string): DailyAcademyNote | null {
  const candidates = getCandidates();
  if (candidates.length === 0) return null;

  const resolvedDateKey = dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : getAddisDateKey();

  const index = hashDateKey(resolvedDateKey) % candidates.length;
  return {
    dateKey: resolvedDateKey,
    ...candidates[index],
  };
}
