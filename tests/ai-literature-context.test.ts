import assert from "node:assert/strict";
import test from "node:test";
import {
  extractLiteratureQuery,
  formatLiteratureContext,
  shouldSearchLiterature,
} from "../lib/ai/literatureContext";

test("shouldSearchLiterature respects off, auto, and on modes", () => {
  const litPrompt =
    "Search PubMed, ScholarXiv, and ClinicalTrials.gov for recent studies (2022–2026) on hypertension medication adherence in Ethiopia.";
  const studyPrompt = "Summarize the descriptive findings from my active study responses.";

  assert.equal(shouldSearchLiterature(litPrompt, "off"), false);
  assert.equal(shouldSearchLiterature(litPrompt, "auto"), true);
  assert.equal(shouldSearchLiterature(studyPrompt, "auto"), false);
  assert.equal(shouldSearchLiterature(studyPrompt, "on"), true);
});

test("extractLiteratureQuery removes conversational filler cleanly", () => {
  const query = extractLiteratureQuery(
    "Search PubMed, ScholarXiv, and ClinicalTrials.gov for recent studies (2022–2026) on hypertension medication adherence in Ethiopia. List 5 specific papers with exact titles, publication years, sources, and direct links."
  );
  assert.match(query, /hypertension/i);
  assert.match(query, /medication/i);
  assert.match(query, /adherence/i);
  assert.match(query, /Ethiopia/i);
  assert.doesNotMatch(query, /ScholarXiv|PubMed|ClinicalTrials/i);
});

test("formatLiteratureContext formats exact citations and anti-hallucination instructions", () => {
  const formatted = formatLiteratureContext("hypertension adherence Ethiopia", [
    {
      id: "PMID:12345",
      arxivId: "pmid:12345",
      title: "Medication Adherence in Ethiopian Hypertension Clinics",
      abstract: "A cross-sectional study evaluating adherence.",
      authors: ["Abebe K"],
      authorsOrSponsor: "Abebe K",
      year: 2025,
      source: "pubmed",
      paperUrl: "https://pubmed.ncbi.nlm.nih.gov/12345/",
      url: "https://pubmed.ncbi.nlm.nih.gov/12345/",
      publishedAt: "2025-01-01T00:00:00.000Z",
      categories: [],
      primaryCategory: null,
      doi: null,
      pdfUrl: "",
    },
  ]);

  assert.match(formatted, /Only cite papers from this list/);
  assert.match(formatted, /Medication Adherence in Ethiopian Hypertension Clinics/);
  assert.match(formatted, /PubMed \| Year: 2025/);
  assert.match(formatted, /https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/12345\//);
});
