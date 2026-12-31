import type { LiteraturePaper } from "../scholarxiv";

export type LiteratureMode = "off" | "auto" | "on";

const EXPLICIT_LITERATURE_REGEX =
  /\b(pubmed|scholarxiv|arxiv|clinicaltrials(?:\.gov)?|clinical trials?|papers?|literature|citations?|references?|articles?|journals?|preprints?|meta-analysis|systematic review|recent studies|published studies|peer[- ]reviewed|bibliography|search\s+(?:the\s+)?(?:literature|repos?|databases?|papers?)|find\s+(?:papers?|studies|articles?|trials?))\b/i;

const GENERIC_QUERY_FILLER = [
  /\b(please|can you|could you|help me|i want you to|i need)\b/gi,
  /\b(search|find|look up|check|retrieve|pull|list|give me|show me)\b/gi,
  /\b(pubmed|scholarxiv|arxiv|clinicaltrials(?:\.gov)?|google scholar|databases?|repositories|repos?)\b/gi,
  /\b(recent|latest|new|published|peer[- ]reviewed|specific|relevant|direct|external)\b/gi,
  /\b(papers?|studies|articles?|trials?|literature|citations?|references?|links?|urls?|titles?|years?|sources?)\b/gi,
  /\b(with|exact|publication|and|for|the|from|about|on|in\s+the|between|list\s+\d+|\d+\s+specific|\(\s*\d{4}\s*[-–]\s*\d{4}\s*\)|\b\d{4}\s*[-–]\s*\d{4}\b)\b/gi,
];

export function shouldSearchLiterature(content: string, mode: LiteratureMode = "auto"): boolean {
  if (mode === "off") return false;
  if (mode === "on") return content.trim().length >= 3;
  return EXPLICIT_LITERATURE_REGEX.test(content);
}

/**
 * Turns a conversational prompt into a concise keyword query suitable for
 * PubMed, ScholarXiv, and ClinicalTrials.gov without leaking study answers.
 */
export function extractLiteratureQuery(content: string): string {
  const cleaned = GENERIC_QUERY_FILLER.reduce(
    (acc, pattern) => acc.replace(pattern, " "),
    content
  )
    .replace(/[,:;!?()[\]{}"']/g, " ")
    .replace(/\b(a|an|of|to|in|is|are|me|my|our|or|that|this|these|those)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const words = cleaned.split(" ").filter((word) => word.length >= 2).slice(0, 10);
  if (words.length >= 2) return words.join(" ").slice(0, 140);

  return content.replace(/\s+/g, " ").trim().slice(0, 120);
}

function sourceDisplayName(source: string | undefined): string {
  if (source === "clinicaltrials") return "ClinicalTrials.gov";
  if (source === "pubmed") return "PubMed";
  return "ScholarXiv";
}

export function formatLiteratureContext(query: string, papers: LiteraturePaper[]): string {
  if (papers.length === 0) return "";

  const entries = papers.slice(0, 8).map((paper, idx) => {
    const year =
      paper.year ?? (paper.publishedAt ? new Date(paper.publishedAt).getUTCFullYear() : null);
    const authors = paper.authorsOrSponsor || paper.authors?.slice(0, 3).join(", ") || "Not listed";
    const abstract = (paper.abstract || "").replace(/\s+/g, " ").trim().slice(0, 420);
    const url = paper.paperUrl || paper.url || "";
    return [
      `[${idx + 1}] Title: ${paper.title}`,
      `    Source: ${sourceDisplayName(paper.source)}${year ? ` | Year: ${year}` : ""} | Authors/Sponsor: ${authors}`,
      url ? `    URL: ${url}` : null,
      abstract ? `    Abstract: ${abstract}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  });

  return [
    `LIVE LITERATURE SEARCH RESULTS FOR QUERY: "${query}"`,
    "Only cite papers from this list when referencing external literature. Preserve exact titles, years, sources, and URLs. Do NOT invent or fabricate any additional citations, DOIs, authors, or links.",
    "",
    ...entries,
  ].join("\n");
}
