import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { HEALTH_CATEGORIES } from "../lib/healthCategories";
import {
  DAILY_STUDY_TOPIC_QUERIES,
  clearDailyStudyCacheForTest,
  getDailyStudy,
  getDailyStudyDateKey,
  getDailyStudyPlan,
  selectDailyPaperFromPool,
} from "../lib/dailyStudy";
import { SCHOLARXIV_EXPLORE_URL, type LiteraturePaper } from "../lib/scholarxiv";

function makePaper(overrides: Partial<LiteraturePaper> & { arxivId: string; source: LiteraturePaper["source"] }): LiteraturePaper {
  return {
    title: `Sample study ${overrides.arxivId}`,
    abstract: "This study evaluates health outcomes across community clinics using structured longitudinal data collection methods.",
    authors: ["Abebe T.", "Sara M."],
    publishedAt: "2026-01-15T00:00:00Z",
    primaryCategory: null,
    categories: [],
    doi: null,
    paperUrl: `https://example.org/${overrides.arxivId}`,
    pdfUrl: `https://example.org/${overrides.arxivId}.pdf`,
    ...overrides,
  };
}

describe("Daily study discovery", () => {
  beforeEach(() => {
    clearDailyStudyCacheForTest();
  });

  it("maps every health category to a non-empty search query", () => {
    for (const category of HEALTH_CATEGORIES) {
      const q = DAILY_STUDY_TOPIC_QUERIES[category];
      assert.equal(typeof q, "string");
      assert.ok(q.trim().length > 5, `Missing query for ${category}`);
    }
  });

  it("produces deterministic plan per day and rotates across days", () => {
    const day1a = getDailyStudyPlan("2026-12-29");
    const day1b = getDailyStudyPlan("2026-12-29");
    assert.deepEqual(day1a, day1b);

    const seenTopics = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      const key = `2026-12-${String(d).padStart(2, "0")}`;
      seenTopics.add(getDailyStudyPlan(key).topic);
    }
    assert.ok(seenTopics.size >= 5, `Expected multiple topics over 28 days, got ${seenTopics.size}`);
  });

  it("formats date key in Africa/Addis_Ababa timezone", () => {
    // 2026-12-28 22:30 UTC is 2026-12-29 01:30 EAT
    const key = getDailyStudyDateKey(new Date("2026-12-28T22:30:00Z"));
    assert.equal(key, "2026-12-29");
  });

  it("prefers the rotated source and falls back cleanly when absent", () => {
    const pubmed = makePaper({ arxivId: "pubmed:1", source: "pubmed" });
    const trial = makePaper({ arxivId: "nct:NCT00000001", source: "clinicaltrials" });

    assert.equal(selectDailyPaperFromPool([pubmed, trial], "clinicaltrials", 0)?.arxivId, "nct:NCT00000001");
    assert.equal(selectDailyPaperFromPool([pubmed, trial], "scholarxiv", 0)?.arxivId, "pubmed:1");
  });

  it("caches the daily study result for the same day", async () => {
    let calls = 0;
    const mockFetcher = async () => {
      calls += 1;
      return {
        papers: [makePaper({ arxivId: "pubmed:42", source: "pubmed" })],
        nextPageToken: null,
        pagination: { page: 0, hasMore: false, nextPage: null, nextPageToken: null },
        sourceStatuses: { pubmed: { ok: true, count: 1 } },
        warnings: [],
      };
    };

    const date = new Date("2026-12-29T09:00:00Z");
    const first = await getDailyStudy({ date, fetcher: mockFetcher });
    const second = await getDailyStudy({ date, fetcher: mockFetcher });

    assert.ok(first);
    assert.deepEqual(first, second);
    assert.equal(calls, 1);
  });

  it("exposes the exact ScholarXiv explore URL", () => {
    assert.equal(SCHOLARXIV_EXPLORE_URL, "https://www.scholarxiv.com/r/mintesnot-leliso");
  });
});
