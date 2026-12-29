import test from "node:test";
import assert from "node:assert/strict";
import {
  appendOperationalizedCsvColumns,
  buildFilteredCsv,
  buildStarterScriptForStudy,
  buildTemplateScriptForStudy,
  GRAPH_TYPE_OPTIONS,
  inferDefaultMapping,
  parseCsvPreview,
  parseCsvTable,
  reconcileMappingForTemplate,
  recommendTemplateForStudy,
  stripCodebookComments,
} from "../lib/graphStudyDataset";

test("stripCodebookComments removes leading # metadata lines before CSV header", () => {
  const raw = [
    "# TINAT DE-IDENTIFIED DATA EXPORT",
    "# Study Title: Maternal Health",
    "",
    '"Respondent Code","Age Band","Satisfaction"',
    '"resp_1","25-34","5"',
  ].join("\n");

  const stripped = stripCodebookComments(raw);
  assert.ok(stripped.startsWith('"Respondent Code","Age Band","Satisfaction"'));
  assert.equal(stripped.split("\n").length, 2);
});

test("parseCsvPreview detects numeric and categorical study columns while ignoring metadata", () => {
  const csv = [
    '"Respondent Code","Submitted At","Region","Age Score","Notes [FREE_TEXT_NEEDS_REVIEW]"',
    '"r1","2026-12-01","Addis Ababa","42","Some free text"',
    '"r2","2026-12-02","Oromia","38","More notes"',
  ].join("\n");

  const preview = parseCsvPreview(csv);
  assert.equal(preview.rowCount, 2);
  assert.deepEqual(preview.numericColumns, ["Age Score"]);
  assert.deepEqual(preview.categoricalColumns, ["Region"]);
});

test("buildStarterScriptForStudy produces valid scripts using detected study columns", () => {
  const script = buildStarterScriptForStudy("Maternal Study", {
    headers: ["Respondent Code", "Region", "Age Score"],
    rows: [["r1", "Addis Ababa", "42"]],
    rowCount: 12,
    numericColumns: ["Age Score"],
    categoricalColumns: ["Region"],
  });

  assert.match(script, /pd\.read_csv\("\/dataset\.csv"\)/);
  assert.match(script, /"Region"/);
  assert.match(script, /"Age Score"/);
});

test("buildTemplateScriptForStudy generates distinct scripts for every graph type", () => {
  const csv = [
    "group,region,week,score",
    "Control,Addis,1,18.2",
    "Control,Oromia,2,19.4",
    "Intervention,Addis,1,21.0",
    "Intervention,Oromia,2,25.5",
  ].join("\n");
  const preview = parseCsvPreview(csv);

  assert.equal(recommendTemplateForStudy(preview), "line");
  assert.equal(GRAPH_TYPE_OPTIONS.length, 9);

  const expectedPatterns: Record<string, RegExp> = {
    bar: /kind="barh"/,
    grouped_bar: /pd\.crosstab|kind="bar"/,
    line: /ax\.plot\(/,
    area: /ax\.fill_between\(/,
    hist: /ax\.hist\(/,
    box: /ax\.boxplot\(/,
    scatter: /ax\.scatter\(/,
    pie: /ax\.pie\(/,
    heatmap: /ax\.imshow\(/,
  };

  for (const option of GRAPH_TYPE_OPTIONS) {
    const mapping = inferDefaultMapping(option.id, preview);
    const script = buildTemplateScriptForStudy(option.id, "Clinical Trial", preview, mapping);
    assert.match(script, /pd\.read_csv\("\/dataset\.csv"\)/, `${option.id} reads /dataset.csv`);
    assert.match(
      script,
      expectedPatterns[option.id],
      `${option.id} generates expected matplotlib call`
    );
  }
});

test("buildTemplateScriptForStudy respects explicit custom column mapping", () => {
  const preview = parseCsvPreview(
    ["group,region,age,score", "Control,Addis,24,78", "Intervention,Oromia,31,84"].join("\n")
  );
  const script = buildTemplateScriptForStudy("scatter", "Custom Plot", preview, {
    xCol: "age",
    yCol: "score",
    groupCol: "region",
  });

  assert.match(script, /"age"/);
  assert.match(script, /"score"/);
  assert.match(script, /"region"/);
});

test("parseCsvTable and buildFilteredCsv slice arbitrary rows and columns cleanly", () => {
  const rawCsv = [
    'group,region,score',
    'Control,"Addis, Bole",18.2',
    'Intervention,Oromia,24.5',
    'Control,Tigray,19.1',
  ].join("\n");

  const full = parseCsvTable(rawCsv);
  assert.equal(full.rows.length, 3);
  assert.deepEqual(full.headers, ["group", "region", "score"]);

  const filtered = buildFilteredCsv(rawCsv, ["region", "score"], [0, 2]);
  assert.equal(
    filtered,
    ['region,score', '"Addis, Bole",18.2', 'Tigray,19.1'].join("\n")
  );
});

test("appendOperationalizedCsvColumns derives binned and composite score columns", () => {
  const csv = [
    '"Respondent Code","Submission Timestamp","Sleep Hours","Stress Scale"',
    '"R1","2026-12-19","8","2"',
    '"R2","2026-12-19","5","4"',
  ].join("\n");

  const updated = appendOperationalizedCsvColumns(
    csv,
    [
      { id: "q1", text: "Sleep Hours" },
      { id: "q2", text: "Stress Scale", scaleMin: 1, scaleMax: 5 },
    ],
    [
      {
        id: "r1",
        name: "Sleep Adequacy",
        kind: "numeric_bins",
        sourceQuestionId: "q1",
        bins: [
          { label: "Insufficient", min: null, max: 7 },
          { label: "Adequate", min: 7, max: null },
        ],
      },
      {
        id: "s1",
        name: "Wellbeing Score",
        kind: "composite_score",
        sourceQuestionIds: ["q1", "q2"],
        method: "mean",
        reverseQuestionIds: ["q2"],
        reverseRanges: { q2: { min: 1, max: 5 } },
      },
    ]
  );

  const parsed = parseCsvTable(updated);
  assert.deepEqual(parsed.headers, [
    "Respondent Code",
    "Submission Timestamp",
    "Sleep Hours",
    "Stress Scale",
    "Sleep Adequacy",
    "Wellbeing Score",
  ]);
  assert.deepEqual(parsed.rows[0], ["R1", "2026-12-19", "8", "2", "Adequate", "6"]);
  assert.deepEqual(parsed.rows[1], ["R2", "2026-12-19", "5", "4", "Insufficient", "3.50"]);
});

test("parseCsvPreview ignores Submission Timestamp metadata and violin defaults do not duplicate xCol into groupCol", () => {
  const csv = [
    '"Respondent Code","Submission Timestamp","Faculty","Hours Slept","Stress Score"',
    '"R1","2026-12-20T10:00:00Z","Medicine","7","4"',
    '"R2","2026-12-21T11:30:00Z","Nursing","6","6"',
  ].join("\n");

  const preview = parseCsvPreview(csv);
  assert.deepEqual(preview.categoricalColumns, ["Faculty"]);
  assert.deepEqual(preview.numericColumns, ["Hours Slept", "Stress Score"]);

  const violinMap = inferDefaultMapping("violin", preview);
  assert.equal(violinMap.xCol, "Faculty");
  assert.equal(violinMap.yCol, "Hours Slept");
  assert.equal(violinMap.groupCol, undefined);

  const histMap = inferDefaultMapping("hist", preview);
  assert.equal(histMap.xCol, "Hours Slept");
  assert.equal(histMap.yCol, undefined);
});

test("reconcileMappingForTemplate keeps compatible user selections and adapts incompatible axes", () => {
  const csv = [
    '"Respondent Code","Submission Timestamp","Faculty","Year","Hours Slept","Stress Score"',
    '"R1","2026-12-20T10:00:00Z","Medicine","Y1","7","4"',
    '"R2","2026-12-21T11:30:00Z","Nursing","Y2","6","6"',
  ].join("\n");
  const preview = parseCsvPreview(csv);

  // User manually picks Year + Stress Score on Bar, then switches to Violin Plot -> preserved!
  const violinFromBar = reconcileMappingForTemplate("violin", preview, {
    xCol: "Year",
    yCol: "Stress Score",
    groupCol: undefined,
  });
  assert.equal(violinFromBar.xCol, "Year");
  assert.equal(violinFromBar.yCol, "Stress Score");
  assert.equal(violinFromBar.groupCol, undefined);

  // Switching from Violin (categorical X) to Scatter (needs numeric X & Y) replaces X with numeric while keeping Y
  const scatterFromViolin = reconcileMappingForTemplate("scatter", preview, {
    xCol: "Year",
    yCol: "Stress Score",
    groupCol: undefined,
  });
  assert.equal(scatterFromViolin.xCol, "Hours Slept");
  assert.equal(scatterFromViolin.yCol, "Stress Score");
});
