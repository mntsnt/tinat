import {
  normalizePubMedPaper,
  type ScholarXivPaper,
} from "./scholarxiv";

export interface FetchPubMedParams {
  query: string;
  page?: number;
  limit?: number;
  sortBy?: "relevance" | "submittedDate";
  apiKey?: string;
}

export interface PubMedSearchResult {
  papers: ScholarXivPaper[];
  pagination: {
    page: number;
    hasMore: boolean;
    nextPage: number | null;
  };
}

export class PubMedApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "PubMedApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(parseInt(code, 16))
    )
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(parseInt(code, 10))
    )
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function cleanXmlText(value: string): string {
  return decodeXml(value.replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function getXmlValue(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? cleanXmlText(match[1]) : "";
}

function parsePubDate(xml: string): string | null {
  const pubDateMatch = xml.match(/<PubDate\b[^>]*>([\s\S]*?)<\/PubDate>/i);
  if (!pubDateMatch) return null;

  const year =
    getXmlValue(pubDateMatch[1], "Year") ||
    getXmlValue(pubDateMatch[1], "MedlineDate").match(/\b\d{4}\b/)?.[0];
  if (!year) return null;

  const monthValue = getXmlValue(pubDateMatch[1], "Month");
  const monthNames: Record<string, string> = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
  };
  const month =
    monthNames[monthValue.slice(0, 3).toLowerCase()] ??
    (/^\d{1,2}$/.test(monthValue) && Number(monthValue) >= 1 && Number(monthValue) <= 12
      ? monthValue.padStart(2, "0")
      : "01");
  const dayValue = getXmlValue(pubDateMatch[1], "Day");
  const day = /^\d{1,2}$/.test(dayValue) ? dayValue.padStart(2, "0") : "01";
  const date = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function parsePubMedArticle(xml: string): ScholarXivPaper | null {
  const pmid = getXmlValue(xml, "PMID");
  const articleMatch = xml.match(/<Article\b[^>]*>([\s\S]*?)<\/Article>/i);
  const article = articleMatch?.[1] ?? xml;
  const title = getXmlValue(article, "ArticleTitle");
  const abstract = Array.from(
    article.matchAll(/<AbstractText\b[^>]*>([\s\S]*?)<\/AbstractText>/gi)
  )
    .map((match) => cleanXmlText(match[1]))
    .filter(Boolean)
    .join("\n\n");
  const authorsMatch = article.match(/<AuthorList\b[^>]*>([\s\S]*?)<\/AuthorList>/i);
  const authors = authorsMatch
    ? Array.from(authorsMatch[1].matchAll(/<Author\b[^>]*>([\s\S]*?)<\/Author>/gi))
        .map((match) => {
          const author = match[1];
          return (
            getXmlValue(author, "CollectiveName") ||
            [getXmlValue(author, "ForeName"), getXmlValue(author, "LastName")]
              .filter(Boolean)
              .join(" ")
          );
        })
        .filter(Boolean)
    : [];
  const journalMatch = article.match(/<Journal\b[^>]*>([\s\S]*?)<\/Journal>/i);
  const journal = journalMatch ? getXmlValue(journalMatch[1], "Title") : "";
  const articleIdsMatch = xml.match(/<ArticleIdList\b[^>]*>([\s\S]*?)<\/ArticleIdList>/i);
  const articleIds = articleIdsMatch?.[1] ?? "";
  const doiMatch = articleIds.match(
    /<ArticleId\b[^>]*IdType=["']doi["'][^>]*>([\s\S]*?)<\/ArticleId>/i
  );
  const pmcMatch = articleIds.match(
    /<ArticleId\b[^>]*IdType=["']pmc["'][^>]*>([\s\S]*?)<\/ArticleId>/i
  );
  const pmcId = pmcMatch ? cleanXmlText(pmcMatch[1]) : "";

  return normalizePubMedPaper({
    pmid,
    title,
    abstract,
    authors,
    publishedAt: parsePubDate(article),
    journal,
    doi: doiMatch ? cleanXmlText(doiMatch[1]) : null,
    pdfUrl: /^PMC\d+$/i.test(pmcId)
      ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcId}/`
      : "",
  });
}

async function fetchEutils(url: URL, responseType: "json" | "text"): Promise<unknown> {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    if (response.status === 429) {
      throw new PubMedApiError("PubMed search is rate limited. Please try again shortly.", 429);
    }
    throw new PubMedApiError(`PubMed returned an HTTP ${response.status} response.`, 502);
  }
  return responseType === "json" ? response.json() : response.text();
}

export async function fetchPubMedPapers({
  query,
  page = 0,
  limit = 10,
  sortBy = "relevance",
  apiKey,
}: FetchPubMedParams): Promise<PubMedSearchResult> {
  const term = query.trim();
  if (!term) throw new Error("Enter a search topic, paper title, or author.");
  if (term.length > 300) throw new Error("Search queries must be 300 characters or fewer.");
  if (!Number.isSafeInteger(page) || page < 0) throw new Error("Page must be a non-negative integer.");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 25) throw new Error("Result limit is invalid.");
  const start = page * limit;
  if (!Number.isSafeInteger(start)) throw new Error("Page is out of range.");

  const searchUrl = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");
  searchUrl.search = new URLSearchParams({
    db: "pubmed",
    term,
    retmode: "json",
    retmax: String(limit),
    retstart: String(start),
    sort: sortBy === "submittedDate" ? "pub_date" : "relevance",
    ...(apiKey ? { api_key: apiKey } : {}),
  }).toString();

  const searchPayload = await fetchEutils(searchUrl, "json");
  const searchResult =
    isRecord(searchPayload) && isRecord(searchPayload.esearchresult)
      ? searchPayload.esearchresult
      : null;
  if (!searchResult) {
    throw new Error("PubMed returned an unexpected search response.");
  }

  if (!Array.isArray(searchResult.idlist)) {
    throw new Error("PubMed returned invalid article identifiers.");
  }
  const ids = searchResult.idlist.filter(
    (id: unknown): id is string => typeof id === "string" && /^\d{1,10}$/.test(id)
  );
  const count = typeof searchResult.count === "string" ? Number(searchResult.count) : NaN;
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("PubMed returned invalid result count metadata.");
  }

  if (ids.length === 0) {
    if (start < count) {
      throw new Error("PubMed returned no article identifiers for this result page.");
    }
    return {
      papers: [],
      pagination: { page, hasMore: false, nextPage: null },
    };
  }

  const fetchUrl = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi");
  fetchUrl.search = new URLSearchParams({
    db: "pubmed",
    id: ids.join(","),
    retmode: "xml",
    ...(apiKey ? { api_key: apiKey } : {}),
  }).toString();

  const articleXml = await fetchEutils(fetchUrl, "text");
  if (typeof articleXml !== "string") {
    throw new Error("PubMed returned an invalid article response.");
  }

  const articles = Array.from(
    articleXml.matchAll(/<PubmedArticle\b[^>]*>([\s\S]*?)<\/PubmedArticle>/gi)
  )
    .map((match) => parsePubMedArticle(match[0]))
    .filter((paper): paper is ScholarXivPaper => paper !== null);
  const articlesById = new Map(
    articles.map((paper) => [paper.arxivId.slice("pubmed:".length), paper])
  );

  const hasMore = start < count && count - start > limit;
  return {
    papers: ids
      .map((id) => articlesById.get(id))
      .filter((paper): paper is ScholarXivPaper => paper !== undefined),
    pagination: {
      page,
      hasMore,
      nextPage: hasMore ? page + 1 : null,
    },
  };
}
