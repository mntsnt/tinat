import type { ClinicalTrialMetadata, LiteraturePaper } from "./scholarxiv";

export const CLINICAL_TRIALS_API_URL = "https://clinicaltrials.gov/api/v2/studies";

export const CLINICAL_TRIALS_FIELDS = [
  "NCTId",
  "BriefTitle",
  "OfficialTitle",
  "OverallStatus",
  "Phase",
  "Condition",
  "InterventionName",
  "LeadSponsorName",
  "StartDate",
  "PrimaryCompletionDate",
  "BriefSummary",
  "LocationCountry",
] as const;

export const CLINICAL_TRIAL_STATUS_OPTIONS = [
  { value: "", label: "All Recruitment Statuses" },
  { value: "RECRUITING", label: "Recruiting" },
  { value: "NOT_YET_RECRUITING", label: "Not Yet Recruiting" },
  { value: "ENROLLING_BY_INVITATION", label: "Enrolling by Invitation" },
  { value: "ACTIVE_NOT_RECRUITING", label: "Active, Not Recruiting" },
  { value: "COMPLETED", label: "Completed" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "TERMINATED", label: "Terminated" },
  { value: "WITHDRAWN", label: "Withdrawn" },
  { value: "UNKNOWN", label: "Unknown" },
] as const;

const NCT_ID_PATTERN = /^NCT\d{8}$/i;
const CLINICAL_TRIAL_ID_PREFIX = "nct:";

export interface FetchClinicalTrialsParams {
  query?: string;
  condition?: string;
  status?: string;
  location?: string;
  pageSize?: number;
  pageToken?: string | null;
}

export interface ClinicalTrialsSearchResult {
  papers: LiteraturePaper[];
  nextPageToken: string | null;
  pagination: {
    page: number;
    hasMore: boolean;
    nextPage: number | null;
    nextPageToken: string | null;
  };
}

export class ClinicalTrialsApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ClinicalTrialsApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function cleanStringList(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const cleaned = cleanText(item, maxLength);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function extractYearFromDate(dateValue?: string | null): number | null {
  if (typeof dateValue !== "string") return null;
  const match = dateValue.trim().match(/^(\d{4})/);
  if (!match) return null;
  const year = Number(match[1]);
  return Number.isSafeInteger(year) && year >= 1900 && year <= 2200 ? year : null;
}

export function parseClinicalTrialStartDate(dateValue?: string | null): string | null {
  if (typeof dateValue !== "string") return null;
  const trimmed = dateValue.trim();
  if (!trimmed) return null;

  if (/^\d{4}$/.test(trimmed)) {
    const iso = `${trimmed}-01-01T00:00:00.000Z`;
    return Number.isNaN(Date.parse(iso)) ? null : iso;
  }
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    const iso = `${trimmed}-01T00:00:00.000Z`;
    return Number.isNaN(Date.parse(iso)) ? null : iso;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const iso = `${trimmed}T00:00:00.000Z`;
    return Number.isNaN(Date.parse(iso)) ? null : iso;
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

export function formatClinicalTrialPhaseLabel(phaseCode: string): string {
  const normalized = phaseCode.trim().toUpperCase();
  if (!normalized || normalized === "NA" || normalized === "N/A") return "";
  if (normalized === "EARLY_PHASE1") return "Early Phase 1";
  const match = normalized.match(/^PHASE(\d)$/);
  if (match) return `Phase ${match[1]}`;
  return phaseCode.trim();
}

export function formatClinicalTrialPhases(phases?: string[] | null): string[] {
  if (!Array.isArray(phases)) return [];
  return Array.from(
    new Set(phases.map(formatClinicalTrialPhaseLabel).filter(Boolean))
  );
}

export function normalizeClinicalTrialStudy(value: unknown): LiteraturePaper | null {
  if (!isRecord(value)) return null;

  // Case 1: Upstream ClinicalTrials.gov REST v2 shape (`protocolSection`)
  if (isRecord(value.protocolSection)) {
    const section = value.protocolSection;
    const identification = isRecord(section.identificationModule) ? section.identificationModule : {};
    const statusModule = isRecord(section.statusModule) ? section.statusModule : {};
    const sponsorModule = isRecord(section.sponsorCollaboratorsModule)
      ? section.sponsorCollaboratorsModule
      : {};
    const leadSponsor = isRecord(sponsorModule.leadSponsor) ? sponsorModule.leadSponsor : {};
    const descriptionModule = isRecord(section.descriptionModule) ? section.descriptionModule : {};
    const conditionsModule = isRecord(section.conditionsModule) ? section.conditionsModule : {};
    const designModule = isRecord(section.designModule) ? section.designModule : {};
    const armsModule = isRecord(section.armsInterventionsModule)
      ? section.armsInterventionsModule
      : {};
    const contactsModule = isRecord(section.contactsLocationsModule)
      ? section.contactsLocationsModule
      : {};

    const rawNctId = cleanText(identification.nctId, 20).toUpperCase();
    if (!NCT_ID_PATTERN.test(rawNctId)) return null;

    const briefTitle = cleanText(identification.briefTitle, 1000);
    const officialTitle = cleanText(identification.officialTitle, 1000) || null;
    const title = briefTitle || officialTitle || "";
    if (!title) return null;

    const status = cleanText(statusModule.overallStatus, 80).toUpperCase() || null;
    const startDate = isRecord(statusModule.startDateStruct)
      ? cleanText(statusModule.startDateStruct.date, 40) || null
      : null;
    const primaryCompletionDate = isRecord(statusModule.primaryCompletionDateStruct)
      ? cleanText(statusModule.primaryCompletionDateStruct.date, 40) || null
      : null;

    const sponsor = cleanText(leadSponsor.name, 300) || null;
    const briefSummary =
      typeof descriptionModule.briefSummary === "string"
        ? descriptionModule.briefSummary.trim().slice(0, 20000)
        : "";
    const conditions = cleanStringList(conditionsModule.conditions, 50, 200);
    const rawPhases = cleanStringList(designModule.phases, 10, 40);
    const phaseLabels = formatClinicalTrialPhases(rawPhases);
    const interventions = Array.isArray(armsModule.interventions)
      ? cleanStringList(
          armsModule.interventions.map((item) =>
            isRecord(item) ? item.name : typeof item === "string" ? item : ""
          ),
          50,
          250
        )
      : [];
    const locations = Array.isArray(contactsModule.locations)
      ? cleanStringList(
          contactsModule.locations.map((loc) =>
            isRecord(loc) ? loc.country : typeof loc === "string" ? loc : ""
          ),
          100,
          120
        )
      : [];

    const year = extractYearFromDate(startDate);
    const publishedAt = parseClinicalTrialStartDate(startDate);
    const url = `https://clinicaltrials.gov/study/${rawNctId}`;
    const metadata: ClinicalTrialMetadata = {
      status,
      phase: rawPhases,
      conditions,
      interventions,
      locations,
      officialTitle,
      startDate,
      primaryCompletionDate,
    };

    return {
      id: rawNctId,
      arxivId: `${CLINICAL_TRIAL_ID_PREFIX}${rawNctId}`,
      source: "clinicaltrials",
      title,
      authorsOrSponsor: sponsor || "Sponsor not listed",
      authors: sponsor ? [sponsor] : [],
      year,
      publishedAt,
      abstract: briefSummary || officialTitle || "",
      primaryCategory: phaseLabels.join(" / ") || status || "Clinical Trial",
      categories: conditions,
      doi: null,
      url,
      paperUrl: url,
      pdfUrl: "",
      metadata,
    };
  }

  // Case 2: Already-normalized payload submitted back from the Tinat UI
  const rawArxivId = cleanText(value.arxivId, 30);
  const rawId = cleanText(value.id, 30);
  const candidateId = rawArxivId.toLowerCase().startsWith(CLINICAL_TRIAL_ID_PREFIX)
    ? rawArxivId.slice(CLINICAL_TRIAL_ID_PREFIX.length)
    : rawId || rawArxivId;
  const nctId = candidateId.toUpperCase();
  if (!NCT_ID_PATTERN.test(nctId)) return null;

  const title = cleanText(value.title, 1000);
  if (!title) return null;

  const abstract =
    typeof value.abstract === "string" ? value.abstract.trim().slice(0, 20000) : "";
  const rawAuthors = cleanStringList(value.authors, 100, 300);
  const sponsorText = cleanText(value.authorsOrSponsor, 300);
  const authors =
    rawAuthors.length > 0
      ? rawAuthors
      : sponsorText && sponsorText !== "Sponsor not listed"
        ? [sponsorText]
        : [];
  const authorsOrSponsor = sponsorText || authors[0] || "Sponsor not listed";

  const publishedAt =
    typeof value.publishedAt === "string" && !Number.isNaN(Date.parse(value.publishedAt))
      ? new Date(value.publishedAt).toISOString()
      : null;

  const rawMetadata = isRecord(value.metadata) ? value.metadata : null;
  const status = rawMetadata ? cleanText(rawMetadata.status, 80).toUpperCase() || null : null;
  const phase = rawMetadata ? cleanStringList(rawMetadata.phase, 10, 40) : [];
  const conditions = rawMetadata
    ? cleanStringList(rawMetadata.conditions, 50, 200)
    : cleanStringList(value.categories, 50, 200);
  const interventions = rawMetadata ? cleanStringList(rawMetadata.interventions, 50, 250) : [];
  const locations = rawMetadata ? cleanStringList(rawMetadata.locations, 100, 120) : [];
  const startDate = rawMetadata ? cleanText(rawMetadata.startDate, 40) || null : null;
  const primaryCompletionDate = rawMetadata
    ? cleanText(rawMetadata.primaryCompletionDate, 40) || null
    : null;
  const officialTitle = rawMetadata ? cleanText(rawMetadata.officialTitle, 1000) || null : null;

  const year =
    typeof value.year === "number" && Number.isSafeInteger(value.year)
      ? value.year
      : extractYearFromDate(startDate) ??
        (publishedAt ? new Date(publishedAt).getUTCFullYear() : null);

  const phaseLabels = formatClinicalTrialPhases(phase);
  const primaryCategory =
    cleanText(value.primaryCategory, 200) ||
    phaseLabels.join(" / ") ||
    status ||
    "Clinical Trial";
  const url = `https://clinicaltrials.gov/study/${nctId}`;

  return {
    id: nctId,
    arxivId: `${CLINICAL_TRIAL_ID_PREFIX}${nctId}`,
    source: "clinicaltrials",
    title,
    authorsOrSponsor,
    authors,
    year,
    publishedAt,
    abstract,
    primaryCategory,
    categories: conditions,
    doi: null,
    url,
    paperUrl: url,
    pdfUrl: "",
    metadata: {
      status,
      phase,
      conditions,
      interventions,
      locations,
      officialTitle,
      startDate,
      primaryCompletionDate,
    },
  };
}

export async function fetchClinicalTrials({
  query = "",
  condition = "",
  status = "",
  location = "",
  pageSize = 10,
  pageToken = null,
}: FetchClinicalTrialsParams = {}): Promise<ClinicalTrialsSearchResult> {
  const term = query.trim();
  const cond = condition.trim();
  const overallStatus = status.trim();
  const locn = location.trim();

  if (term.length > 300 || cond.length > 300 || locn.length > 300) {
    throw new ClinicalTrialsApiError("Search filters must be 300 characters or fewer.", 400);
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 25) {
    throw new ClinicalTrialsApiError("Result limit is invalid.", 400);
  }
  if (pageToken && pageToken.length > 500) {
    throw new ClinicalTrialsApiError("Invalid pageToken.", 400);
  }

  const searchParams = new URLSearchParams({
    fields: CLINICAL_TRIALS_FIELDS.join(","),
    pageSize: String(pageSize),
  });

  if (term) {
    searchParams.set("query.term", term);
  } else if (!cond && !overallStatus && !locn) {
    searchParams.set("query.term", "health");
  }
  if (cond) searchParams.set("query.cond", cond);
  if (overallStatus) searchParams.set("filter.overallStatus", overallStatus);
  if (locn) searchParams.set("query.locn", locn);
  if (pageToken?.trim()) searchParams.set("pageToken", pageToken.trim());

  const url = new URL(CLINICAL_TRIALS_API_URL);
  url.search = searchParams.toString();

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    if (response.status === 429) {
      throw new ClinicalTrialsApiError(
        "ClinicalTrials.gov search is rate limited. Please try again shortly.",
        429
      );
    }
    if (response.status === 400) {
      throw new ClinicalTrialsApiError(
        "ClinicalTrials.gov rejected one or more search parameters.",
        400
      );
    }
    throw new ClinicalTrialsApiError(
      `ClinicalTrials.gov returned an HTTP ${response.status} response.`,
      502
    );
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!isRecord(payload) || !Array.isArray(payload.studies)) {
    throw new ClinicalTrialsApiError(
      "ClinicalTrials.gov returned an unexpected response format.",
      502
    );
  }

  const papers = payload.studies
    .map(normalizeClinicalTrialStudy)
    .filter((item): item is LiteraturePaper => item !== null);
  const nextPageToken =
    typeof payload.nextPageToken === "string" && payload.nextPageToken.trim()
      ? payload.nextPageToken.trim()
      : null;

  return {
    papers,
    nextPageToken,
    pagination: {
      page: 0,
      hasMore: Boolean(nextPageToken),
      nextPage: null,
      nextPageToken,
    },
  };
}

function escapeCsvCell(value: string): string {
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safeValue)
    ? `"${safeValue.replace(/"/g, '""')}"`
    : safeValue;
}

export function exportClinicalTrialsToCsv(trials: LiteraturePaper[]): string {
  const headers = [
    "nct_id",
    "title",
    "official_title",
    "sponsor",
    "status",
    "phase",
    "start_year",
    "start_date",
    "primary_completion_date",
    "conditions",
    "interventions",
    "locations",
    "url",
    "summary",
  ];

  const rows = trials
    .filter((trial) => trial.source === "clinicaltrials")
    .map((trial) => {
      const nctId = trial.id || trial.arxivId.replace(/^nct:/i, "");
      const meta = trial.metadata;
      const phases = formatClinicalTrialPhases(meta?.phase);
      const phaseText =
        phases.length > 0
          ? phases.join(" / ")
          : meta?.phase?.length
            ? meta.phase.join(" / ")
            : "";
      const startYear =
        trial.year ??
        (trial.publishedAt ? new Date(trial.publishedAt).getUTCFullYear() : "");

      const values = [
        nctId,
        trial.title,
        meta?.officialTitle || "",
        trial.authorsOrSponsor || trial.authors.join("; "),
        meta?.status || "",
        phaseText,
        startYear ? String(startYear) : "",
        meta?.startDate || (trial.publishedAt ? trial.publishedAt.slice(0, 10) : ""),
        meta?.primaryCompletionDate || "",
        (meta?.conditions ?? trial.categories).join("; "),
        (meta?.interventions ?? []).join("; "),
        (meta?.locations ?? []).join("; "),
        trial.url || trial.paperUrl,
        trial.abstract,
      ];

      return values.map((val) => escapeCsvCell(val)).join(",");
    });

  return [headers.join(","), ...rows].join("\n");
}
