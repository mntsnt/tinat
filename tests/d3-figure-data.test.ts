import assert from "node:assert/strict";
import test from "node:test";
import { prepareD3FigureData } from "../lib/d3FigureData";
import {
  ALL_GRAPH_TYPE_OPTIONS,
  buildTemplateScriptForStudy,
  inferDefaultMapping,
  parseCsvPreview,
} from "../lib/graphStudyDataset";

const CLINICAL_CSV = [
  "group,region,week,sleep_hours,stress_score",
  "Control,Addis,1,6.5,18",
  "Control,Oromia,2,7.0,16",
  "Control,Addis,3,6.8,17",
  "Control,Oromia,4,7.2,15",
  "Intervention,Addis,1,7.4,15",
  "Intervention,Oromia,2,7.9,13",
  "Intervention,Addis,3,8.1,12",
  "Intervention,Oromia,4,8.4,11",
].join("\n");

test("prepareD3FigureData produces structured data for all 13 standard & clinical chart types", () => {
  assert.equal(ALL_GRAPH_TYPE_OPTIONS.length, 13);

  const preview = parseCsvPreview(CLINICAL_CSV);
  for (const option of ALL_GRAPH_TYPE_OPTIONS) {
    const mapping = inferDefaultMapping(option.id, preview);
    const figure = prepareD3FigureData(option.id, "Sleep Study", CLINICAL_CSV, mapping);
    assert.notEqual(figure.kind, "empty", `${option.id} should produce non-empty figure data`);
    assert.equal(figure.kind, option.id);
  }
});

test("prepareD3FigureData computes 95% CI error bars, violin density, and Bland-Altman statistics", () => {
  const ci = prepareD3FigureData("ci_errorbar", "Sleep by Group", CLINICAL_CSV, {
    xCol: "group",
    yCol: "sleep_hours",
  });
  assert.equal(ci.kind, "ci_errorbar");
  if (ci.kind === "ci_errorbar") {
    assert.equal(ci.items.length, 2);
    const intervention = ci.items.find((it) => it.label === "Intervention");
    assert.ok(intervention);
    assert.equal(intervention.n, 4);
    assert.ok(intervention.ciLow < intervention.mean && intervention.mean < intervention.ciHigh);
  }

  const violin = prepareD3FigureData("violin", "Sleep Density", CLINICAL_CSV, {
    xCol: "group",
    yCol: "sleep_hours",
  });
  assert.equal(violin.kind, "violin");
  if (violin.kind === "violin") {
    assert.equal(violin.items.length, 2);
    assert.ok(violin.items[0].density.length > 10);
  }

  const ba = prepareD3FigureData("bland_altman", "Sleep vs Stress Agreement", CLINICAL_CSV, {
    xCol: "sleep_hours",
    yCol: "stress_score",
  });
  assert.equal(ba.kind, "bland_altman");
  if (ba.kind === "bland_altman") {
    assert.equal(ba.points.length, 8);
    assert.ok(ba.lowerLoA < ba.bias && ba.bias < ba.upperLoA);
  }
});

test("prepareD3FigureData reads explicit OR / CI columns for Forest Plot and syncs Python scripts", () => {
  const forestCsv = [
    "subgroup,OR,ci_low,ci_high",
    "Urban,1.45,1.10,1.91",
    "Rural,2.10,1.42,3.10",
  ].join("\n");

  const fig = prepareD3FigureData("forest", "Adjusted Odds Ratios", forestCsv);
  assert.equal(fig.kind, "forest");
  if (fig.kind === "forest") {
    assert.equal(fig.referenceValue, 1);
    assert.equal(fig.items.length, 2);
    assert.equal(fig.items[0].estimate, 1.45);
  }

  const preview = parseCsvPreview(CLINICAL_CSV);
  for (const kind of ["ci_errorbar", "violin", "forest", "bland_altman"] as const) {
    const py = buildTemplateScriptForStudy(kind, "Trial", preview, inferDefaultMapping(kind, preview));
    assert.match(py, /pd\.read_csv\("\/dataset\.csv"\)/);
  }
});
