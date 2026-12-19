import {
  fetchClinicalTrials,
  normalizeClinicalTrialStudy,
  ClinicalTrialsApiError,
} from "./clinicalTrials";
import { fetchPubMedPapers, PubMedApiError } from "./pubmed";
import {
  fetchScholarXivPapers,
  normalizePubMedPaper,
  normalizeScholarXivPaper,
  type LiteraturePaper,
  type LiteratureSearchSource,
  type LiteratureSource,
} from "./scholarxiv";

export interface SourceQueryStatus {
  ok: boolean;
  count: number;
  error?: string;
}

export interface UnifiedLiteratureCursors {
  clinicaltrials: { nextPageToken: string | null; hasMore: boolean };
  pubmed: { nextPage: number | null; hasMore: boolean };
  scholarxiv: { nextPage: number | null; hasMore: boolean };
}

export interface UnifiedLiteratureSearchResult {
  papers: LiteraturePaper[];
  nextPageToken: string | null;
  pagination: {
    page: number;
    hasMore: boolean;
    nextPage: number | null;
    nextPageToken: string | null;
    cursors?: UnifiedLiteratureCursors;
  };
  sourceStatuses: Partial<Record<LiteratureSource, SourceQueryStatus>>;
  warnings: string[];
}

export class LiteratureSearchUpstreamError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter?: string | null
  ) {
    super(message);
    this.name = "LiteratureSearchUpstreamError";
  }
}

export function parseLiteratureSearchSource(
  value?: string | null
): LiteratureSearchSource | null {
  if (!value) return "scholarxiv";
  const normalized = value.trim().toLowerCase();
  if (normalized === "all") return "all";
  if (normalized === "scholarxiv") return "scholarxiv";
  if (normalized === "pubmed") return "pubmed";
  if (
    normalized === "clinicaltrials" ||
    normalized === "clinicaltrials.gov" ||
    normalized === "clinical-trials"
  ) {
    return "clinicaltrials";
  }
  return null;
}

export function normalizeLiteraturePaper(raw: unknown): LiteraturePaper | null {
  return (
    normalizeClinicalTrialStudy(raw) ??
    normalizePubMedPaper(raw) ??
    normalizeScholarXivPaper(raw)
  );
}

function getUpstreamErrorDetails(
  sourceLabel: string,
  err: unknown
): { message: string; status: number } {
  if (err instanceof ClinicalTrialsApiError || err instanceof PubMedApiError) {
    return { message: err.message, status: err.status };
  }
  if (err instanceof Error && err.name === "TimeoutError") {
    return {
      message: `${sourceLabel} search timed out. Please try again.`,
      status: 504,
    };
  }
  return {
    message:
      err instanceof Error && err.message
        ? err.message
        : `Could not reach ${sourceLabel}.`,
    status: 502,
  };
}

function interleaveBySource(lists: LiteraturePaper[][]): LiteraturePaper[] {
  const merged: LiteraturePaper[] = [];
  const seen = new Set<string>();
  const maxLength = Math.max(0, ...lists.map((list) => list.length));

  for (let i = 0; i < maxLength; i++) {
    for (const list of lists) {
      const item = list[i];
      if (!item || seen.has(item.arxivId)) continue;
      seen.add(item.arxivId);
      merged.push(item);
    }
  }
  return merged;
}

export interface SearchUnifiedLiteratureParams {
  source: LiteratureSearchSource;
  query?: string;
  category?: string;
  title?: string;
  condition?: string;
  status?: string;
  location?: string;
  sortBy?: "relevance" | "submittedDate";
  sortOrder?: "descending" | "ascending";
  page?: number;
  limit?: number;
  pageToken?: string | null;
  pubmedPage?: number | null;
  scholarxivPage?: number | null;
  clinicalTrialsExhausted?: boolean;
  scholarxivApiKey?: string;
  pubmedApiKey?: string;
}

export async function searchUnifiedLiterature({
  source,
  query = "",
  category = "",
  title = "",
  condition = "",
  status = "",
  location = "",
  sortBy = "relevance",
  sortOrder = "descending",
  page = 0,
  limit = 10,
  pageToken = null,
  pubmedPage = null,
  scholarxivPage = null,
  clinicalTrialsExhausted = false,
  scholarxivApiKey,
  pubmedApiKey,
}: SearchUnifiedLiteratureParams): Promise<UnifiedLiteratureSearchResult> {
  const trimmedQuery = query.trim();
  const effectiveQuery =
    trimmedQuery || (!condition.trim() && !status.trim() && !location.trim() ? "health survey data" : "");

  if (source === "clinicaltrials") {
    try {
      const result = await fetchClinicalTrials({
        query: trimmedQuery,
        condition,
        status,
        location,
        pageSize: limit,
        pageToken,
      });
      return {
        papers: result.papers,
        nextPageToken: result.nextPageToken,
        pagination: {
          page,
          hasMore: Boolean(result.nextPageToken),
          nextPage: null,
          nextPageToken: result.nextPageToken,
        },
        sourceStatuses: {
          clinicaltrials: { ok: true, count: result.papers.length },
        },
        warnings: [],
      };
    } catch (err) {
      const details = getUpstreamErrorDetails("ClinicalTrials.gov", err);
      throw new LiteratureSearchUpstreamError(details.message, details.status);
    }
  }

  if (source === "pubmed") {
    try {
      const result = await fetchPubMedPapers({
        query: trimmedQuery || "health survey data",
        page,
        limit,
        sortBy,
        apiKey: pubmedApiKey,
      });
      return {
        papers: result.papers,
        nextPageToken: null,
        pagination: {
          ...result.pagination,
          nextPageToken: null,
        },
        sourceStatuses: {
          pubmed: { ok: true, count: result.papers.length },
        },
        warnings: [],
      };
    } catch (err) {
      const details = getUpstreamErrorDetails("PubMed", err);
      throw new LiteratureSearchUpstreamError(details.message, details.status);
    }
  }

  if (source === "scholarxiv") {
    if (!scholarxivApiKey) {
      throw new LiteratureSearchUpstreamError(
        "ScholarXIV literature discovery is not configured on this server.",
        503
      );
    }
    try {
      const result = await fetchScholarXivPapers({
        query: trimmedQuery,
        category,
        title,
        page,
        limit,
        sortBy,
        sortOrder,
        apiKey: scholarxivApiKey,
      });
      return {
        papers: result.papers,
        nextPageToken: null,
        pagination: {
          ...result.pagination,
          nextPageToken: null,
        },
        sourceStatuses: {
          scholarxiv: { ok: true, count: result.papers.length },
        },
        warnings: [],
      };
    } catch (err) {
      const details = getUpstreamErrorDetails("ScholarXIV", err);
      throw new LiteratureSearchUpstreamError(details.message, details.status);
    }
  }

  // Unified "all" mode: run ClinicalTrials.gov, PubMed, and ScholarXiv in parallel via Promise.allSettled
  const perSourceLimit = Math.min(10, Math.max(4, limit));
  const shouldFetchCt = !clinicalTrialsExhausted && (Boolean(pageToken) || page === 0);
  const effectivePubMedPage = pubmedPage ?? page;
  const shouldFetchPubMed = effectivePubMedPage >= 0;
  const effectiveScholarXivPage = scholarxivPage ?? page;
  const shouldFetchScholarXiv = Boolean(scholarxivApiKey) && effectiveScholarXivPage >= 0;

  const ctPromise = shouldFetchCt
    ? fetchClinicalTrials({
        query: effectiveQuery,
        condition,
        status,
        location,
        pageSize: perSourceLimit,
        pageToken,
      })
    : Promise.resolve(null);

  const pubmedPromise = shouldFetchPubMed
    ? fetchPubMedPapers({
        query: trimmedQuery || condition.trim() || "health survey data",
        page: effectivePubMedPage,
        limit: perSourceLimit,
        sortBy,
        apiKey: pubmedApiKey,
      })
    : Promise.resolve(null);

  const scholarxivPromise = shouldFetchScholarXiv
    ? fetchScholarXivPapers({
        query: trimmedQuery || condition.trim(),
        category,
        title,
        page: effectiveScholarXivPage,
        limit: perSourceLimit,
        sortBy,
        sortOrder,
        apiKey: scholarxivApiKey!,
      })
    : Promise.resolve(null);

  const [ctSettled, pubmedSettled, scholarxivSettled] = await Promise.allSettled([
    ctPromise,
    pubmedPromise,
    scholarxivPromise,
  ]);

  const sourceStatuses: Partial<Record<LiteratureSource, SourceQueryStatus>> = {};
  const warnings: string[] = [];
  const buckets: LiteraturePaper[][] = [];
  let attemptedNetworkQueries = 0;
  let failedNetworkQueries = 0;
  let lastErrorStatus = 502;

  const cursors: UnifiedLiteratureCursors = {
    clinicaltrials: { nextPageToken: null, hasMore: false },
    pubmed: { nextPage: null, hasMore: false },
    scholarxiv: { nextPage: null, hasMore: false },
  };

  if (shouldFetchCt) {
    attemptedNetworkQueries += 1;
    if (ctSettled.status === "fulfilled" && ctSettled.value) {
      const ctRes = ctSettled.value;
      buckets.push(ctRes.papers);
      sourceStatuses.clinicaltrials = { ok: true, count: ctRes.papers.length };
      cursors.clinicaltrials = {
        nextPageToken: ctRes.nextPageToken,
        hasMore: Boolean(ctRes.nextPageToken),
      };
    } else if (ctSettled.status === "rejected") {
      failedNetworkQueries += 1;
      const err = getUpstreamErrorDetails("ClinicalTrials.gov", ctSettled.reason);
      lastErrorStatus = err.status;
      sourceStatuses.clinicaltrials = { ok: false, count: 0, error: err.message };
      warnings.push(`ClinicalTrials.gov: ${err.message}`);
    }
  }

  if (shouldFetchPubMed) {
    attemptedNetworkQueries += 1;
    if (pubmedSettled.status === "fulfilled" && pubmedSettled.value) {
      const pmRes = pubmedSettled.value;
      buckets.push(pmRes.papers);
      sourceStatuses.pubmed = { ok: true, count: pmRes.papers.length };
      cursors.pubmed = {
        nextPage: pmRes.pagination.nextPage,
        hasMore: pmRes.pagination.hasMore,
      };
    } else if (pubmedSettled.status === "rejected") {
      failedNetworkQueries += 1;
      const err = getUpstreamErrorDetails("PubMed", pubmedSettled.reason);
      lastErrorStatus = err.status;
      sourceStatuses.pubmed = { ok: false, count: 0, error: err.message };
      warnings.push(`PubMed: ${err.message}`);
    }
  }

  if (shouldFetchScholarXiv) {
    attemptedNetworkQueries += 1;
    if (scholarxivSettled.status === "fulfilled" && scholarxivSettled.value) {
      const sxRes = scholarxivSettled.value;
      buckets.push(sxRes.papers);
      sourceStatuses.scholarxiv = { ok: true, count: sxRes.papers.length };
      cursors.scholarxiv = {
        nextPage: sxRes.pagination.nextPage,
        hasMore: sxRes.pagination.hasMore,
      };
    } else if (scholarxivSettled.status === "rejected") {
      failedNetworkQueries += 1;
      const err = getUpstreamErrorDetails("ScholarXIV", scholarxivSettled.reason);
      lastErrorStatus = err.status;
      sourceStatuses.scholarxiv = { ok: false, count: 0, error: err.message };
      warnings.push(`ScholarXIV: ${err.message}`);
    }
  } else if (!scholarxivApiKey) {
    sourceStatuses.scholarxiv = {
      ok: false,
      count: 0,
      error: "ScholarXIV API key is not configured on this server.",
    };
  }

  if (attemptedNetworkQueries > 0 && failedNetworkQueries === attemptedNetworkQueries) {
    throw new LiteratureSearchUpstreamError(
      warnings.join(" | ") || "All literature sources failed to respond.",
      lastErrorStatus
    );
  }

  const papers = interleaveBySource(buckets);
  const anyHasMore =
    cursors.clinicaltrials.hasMore ||
    cursors.pubmed.hasMore ||
    cursors.scholarxiv.hasMore;
  const numericNext =
    cursors.pubmed.nextPage ?? cursors.scholarxiv.nextPage ?? null;

  return {
    papers,
    nextPageToken: cursors.clinicaltrials.nextPageToken,
    pagination: {
      page,
      hasMore: anyHasMore,
      nextPage: numericNext,
      nextPageToken: cursors.clinicaltrials.nextPageToken,
      cursors,
    },
    sourceStatuses,
    warnings,
  };
}
