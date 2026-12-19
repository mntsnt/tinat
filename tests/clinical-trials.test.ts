import assert from "node:assert/strict";
import test from "node:test";
import {
  CLINICAL_TRIALS_FIELDS,
  ClinicalTrialsApiError,
  exportClinicalTrialsToCsv,
  fetchClinicalTrials,
  formatClinicalTrialPhases,
  normalizeClinicalTrialStudy,
} from "../lib/clinicalTrials";
import {
  LiteratureSearchUpstreamError,
  normalizeLiteraturePaper,
  parseLiteratureSearchSource,
  searchUnifiedLiterature,
} from "../lib/literatureSearch";
import {
  generateApaCitation,
  generateBibtex,
  generateChicagoCitation,
  generateMlaCitation,
  generateStudyRationaleSnippet,
  getLiteratureIdentifier,
  getLiteraturePaperLinks,
  getLiteratureSource,
  isLiteratureIdentifier,
} from "../lib/scholarxiv";

test("normalizes ClinicalTrials.gov REST v2 studies into unified literature schema", () => {
  const trial = normalizeClinicalTrialStudy({
    protocolSection: {
      identificationModule: {
        nctId: "NCT04852770",
        briefTitle: "Malaria Chemoprevention Effectiveness Trial",
        officialTitle: "Community Trial of Seasonal Malaria Chemoprevention in East Africa",
      },
      statusModule: {
        overallStatus: "RECRUITING",
        startDateStruct: { date: "2024-03-15" },
        primaryCompletionDateStruct: { date: "2026-11-30" },
      },
      sponsorCollaboratorsModule: {
        leadSponsor: { name: "Addis Ababa Research Consortium" },
      },
      descriptionModule: {
        briefSummary: "Evaluating seasonal malaria chemoprevention coverage and outcomes.",
      },
      conditionsModule: {
        conditions: ["Malaria", "Plasmodium Falciparum"],
      },
      designModule: {
        phases: ["PHASE3"],
      },
      armsInterventionsModule: {
        interventions: [{ name: "Sulfadoxine-Pyrimethamine" }, { name: "Amodiaquine" }],
      },
      contactsLocationsModule: {
        locations: [{ country: "Ethiopia" }, { country: "Kenya" }, { country: "Ethiopia" }],
      },
    },
  });

  assert.ok(trial);
  assert.equal(trial?.id, "NCT04852770");
  assert.equal(trial?.arxivId, "nct:NCT04852770");
  assert.equal(trial?.source, "clinicaltrials");
  assert.equal(trial?.title, "Malaria Chemoprevention Effectiveness Trial");
  assert.equal(trial?.authorsOrSponsor, "Addis Ababa Research Consortium");
  assert.deepEqual(trial?.authors, ["Addis Ababa Research Consortium"]);
  assert.equal(trial?.year, 2024);
  assert.equal(trial?.publishedAt, "2024-03-15T00:00:00.000Z");
  assert.equal(trial?.abstract, "Evaluating seasonal malaria chemoprevention coverage and outcomes.");
  assert.equal(trial?.url, "https://clinicaltrials.gov/study/NCT04852770");
  assert.equal(trial?.paperUrl, "https://clinicaltrials.gov/study/NCT04852770");
  assert.deepEqual(trial?.metadata, {
    status: "RECRUITING",
    phase: ["PHASE3"],
    conditions: ["Malaria", "Plasmodium Falciparum"],
    interventions: ["Sulfadoxine-Pyrimethamine", "Amodiaquine"],
    locations: ["Ethiopia", "Kenya"],
    officialTitle: "Community Trial of Seasonal Malaria Chemoprevention in East Africa",
    startDate: "2024-03-15",
    primaryCompletionDate: "2026-11-30",
  });
  assert.deepEqual(formatClinicalTrialPhases(trial?.metadata?.phase), ["Phase 3"]);

  // Identifier helpers work with both nct: prefix and bare NCT ID
  assert.equal(getLiteratureSource("nct:NCT04852770"), "clinicaltrials");
  assert.equal(getLiteratureSource("NCT04852770"), "clinicaltrials");
  assert.equal(isLiteratureIdentifier("nct:NCT04852770"), true);
  assert.equal(isLiteratureIdentifier("NCT04852770"), true);
  assert.equal(getLiteratureIdentifier("nct:NCT04852770"), "NCT04852770");
  assert.deepEqual(getLiteraturePaperLinks("nct:NCT04852770"), {
    source: "clinicaltrials",
    paperUrl: "https://clinicaltrials.gov/study/NCT04852770",
    pdfUrl: "",
  });

  // Invalid identifiers / missing title rejected
  assert.equal(
    normalizeClinicalTrialStudy({
      protocolSection: {
        identificationModule: { nctId: "BAD_ID", briefTitle: "Invalid" },
      },
    }),
    null
  );
  assert.equal(
    normalizeLiteraturePaper({ ...trial, title: "Still Valid" })?.arxivId,
    "nct:NCT04852770"
  );
});

test("generates APA, MLA, BibTeX, and Chicago citations for ClinicalTrials.gov records", () => {
  const trial = normalizeClinicalTrialStudy({
    protocolSection: {
      identificationModule: {
        nctId: "NCT04852770",
        briefTitle: "Maternal Nutrition Cohort Study",
      },
      statusModule: {
        overallStatus: "COMPLETED",
        startDateStruct: { date: "2023-06" },
      },
      sponsorCollaboratorsModule: {
        leadSponsor: { name: "Ethiopian Public Health Institute" },
      },
      descriptionModule: {
        briefSummary: "Cohort trial examining maternal iron supplementation.",
      },
    },
  });
  assert.ok(trial);

  const apa = generateApaCitation(trial);
  const mla = generateMlaCitation(trial);
  const bibtex = generateBibtex(trial);
  const chicago = generateChicagoCitation(trial);
  const rationale = generateStudyRationaleSnippet(trial);

  for (const text of [apa, mla, bibtex, chicago, rationale]) {
    assert.match(text, /NCT04852770/);
    assert.match(text, /Ethiopian Public Health Institute/);
    assert.match(text, /Maternal Nutrition Cohort Study/);
    assert.match(text, /2023/);
    assert.match(text, /https:\/\/clinicaltrials\.gov\/study\/NCT04852770/);
  }
  assert.match(bibtex, /^@misc\{/);
  assert.match(bibtex, /howpublished = \{ClinicalTrials\.gov\}/);
});

test("fetchClinicalTrials maps query, condition, status, location, fields, and pageToken", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requestedUrls.push(url);
    return new Response(
      JSON.stringify({
        studies: [
          {
            protocolSection: {
              identificationModule: {
                nctId: "NCT06148792",
                briefTitle: "Vivax Malaria Dose Study",
              },
              statusModule: {
                overallStatus: "RECRUITING",
                startDateStruct: { date: "2024-05-10" },
              },
              sponsorCollaboratorsModule: {
                leadSponsor: { name: "Menzies School of Health Research" },
              },
              descriptionModule: { briefSummary: "Dose comparison in malaria patients." },
              conditionsModule: { conditions: ["Vivax Malaria"] },
              designModule: { phases: ["PHASE3"] },
              armsInterventionsModule: { interventions: [{ name: "Tafenoquine" }] },
              contactsLocationsModule: { locations: [{ country: "Ethiopia" }] },
            },
          },
        ],
        nextPageToken: "TOKEN_PAGE_2",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const res = await fetchClinicalTrials({
      query: "tafenoquine",
      condition: "Malaria",
      status: "RECRUITING",
      location: "Ethiopia",
      pageSize: 12,
      pageToken: "TOKEN_PAGE_1",
    });

    assert.equal(requestedUrls.length, 1);
    const params = requestedUrls[0].searchParams;
    assert.equal(params.get("query.term"), "tafenoquine");
    assert.equal(params.get("query.cond"), "Malaria");
    assert.equal(params.get("filter.overallStatus"), "RECRUITING");
    assert.equal(params.get("query.locn"), "Ethiopia");
    assert.equal(params.get("pageSize"), "12");
    assert.equal(params.get("pageToken"), "TOKEN_PAGE_1");
    assert.equal(params.get("fields"), CLINICAL_TRIALS_FIELDS.join(","));

    assert.equal(res.papers.length, 1);
    assert.equal(res.nextPageToken, "TOKEN_PAGE_2");
    assert.equal(res.pagination.hasMore, true);
    assert.equal(res.pagination.nextPageToken, "TOKEN_PAGE_2");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchClinicalTrials surfaces rate-limit errors clearly", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 429 });
  try {
    await assert.rejects(
      fetchClinicalTrials({ query: "malaria" }),
      (error: unknown) =>
        error instanceof ClinicalTrialsApiError &&
        error.status === 429 &&
        error.message.includes("rate limited")
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("unified all-source search runs in parallel and isolates failing upstream APIs", async () => {
  assert.equal(parseLiteratureSearchSource("ClinicalTrials.gov"), "clinicaltrials");
  assert.equal(parseLiteratureSearchSource("all"), "all");
  assert.equal(parseLiteratureSearchSource("unknown"), null);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.hostname === "clinicaltrials.gov") {
      return new Response(
        JSON.stringify({
          studies: [
            {
              protocolSection: {
                identificationModule: {
                  nctId: "NCT04852770",
                  briefTitle: "Trial One",
                },
                statusModule: { overallStatus: "RECRUITING", startDateStruct: { date: "2024" } },
                sponsorCollaboratorsModule: { leadSponsor: { name: "Sponsor A" } },
                descriptionModule: { briefSummary: "Summary A" },
              },
            },
          ],
          nextPageToken: "CT_NEXT",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.hostname === "eutils.ncbi.nlm.nih.gov") {
      // Simulate PubMed outage while ClinicalTrials.gov succeeds
      return new Response(null, { status: 503 });
    }
    throw new Error(`Unexpected host: ${url.hostname}`);
  };

  try {
    const result = await searchUnifiedLiterature({
      source: "all",
      query: "malaria",
      limit: 6,
    });

    assert.equal(result.papers.length, 1);
    assert.equal(result.papers[0].id, "NCT04852770");
    assert.equal(result.nextPageToken, "CT_NEXT");
    assert.equal(result.sourceStatuses.clinicaltrials?.ok, true);
    assert.equal(result.sourceStatuses.pubmed?.ok, false);
    assert.equal(result.sourceStatuses.scholarxiv?.ok, false);
    assert.ok(result.warnings.some((w) => w.includes("PubMed")));

    // When all queried providers fail, throw LiteratureSearchUpstreamError
    globalThis.fetch = async () => new Response(null, { status: 503 });
    await assert.rejects(
      searchUnifiedLiterature({ source: "all", query: "malaria" }),
      (error: unknown) => error instanceof LiteratureSearchUpstreamError
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("exportClinicalTrialsToCsv formats trial metadata for Python sandbox analysis", () => {
  const trial = normalizeClinicalTrialStudy({
    protocolSection: {
      identificationModule: {
        nctId: "NCT04852770",
        briefTitle: '=Malaria, "Phase 3" Study',
        officialTitle: "Official Trial Title",
      },
      statusModule: {
        overallStatus: "RECRUITING",
        startDateStruct: { date: "2024-02-01" },
        primaryCompletionDateStruct: { date: "2026-06-30" },
      },
      sponsorCollaboratorsModule: {
        leadSponsor: { name: "Sponsor Org" },
      },
      descriptionModule: {
        briefSummary: "Brief summary text.",
      },
      conditionsModule: {
        conditions: ["Malaria"],
      },
      designModule: {
        phases: ["PHASE3"],
      },
      armsInterventionsModule: {
        interventions: [{ name: "Drug A" }],
      },
      contactsLocationsModule: {
        locations: [{ country: "Ethiopia" }],
      },
    },
  });
  assert.ok(trial);

  const csv = exportClinicalTrialsToCsv([trial]);
  const lines = csv.split("\n");
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^nct_id,title,official_title,sponsor,status,phase,start_year,/);
  assert.match(lines[1], /^NCT04852770,"'=Malaria, ""Phase 3"" Study",Official Trial Title,Sponsor Org,RECRUITING,Phase 3,2024,2024-02-01,2026-06-30,Malaria,Drug A,Ethiopia,https:\/\/clinicaltrials\.gov\/study\/NCT04852770,Brief summary text\.$/);
});
