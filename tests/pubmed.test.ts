import assert from "node:assert/strict";
import test from "node:test";
import {
  generateApaCitation,
  generateBibtex,
  getLiteraturePaperLinks,
  normalizePubMedPaper,
} from "../lib/scholarxiv";
import { fetchPubMedPapers, PubMedApiError } from "../lib/pubmed";

test("normalizes PubMed records and creates validated PubMed and PMC links", () => {
  const paper = normalizePubMedPaper({
    pmid: "12345678",
    title: "  A Clinical Study  ",
    abstract: " Study abstract ",
    authors: [" Author One "],
    publishedAt: "2024-02-01",
    journal: "Journal of Research",
    doi: "10.1000/example",
    pdfUrl: "https://pmc.ncbi.nlm.nih.gov/articles/PMC123456/",
  });

  assert.ok(paper);
  assert.equal(paper?.arxivId, "pubmed:12345678");
  assert.equal(paper?.source, "pubmed");
  assert.equal(paper?.paperUrl, "https://pubmed.ncbi.nlm.nih.gov/12345678/");
  assert.equal(paper?.pdfUrl, "https://pmc.ncbi.nlm.nih.gov/articles/PMC123456/");
  assert.equal(paper?.primaryCategory, "Journal of Research");
  assert.match(generateApaCitation(paper), /PubMed PMID:12345678/);
  assert.match(generateBibtex(paper), /pmid = \{12345678\}/);
  assert.deepEqual(getLiteraturePaperLinks("pubmed:12345678"), {
    source: "pubmed",
    paperUrl: "https://pubmed.ncbi.nlm.nih.gov/12345678/",
    pdfUrl: "",
  });
  assert.equal(normalizePubMedPaper({ pmid: "12/34", title: "Invalid" }), null);
  assert.equal(
    normalizePubMedPaper({
      pmid: "12345678",
      title: "Paper",
      pdfUrl: "https://pmc.ncbi.nlm.nih.gov.evil/articles/PMC123/",
    })?.pdfUrl,
    ""
  );
});

test("searches PubMed with the configured key and maps article XML to paginated records", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requestedUrls.push(url);
    if (url.pathname.endsWith("/esearch.fcgi")) {
      return new Response(
        JSON.stringify({ esearchresult: { count: "21", idlist: ["12345"] } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      `<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID Version="1">12345</PMID><Article><Journal><Title>Global Health Journal</Title><JournalIssue><PubDate><Year>2022</Year><Month>Oct</Month></PubDate></JournalIssue></Journal><ArticleTitle>Health &amp; research</ArticleTitle><AuthorList><Author><LastName>Doe</LastName><ForeName>Jane</ForeName></Author></AuthorList><Abstract><AbstractText Label="BACKGROUND">First result.</AbstractText><AbstractText Label="METHODS">Second result.</AbstractText></Abstract></Article></MedlineCitation><PubmedData><ArticleIdList><ArticleId IdType="doi">10.1000/health</ArticleId><ArticleId IdType="pmc">PMC12345</ArticleId></ArticleIdList></PubmedData></PubmedArticle></PubmedArticleSet>`,
      { status: 200, headers: { "Content-Type": "application/xml" } }
    );
  };

  try {
    const result = await fetchPubMedPapers({
      query: "health research",
      page: 1,
      limit: 10,
      sortBy: "submittedDate",
      apiKey: "test-key",
    });

    assert.equal(requestedUrls.length, 2);
    assert.equal(requestedUrls[0].searchParams.get("term"), "health research");
    assert.equal(requestedUrls[0].searchParams.get("retstart"), "10");
    assert.equal(requestedUrls[0].searchParams.get("sort"), "pub_date");
    assert.equal(requestedUrls[0].searchParams.get("api_key"), "test-key");
    assert.equal(requestedUrls[1].searchParams.get("id"), "12345");
    assert.equal(result.pagination.hasMore, true);
    assert.equal(result.pagination.nextPage, 2);
    assert.equal(result.papers[0].title, "Health & research");
    assert.equal(result.papers[0].abstract, "First result.\n\nSecond result.");
    assert.deepEqual(result.papers[0].authors, ["Jane Doe"]);
    assert.equal(result.papers[0].publishedAt, "2022-10-01T00:00:00.000Z");
    assert.equal(result.papers[0].journal, "Global Health Journal");
    assert.equal(result.papers[0].doi, "10.1000/health");
    assert.equal(
      result.papers[0].pdfUrl,
      "https://pmc.ncbi.nlm.nih.gov/articles/PMC12345/"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns an empty result page without fetching article details", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    return new Response(
      JSON.stringify({ esearchresult: { count: "0", idlist: [] } }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const result = await fetchPubMedPapers({ query: "unlikely query" });
    assert.deepEqual(result, {
      papers: [],
      pagination: { page: 0, hasMore: false, nextPage: null },
    });
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("preserves PubMed rate-limit errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 429 });

  try {
    await assert.rejects(
      fetchPubMedPapers({ query: "health research" }),
      (error: unknown) =>
        error instanceof PubMedApiError &&
        error.status === 429 &&
        error.message.includes("rate limited")
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
