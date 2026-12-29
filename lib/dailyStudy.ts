import { HEALTH_CATEGORIES, type HealthCategory } from "./healthCategories";
import { searchUnifiedLiterature } from "./literatureSearch";
import type { LiteraturePaper, LiteratureSource } from "./scholarxiv";

export const DAILY_STUDY_TIMEZONE = "Africa/Addis_Ababa";

export const DAILY_STUDY_TOPIC_QUERIES: Record<HealthCategory, string> = {
  "Public Health": "public health intervention outcomes",
  "Clinical Research": "clinical trial patient outcomes",
  "Epidemiology & Biostatistics": "epidemiology cohort biostatistics",
  "Mental & Behavioral Health": "mental health behavioral intervention",
  "Nutrition & Dietetics": "nutrition diet health outcomes",
  "Maternal & Child Health": "maternal child health outcomes",
  "Infectious Diseases": "infectious disease surveillance treatment",
  "Non-Communicable Diseases": "non-communicable disease diabetes hypertension",
  "Medical Education & Training": "medical education clinical training",
  "Healthcare Systems & Policy": "health system policy quality care",
  "Community Health & NGOs": "community health worker program",
  "Health Technology & Digital Health": "digital health mobile health mHealth",
  "Biomedical Research": "biomedical biomarker translational research",
  "Other Health Research": "global health research methodology",
};

export interface DailyStudyResult {
  dateKey: string;
  topic: HealthCategory;
  searchQuery: string;
  paper: LiteraturePaper;
}

const SOURCE_ROTATION: readonly LiteratureSource[] = [
  "pubmed",
  "clinicaltrials",
  "scholarxiv",
];

/**
 * Returns today's calendar date string (YYYY-MM-DD) in Africa/Addis_Ababa.
 */
export function getDailyStudyDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DAILY_STUDY_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Deterministic 32-bit FNV-1a hash so the daily pick stays stable for all users
 * on a given date and changes automatically the next day.
 */
export function hashDailySeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailyStudyPlan(dateKey: string): {
  topic: HealthCategory;
  searchQuery: string;
  preferredSource: LiteratureSource;
  pickSeed: number;
} {
  const topicIndex = hashDailySeed(`${dateKey}:topic`) % HEALTH_CATEGORIES.length;
  const topic = HEALTH_CATEGORIES[topicIndex];
  const preferredSource =
    SOURCE_ROTATION[hashDailySeed(`${dateKey}:source`) % SOURCE_ROTATION.length];
  const pickSeed = hashDailySeed(`${dateKey}:paper`);
  return {
    topic,
    searchQuery: DAILY_STUDY_TOPIC_QUERIES[topic],
    preferredSource,
    pickSeed,
  };
}

export function selectDailyPaperFromPool(
  papers: LiteraturePaper[],
  preferredSource: LiteratureSource,
  pickSeed: number
): LiteraturePaper | null {
  const usable = papers.filter(
    (p) => Boolean(p?.title?.trim()) && Boolean(p?.paperUrl?.trim())
  );
  if (usable.length === 0) return null;

  const withAbstract = usable.filter((p) => p.abstract && p.abstract.trim().length >= 40);
  const pool = withAbstract.length > 0 ? withAbstract : usable;

  const preferredPool = pool.filter((p) => p.source === preferredSource);
  const finalPool = preferredPool.length > 0 ? preferredPool : pool;

  return finalPool[pickSeed % finalPool.length] ?? null;
}

// Module-level daily cache + in-flight deduplication + short negative cache
const cache = new Map<string, DailyStudyResult>();
const inflight = new Map<string, Promise<DailyStudyResult | null>>();
let lastFailure: { dateKey: string; expiresAt: number } | null = null;
const FAILURE_COOLDOWN_MS = 5 * 60 * 1000;

export function clearDailyStudyCacheForTest(): void {
  cache.clear();
  inflight.clear();
  lastFailure = null;
}

export async function getDailyStudy(options?: {
  date?: Date;
  scholarxivApiKey?: string;
  pubmedApiKey?: string;
  fetcher?: typeof searchUnifiedLiterature;
}): Promise<DailyStudyResult | null> {
  const dateKey = getDailyStudyDateKey(options?.date);
  const cached = cache.get(dateKey);
  if (cached) return cached;

  if (
    lastFailure &&
    lastFailure.dateKey === dateKey &&
    Date.now() < lastFailure.expiresAt
  ) {
    return null;
  }

  const existingInflight = inflight.get(dateKey);
  if (existingInflight) return existingInflight;

  const plan = getDailyStudyPlan(dateKey);
  const runSearch = options?.fetcher ?? searchUnifiedLiterature;

  const promise = (async (): Promise<DailyStudyResult | null> => {
    try {
      const searchResult = await runSearch({
        source: "all",
        query: plan.searchQuery,
        sortBy: "relevance",
        sortOrder: "descending",
        page: 0,
        limit: 8,
        scholarxivApiKey: options?.scholarxivApiKey,
        pubmedApiKey: options?.pubmedApiKey,
      });

      const picked = selectDailyPaperFromPool(
        searchResult.papers,
        plan.preferredSource,
        plan.pickSeed
      );

      if (!picked) {
        lastFailure = { dateKey, expiresAt: Date.now() + FAILURE_COOLDOWN_MS };
        return null;
      }

      const result: DailyStudyResult = {
        dateKey,
        topic: plan.topic,
        searchQuery: plan.searchQuery,
        paper: picked,
      };

      // Keep only the latest day in memory
      cache.clear();
      cache.set(dateKey, result);
      lastFailure = null;
      return result;
    } catch {
      lastFailure = { dateKey, expiresAt: Date.now() + FAILURE_COOLDOWN_MS };
      return null;
    } finally {
      inflight.delete(dateKey);
    }
  })();

  inflight.set(dateKey, promise);
  return promise;
}
