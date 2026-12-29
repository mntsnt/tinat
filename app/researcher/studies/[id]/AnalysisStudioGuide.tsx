"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Menu,
  Search,
  Sparkles,
  X,
} from "lucide-react";

type PracticeDataset = {
  title: string;
  description: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  tasks: string[];
  approach: string;
};

const practiceLibrary: Record<string, PracticeDataset> = {
  question: {
    title: "Clinic blood-pressure study (synthetic)",
    description: "Synthetic teaching records (n = 8) for turning a broad clinical topic into a testable question. No real participants.",
    columns: ["ID", "Tobacco exposure", "Clinic site", "Age (yrs)", "Systolic BP (mmHg)"],
    rows: [
      ["S01", "Current smoker", "Urban", 34, 142],
      ["S02", "Current smoker", "Urban", 41, 138],
      ["S03", "Current smoker", "Rural", 49, 146],
      ["S04", "Current smoker", "Rural", 38, 136],
      ["S05", "Non-smoker", "Urban", 32, 124],
      ["S06", "Non-smoker", "Urban", 44, 128],
      ["S07", "Non-smoker", "Rural", 47, 130],
      ["S08", "Non-smoker", "Rural", 36, 122],
    ],
    tasks: [
      "Identify Population (P), Exposure/Intervention (I/E), Comparator (C), and Primary Outcome (O).",
      "Write one focused primary question and one prespecified secondary question (e.g., involving clinic site or age).",
      "State whether this cross-sectional extract can answer a causal question ('does smoking cause...') or an association question ('is smoking associated with...').",
      "Check the FINER criteria: Is this question Feasible with 8 records? What sample size planning would you need before collecting real data?",
    ],
    approach:
      "P: adults attending outpatient clinics. I/E: current tobacco smoking. C: non-smokers. O: systolic blood pressure (mmHg). Mean systolic BP is (142+138+146+136)/4 = 140.5 mmHg among smokers vs. (124+128+130+122)/4 = 126.0 mmHg among non-smokers (a synthetic difference of 14.5 mmHg). Because this is observational and cross-sectional, frame it as an association question—not a causal claim. Secondary question: check whether the association persists after adjusting for age or clinic site (requires a much larger sample).",
  },
  variables: {
    title: "Health survey variable classification (synthetic)",
    description: "Synthetic teaching extract (n = 6) showing how numbers and text differ by measurement level and Studio classification. No real participants.",
    columns: ["Record ID", "District code", "Education", "Pain score (1–5)", "Clinic visits", "Systolic BP (mmHg)"],
    rows: [
      ["V01", 1, "Primary", 2, 1, 118],
      ["V02", 2, "Secondary", 4, 3, 132],
      ["V03", 3, "Tertiary", 3, 0, 126],
      ["V04", 1, "Secondary", 5, 4, 141],
      ["V05", 2, "Primary", 1, 2, 114],
      ["V06", 3, "Tertiary", null, 1, 129],
    ],
    tasks: [
      "Classify each column by role (identifier, predictor/exposure, covariate, outcome) and measurement level (nominal, ordinal, discrete numeric, continuous numeric).",
      "Explain why averaging District code (mean = 2.0) is meaningless even though it contains digits.",
      "Predict how Tinat Analysis Studio treats a LINEAR_SCALE pain score (1–5) vs. a MULTIPLE_CHOICE symptom checklist.",
    ],
    approach:
      "Record ID: identifier (exclude from statistical models). District code: nominal category stored as digits (never average it). Education: ordinal categorical (ordered levels, unequal gaps). Pain score (1–5): ordinal in theory, though Studio's isNumericQuestion() classifies LINEAR_SCALE as numeric so it appears in Group Tests and Correlation—justify parametric vs. rank-based tests carefully. Clinic visits: discrete count (ratio scale, true zero). Systolic BP: continuous numeric (ratio scale). MULTIPLE_CHOICE checkboxes are excluded from Table 1, Cross-Tabs, Group Tests, and Logistic Regression.",
  },
  "data-quality": {
    title: "Response-quality audit table (synthetic)",
    description: "Synthetic teaching records (n = 6) demonstrating errors that appear in real surveys. No real participants.",
    columns: ["Row", "Code", "Age (yrs)", "Pregnant?", "BP (mmHg)", "Required complete", "Status note"],
    rows: [
      ["1", "A01", 34, "No", 122, "Yes", "Clean record"],
      ["2", "A01", 34, "No", 122, "Yes", "Exact duplicate of row 1"],
      ["3", "A02", 201, "No", 128, "Yes", "Age out of human range"],
      ["4", "A03", 29, null, null, "No", "Missing required BP & question"],
      ["5", "A04", 46, "Yes", 131, "Yes", "Plausibility check needed (age/pregnancy)"],
      ["6", "A05", 31, "Not asked", 119, "Yes", "Valid skip branch (male respondent)"],
    ],
    tasks: [
      "Separate true data errors (duplicates, out-of-range values) from valid skips.",
      "Check which rows would trigger Studio's Data Cleaning & Audit flags (missing required, duplicate pattern, 1.5×IQR outlier).",
      "Write a short exclusion log showing Raw n, each rule applied, count excluded, and Final n (never overwrite raw data).",
    ],
    approach:
      "Raw n = 6. Row 2 is a duplicate of row 1 (flagged by Studio's duplicate answer signature check when ≥3 questions exist and ≥2 are answered). Row 3 has age 201, an out-of-range entry (note: Studio's 1.5×IQR numeric outlier check only runs on NUMBER questions with n ≥ 6 valid values). Row 4 has missing required items (flagged as missing required). Row 5 is plausible but worth verifying against the paper/field log. Row 6 is a valid skip—never convert 'Not asked' to 0 or 'No'. Working dataset after excluding row 2 (confirmed duplicate) and auditing row 3: document before/after n explicitly.",
  },
  missing: {
    title: "Missingness and complete-case denominators (synthetic)",
    description: "Synthetic follow-up cohort (n = 8) illustrating missingness patterns and reduced complete-case power. No real participants.",
    columns: ["ID", "Age group", "Exposure", "Follow-up score", "Income band", "Complete (all 3)?"],
    rows: [
      ["M01", "18–34", "Yes", 12, "Low", "Yes"],
      ["M02", "18–34", "No", null, "Low", "No"],
      ["M03", "35–54", "Yes", 15, "High", "Yes"],
      ["M04", "35–54", "No", 11, null, "No"],
      ["M05", "55+", "Yes", null, "Low", "No"],
      ["M06", "55+", "No", null, "High", "No"],
      ["M07", "18–34", "Yes", 14, "High", "Yes"],
      ["M08", "35–54", "No", 10, "Low", "Yes"],
    ],
    tasks: [
      "Compute raw n, missing count and % for Follow-up score and Income band, and complete-case n across all three analysis variables.",
      "Compare Follow-up score missingness by Age group (18–34 vs. 35–54 vs. 55+).",
      "Which mechanism does that age pattern most resemble (MCAR, MAR, or MNAR)? Why would dropping incomplete cases risk bias and lower precision?",
    ],
    approach:
      "Raw n = 8. Follow-up score is missing for 3/8 (37.5%: M02, M05, M06); Income band is missing for 1/8 (12.5%: M04). Complete cases (both Follow-up score and Income band present) = 4/8 (50%: M01, M03, M07, M08)—half the sample is lost, lowering precision (wider CIs). Notice Follow-up score is missing for 2 of 2 age 55+ vs. 1/3 (33%) of 18–34 and 0/3 (0%) of 35–54: that pattern points away from MCAR toward MAR (missingness related to observed age) or possibly MNAR if sicker participants dropped out. Report both raw N and analytic n for every model.",
  },
  cleaning: {
    title: "Recoding, cut points, and reverse-scoring (synthetic)",
    description: "Synthetic extract (n = 6) showing numeric binning, category mapping, and a 1–5 reverse-coded composite score. No real participants.",
    columns: ["ID", "Age (yrs)", "Smoking raw", "Item 1 (1–5)", "Item 2 rev. (1–5)", "Notes"],
    rows: [
      ["C01", 23, "Current", 4, 2, "Band 18–39"],
      ["C02", 47, "Former", 3, 4, "Band 40–59"],
      ["C03", 66, "Never", 5, 1, "Band 60+"],
      ["C04", 39, "Current", 2, null, "Item 2 missing → score missing"],
      ["C05", 40, "Never", 4, 2, "Boundary check (40 → 40–59)"],
      ["C06", 31, "Unknown", 3, 3, "Keep Unknown separate from Never"],
    ],
    tasks: [
      "Assign Age into bands [18, 40), [40, 60), [60+) and check the boundary age 40 (C05) vs. 39 (C04).",
      "Reverse-code Item 2 on a 1–5 scale using (min + max − x) = (1 + 5 − x), then calculate the mean score across Item 1 and Item 2.",
      "Explain why C04's composite score must stay missing (not treated as Item 1 alone) and why 'Unknown' smoking (C06) needs a clear rule before collapsing to binary.",
    ],
    approach:
      "Age bands use half-open intervals [min, max) matching Studio's numeric_bins rule: C04 (39) → 18–39; C05 (40) → 40–59. Reverse-coded Item 2 (6 − x): C01 = 4 (mean = (4+4)/2 = 4.0), C02 = 2 (mean = 2.5), C03 = 5 (mean = 5.0), C04 = missing (Studio leaves composite_score missing if any selected item is unanswered), C05 = 4 (mean = 4.0), C06 = 3 (mean = 3.0). Do not silently map 'Unknown' to 'Never'—leave missing or inspect sensitivity.",
  },
  describe: {
    title: "Skewed vs. symmetric numeric extract (synthetic)",
    description: "Synthetic clinic score extract (n = 6) showing why mean/SD and median/IQR tell very different stories. No real participants.",
    columns: ["ID", "Clinic", "Score", "Completed?"],
    rows: [
      ["D01", "A", 4, "Yes"],
      ["D02", "A", 5, "Yes"],
      ["D03", "A", 6, "Yes"],
      ["D04", "B", 7, "Yes"],
      ["D05", "B", 8, "Yes"],
      ["D06", "B", 31, "No"],
    ],
    tasks: [
      "Compute mean, sample SD, median, Q1, Q3, and IQR (linear / R type 7 quartiles, matching Studio).",
      "Compare mean (10.17) vs. median (6.5) and decide which summary better represents a typical score.",
      "Calculate completion % among valid responses.",
    ],
    approach:
      "Ordered values: 4, 5, 6, 7, 8, 31 (n = 6). Mean = 61/6 = 10.17; sample SD = 10.30 (pulled upward heavily by 31). Median = (6 + 7)/2 = 6.5. Linear/type-7 quartile positions: Q1 pos = 5 × 0.25 = 1.25 → 5 + 0.25×(6−5) = 5.25; Q3 pos = 5 × 0.75 = 3.75 → 7 + 0.75×(8−7) = 7.75; IQR = 7.75 − 5.25 = 2.50. Report median 6.5 [IQR 5.25–7.75] (and note the extreme value 31). Completion: 5/6 (83.3%) Yes, 1/6 (16.7%) No.",
  },
  visualization: {
    title: "Hidden distributions behind identical means (synthetic)",
    description: "Synthetic comparison (n = 6 per group) showing why summary bar charts hide important differences. No real participants.",
    columns: ["Group", "Values (minutes to triage)", "Mean", "Median", "Pattern"],
    rows: [
      ["Clinic A", "20, 21, 22, 23, 24, 25", 22.5, 22.5, "Tight, symmetric"],
      ["Clinic B", "10, 10, 12, 13, 15, 75", 22.5, 12.5, "Skewed with extreme wait (75)"],
      ["Clinic C", "10, 11, 12, 33, 34, 35", 22.5, 22.5, "Bimodal (two separate clusters)"],
    ],
    tasks: [
      "Notice all three clinics share the exact same mean (22.5 min)—what would a simple bar chart of means hide?",
      "Pick a better display for these small samples (n = 6 each).",
      "Identify why truncating the y-axis of a bar chart above zero exaggerates differences.",
    ],
    approach:
      "A bar chart of means draws three identical bars of height 22.5—hiding Clinic B's 75-minute outlier and Clinic C's bimodal split (patients wait ~11 min OR ~34 min, almost nobody at 22.5!). For small samples (n = 6), show individual points (dot plot / strip plot) alongside median or box plot (Weissgerber et al., 2015). Bar charts encode length from zero, so truncating a bar baseline visually distorts ratios.",
  },
  "studio-charts": {
    title: "Studio Charts walkthrough checklist (synthetic)",
    description: "Synthetic outpatient survey extract (n = 10) for practicing Studio's actual Charts controls. No real participants.",
    columns: ["Control in Studio Charts", "What it changes", "Check before exporting"],
    rows: [
      ["% / # toggle", "Switches category & Likert displays between % (of valid n) and raw counts", "Confirm percentages use valid answered n"],
      ["Histogram / Box plot", "Toggles numeric cards between binned counts (3–10 bins) and 1.5×IQR box plot", "Inspect skew & orange outlier dots"],
      ["Click bar to stratify", "Applies Active Cohort Stratification filter across every Studio tab", "Verify header N = filtered / raw before printing"],
      ["Responses over time", "Daily submission line chart (shown when ≥ 2 submission dates exist)", "Check gaps or sudden data-entry spikes"],
      ["Print Figures / Graph Builder", "Opens print-ready cards or hands study data to D3 Graph Builder", "Add title, units, cohort n, and exclusions"],
    ],
    tasks: [
      "Suppose 1 of 10 participants skipped a YES/NO item and 6 answered 'Yes'. What % does Studio's Charts tab display for 'Yes'?",
      "After clicking 'Female' on a chart bar to stratify, what happens when you switch to the Table 1 or Cross-Tabs tab?",
      "When you click Print Figures, what context should you add to your manuscript caption?",
    ],
    approach:
      "Studio's Charts tab divides by valid answered responses (6 / 9 = 66.7% → rounded to 67%, not 6 / 10 = 60%). Clicking a category bar sets a global cohort filter across Charts, Table 1, Cross-Tabs, Group Tests, Regression, and Power—always check `N = filtered / raw` in the header and clear the filter when returning to the full cohort. Add population, timeframe, units, valid n, and exclusion criteria in your manuscript figure caption.",
  },
  "table1-workbench": {
    title: "Table 1, cleaning flags, and baseline testing (synthetic)",
    description: "Synthetic baseline extract (n = 6) for practicing Table 1 summaries, audit review, and codebook metadata. No real participants.",
    columns: ["ID", "Arm", "Age (yrs)", "Sex", "Required complete?", "Studio flag"],
    rows: [
      ["T01", "Control", 27, "Female", "Yes", "Clean"],
      ["T02", "Control", 204, "Male", "Yes", "Outlier / range check"],
      ["T03", "Intervention", 41, "Female", "No", "Missing required item"],
      ["T04", "Intervention", null, "Male", "Yes", "Missing age"],
      ["T05", "Intervention", 35, "Female", "Yes", "Clean"],
      ["T06", "Control", 39, "Female", "Yes", "Clean"],
    ],
    tasks: [
      "Compute descriptive counts for Sex and note why Age 204 should be investigated rather than averaged blindly.",
      "Explain which test Table 1 automatically selects when you switch from Mean ± SD to Median [IQR] across 2 groups.",
      "In a randomized controlled trial (RCT), should you report baseline p-values in Table 1 to claim randomization 'worked'?",
    ],
    approach:
      "Valid Sex n = 6 (4 Female [66.7%], 2 Male [33.3%]). Age 204 is clearly implausible—verify source records before including it in Mean ± SD. In Studio's Table 1, toggling Mean ± SD runs Welch's t (2 groups) or ANOVA (3+); toggling Median [IQR] runs Mann–Whitney U (2 groups) or Kruskal–Wallis (3+), and categorical rows switch from uncorrected χ² to Fisher's exact when a 2×2 table has expected cell < 5 (subgroups with n = 1 are silently dropped from testing). In RCTs, baseline hypothesis testing is discouraged because differences occur by chance under random allocation (PMC12677328)—present descriptive summaries instead.",
  },
  "crosstabs": {
    title: "2 × 2 contingency table: OR vs. RR (synthetic)",
    description: "Synthetic cross-sectional/cohort teaching table (N = 60). Verified against Python scipy. No real participants.",
    columns: ["Exposure", "Outcome: Yes", "Outcome: No", "Row total", "Outcome %"],
    rows: [
      ["Exposed", 18, 12, 30, "60.0%"],
      ["Not exposed", 9, 21, 30, "30.0%"],
      ["Column total", 27, 33, 60, "45.0%"],
    ],
    tasks: [
      "Compute expected counts under independence for each cell (Row total × Col total / N).",
      "Compute the odds ratio (a×d)/(b×c) and risk ratio [a/(a+b)] / [c/(c+d)], then explain why OR (3.50) is much larger than RR (2.00) here.",
      "Compare uncorrected Pearson χ² (p = 0.0195) vs. two-sided Fisher's exact (p = 0.0370) and identify which rule Studio uses.",
    ],
    approach:
      "Expected counts: Exposed/Yes = 30×27/60 = 13.5, Exposed/No = 16.5, Not exposed/Yes = 13.5, Not exposed/No = 16.5 (all ≥ 5). Uncorrected Pearson χ² = 5.45 (df = 1, p = 0.0195); Yates-corrected χ² would be 4.31 (p = 0.0379, NOT used by Studio); two-sided Fisher's exact p = 0.0370 (Studio displays it for every 2×2 table and switches the significance headline to Fisher when any expected count < 5). OR = (18×21)/(12×9) = 3.50 (Wald/Woolf 95% CI: 1.20–10.20). RR = (18/30)/(9/30) = 2.00. Because the outcome is common (45% overall), OR substantially exaggerates the RR (PMC3348192). Only interpret RR in prospective cohort/RCT designs—never in case-control studies.",
  },
  "group-tests": {
    title: "3-group numeric comparison: ANOVA vs. Kruskal–Wallis (synthetic)",
    description: "Synthetic clinic score dataset (n = 5 per group, N = 15) verified against Python scipy. No real participants.",
    columns: ["Group", "Values (scores)", "n", "Mean ± SD", "Median [Q1–Q3]"],
    rows: [
      ["Group 1", "12, 15, 14, 16, 13", 5, "14.00 ± 1.58", "14.0 [13.0–15.0]"],
      ["Group 2", "18, 20, 19, 22, 21", 5, "20.00 ± 1.58", "20.0 [19.0–21.0]"],
      ["Group 3", "15, 17, 16, 19, 14", 5, "16.20 ± 1.92", "16.0 [15.0–17.0]"],
    ],
    tasks: [
      "State whether a 2-group test (Welch's t / Mann–Whitney) or a 3+ group test (One-Way ANOVA / Kruskal–Wallis) applies here.",
      "Interpret Studio's One-Way ANOVA result: F(2, 12) = 15.89, p = 0.0004, η² = 0.726.",
      "Explain why an omnibus ANOVA p < 0.05 does NOT tell you which specific pair of groups differs (and why paired before/after data cannot use Studio's independent tests).",
    ],
    approach:
      "With 3 independent groups, Studio runs One-Way ANOVA (Parametric) or Kruskal–Wallis H (Non-parametric). ANOVA gives F(2, 12) = 15.89, p = 0.0004, η² = 0.726 (large share of score variance explained by group membership). Because all subgroups have n < 10, Studio adds a note suggesting Kruskal–Wallis as a check. An omnibus test only tells you 'at least one group differs'—post-hoc pairwise comparisons (e.g., Tukey/Dunn) require external software (R/SPSS). Paired/repeated measures break the independence assumption and are not supported by Studio.",
  },
  "studio-regression": {
    title: "Logistic regression output: Crude vs. Adjusted OR (synthetic)",
    description: "Summary of a synthetic n = 24 binary outcome cohort (13 events; 2 predictors: exposed [1/0] and age [yrs]), verified against Python MLE. No real participants.",
    columns: ["Predictor", "Reference", "β", "SE", "Adjusted OR (95% CI)", "Wald p"],
    rows: [
      ["Exposed (Yes vs. No)", "Ref: No", "2.59", "1.27", "13.31 (1.11–160.12)", "0.0414"],
      ["Age (per 1 year)", "Continuous", "0.13", "0.06", "1.14 (1.02–1.28)", "0.0255"],
    ],
    tasks: [
      "Verify why Studio accepts this cohort (N = 24, 13 events) whereas a 4-row table cannot fit in Studio (needs ≥ 6 complete cases with both events and non-events).",
      "Interpret the wide 95% CI on Exposed (1.11–160.12): what does it say about sample size and precision?",
      "Check what Studio prints for model fit (McFadden R² = 36.3%, Nagelkerke R² = 52.6%) and why you should check Crude OR's own n if predictors have missing values.",
    ],
    approach:
      "Even though this synthetic model converges (n = 24, 13 events), the extremely wide CI for Exposed (1.11–160.12) shows high uncertainty from small sample size and low events per variable (~6.5 events/predictor). For each 1-year increase in age, adjusted odds multiply by 1.14 (holding exposure constant). Remember Studio only checks low event counts (< 5), large SE (> 10) / OR (> 1000), and iteration cap—it does not run Cook's distance, leverage, or Hosmer–Lemeshow calibration checks.",
  },
  "power": {
    title: "Two-group power & total sample size (Studio z-approx vs. exact t)",
    description: "Verified comparison for two-sided equal-allocation tests (Total N across both groups combined). No real participants.",
    columns: ["Scenario (two-sided)", "d", "α", "Target power", "Studio z-approx N", "Exact non-central t N"],
    rows: [
      ["A (medium, standard)", 0.5, 0.05, "80%", "126 (63/grp)", "128 (64/grp)"],
      ["B (large, standard)", 0.8, 0.05, "80%", "50 (25/grp)", "52 (26/grp)"],
      ["C (medium, strict α)", 0.5, 0.01, "80%", "187 (~94/grp)", "192 (96/grp)"],
      ["D (medium, high power)", 0.5, 0.05, "90%", "169 (~85/grp)", "172 (86/grp)"],
    ],
    tasks: [
      "Compare Scenario A (128 exact total) vs. Scenario B (52 exact total): why does a larger effect need far fewer participants?",
      "If you expect 10% dropout/incomplete surveys in Scenario A, compute the adjusted enrollment target N_adj = ⌈N / (1 − 0.10)⌉.",
      "Explain why Studio's z-approximation (126) is slightly smaller than exact non-central t (128), and why you should confirm formal protocol targets in G*Power 3 or R.",
    ],
    approach:
      "Effect size d is squared in the denominator, so increasing d from 0.5 to 0.8 cuts required total N from ~128 to ~52 (more than half!). With 10% expected attrition, ⌈128 / 0.90⌉ = 143 participants (or ~140 for 126). Studio's Power tab uses a fast normal z-approximation `ceil(4·((zα + zβ)/d)²)`, which ignores the heavier tails of the t-distribution and therefore slightly understates exact non-central t totals (by 2–5 participants). Always plan prospective sample size before data collection—never treat post-hoc power as evidence that an underpowered non-significant study was 'adequate'.",
  },
  association: {
    title: "Choosing the right test: 6 research scenarios (synthetic)",
    description: "Decision-map exercise distinguishing Studio-supported tests from designs requiring R, Stata, or SPSS. No real participants.",
    columns: ["Scenario", "Outcome type", "Predictor / design", "Independent?", "Right test", "In Studio?"],
    rows: [
      ["1", "Hypertension (Yes/No)", "Urban vs. Rural (2 groups)", "Yes", "χ² (or Fisher if exp < 5)", "Yes (Cross-Tabs)"],
      ["2", "Same patients: pass/fail", "Before vs. after workshop", "No (paired)", "McNemar's test", "No (use R/SPSS)"],
      ["3", "Systolic BP (mmHg)", "Smoker vs. Non-smoker", "Yes", "Welch's t-test (or Mann–Whitney)", "Yes (Group Tests)"],
      ["4", "Pain score (1–10)", "Same patient: Day 0 vs. Day 7", "No (paired)", "Paired t / Wilcoxon signed-rank", "No (use R/SPSS)"],
      ["5", "HbA1c (%)", "3 clinic sites", "Yes", "One-Way ANOVA (or Kruskal–Wallis)", "Yes (Group Tests)"],
      ["6", "Time to recovery (days)", "Treatment + censored follow-up", "Yes (time-to-event)", "Kaplan–Meier / Cox regression", "No (use R/SPSS)"],
    ],
    tasks: [
      "Identify which two scenarios violate independence and cannot be analyzed in Studio's Group Tests or Cross-Tabs.",
      "For Scenario 5 (3 clinic sites), explain what additional test is needed if ANOVA shows p < 0.05.",
      "Match a skewed continuous outcome across 2 independent groups to its Studio non-parametric option.",
    ],
    approach:
      "Scenarios 2 and 4 are paired (same participant measured twice) and Scenario 6 involves censored time-to-event data—none of these belong in Studio's independent-group tests or Cross-Tabs; analyze them in R, Stata, or SPSS. If Scenario 5's One-Way ANOVA is significant, follow up with post-hoc pairwise comparisons (e.g., Tukey HSD) controlling multiple testing. For skewed numeric outcomes across 2 independent groups, choose Mann–Whitney U in Studio's Group Tests tab.",
  },
  regression: {
    title: "Confounder, mediator, or collider? (synthetic DAG exercise)",
    description: "Conceptual causal-structure table showing why adjusting for every available column can bias your estimate. No real participants.",
    columns: ["Variable", "Role in Smoking → Clinic Outcome", "Adjust in primary model?", "Why?"],
    rows: [
      ["Age", "Affects BOTH smoking and outcome (confounder)", "Yes", "Blocks spurious confounding path"],
      ["Blood vessel stiffness", "Caused BY smoking, leads TO outcome (mediator)", "No (for total effect)", "Adjusting blocks part of the causal pathway"],
      ["Hospitalized status", "Caused BY both smoking AND severe outcome (collider)", "No", "Conditioning opens a spurious collider bias path"],
      ["Clinic site ID", "Cluster variable / context factor", "Check clustering / site", "Avoid ignoring within-site correlation"],
    ],
    tasks: [
      "Why shouldn't you blindly enter every column from Table 1 into one multivariable logistic regression?",
      "Explain the 'Table 2 fallacy' (Westreich & Greenland, 2013) using Age and Smoking from one model.",
      "If an outcome occurs in 40% of a cohort study, name one alternative to logistic regression that directly estimates adjusted Risk Ratios (PMC3348192).",
    ],
    approach:
      "Adjusting for mediators underestimates total effects; adjusting for colliders creates spurious bias; and overfitting too many covariates with few events inflates variance. Under the Table 2 fallacy, a single multivariable model built to estimate the effect of Smoking (adjusted for Age) does NOT automatically yield a valid total causal effect for Age itself—Age may need a different adjustment set! When cohort outcomes are common (> 10%), modified Poisson (robust SE) or log-binomial regression directly estimates adjusted Risk Ratios instead of overstating effects with Odds Ratios (PMC3348192).",
  },
  inference: {
    title: "Reading estimates, 95% CIs, and p-values together (synthetic)",
    description: "Synthetic comparison summary showing why p = 0.05 is not a cliff and why intervals carry more information. No real participants.",
    columns: ["Study comparison", "Mean difference (mmHg)", "95% CI", "Two-sided p", "Clinical threshold"],
    rows: [
      ["Trial A (small, n = 40)", "+4.2 mmHg", "[-0.4, +8.8]", 0.073, "5 mmHg meaningful"],
      ["Trial B (very large, n = 4,000)", "+0.6 mmHg", "[+0.2, +1.0]", 0.004, "5 mmHg meaningful"],
      ["Trial C (moderate, n = 300)", "+6.1 mmHg", "[+2.9, +9.3]", 0.0002, "5 mmHg meaningful"],
    ],
    tasks: [
      "Trial A has p = 0.073 (CI −0.4 to +8.8). Does that prove the intervention has NO effect? Explain.",
      "Trial B has p = 0.004, yet the entire 95% CI [+0.2, +1.0] is far below 5 mmHg. Is it clinically important?",
      "Which trial gives the strongest evidence of a clinically meaningful effect?",
    ],
    approach:
      "Trial A does NOT prove 'no effect'—its CI includes values up to +8.8 mmHg, meaning a clinically meaningful benefit (≥ 5 mmHg) remains compatible with the data, just uncertain because n is small. Trial B is statistically incompatible with exactly 0 only because N = 4,000 is huge, yet the effect (+0.6 mmHg, upper bound +1.0) is far below clinical relevance. Trial C combines precision, an interval compatible with ≥ 5 mmHg, and strong evidence against zero.",
  },
  studio: {
    title: "Safe Studio workflow, filter audit & ethics checklist (synthetic)",
    description: "Synthetic audit example (n = 6) combining filter traceability with Ethiopia PDPA 1321/2024 & CIOMS 2016 checks. No real participants.",
    columns: ["Code", "Age", "Required complete?", "Clinic", "Direct IDs stripped?", "Include?"],
    rows: [
      ["T-001", 22, "Yes", "A", "Yes", "Yes"],
      ["T-002", 17, "Yes", "A", "Yes", "No (age < 18)"],
      ["T-003", 45, "No", "B", "Yes", "No (required missing)"],
      ["T-004", 38, "Yes", "B", "Yes", "Yes"],
      ["T-005", 52, "Yes", "B", "No (name in free text!)", "Review & redact"],
      ["T-006", 29, "Yes", "A", "Yes", "Yes"],
    ],
    tasks: [
      "Apply the prespecified filter rule (age ≥ 18 AND required complete) and state raw N vs. included n.",
      "Notice T-005 contains a participant's name inside an open-text comment—what should happen before exporting CSV/SPSS?",
      "List two legal/ethical obligations relevant to health survey data in Ethiopia (PDPA 1321/2024 & CIOMS 2016).",
    ],
    approach:
      "Raw N = 6. Excluding T-002 (minor, outside adult protocol) and T-003 (missing required item) leaves n = 4 (T-001, T-004, T-005, T-006)—or n = 3 if T-005 is held pending redaction. NEVER export or share a dataset containing direct identifiers in open-text fields! Strip/redact identifiers first to respect data minimization and privacy (Ethiopia Personal Data Protection Proclamation No. 1321/2024; CIOMS 2016 Guidelines 11–12). Record filter expressions, raw/final n, consent/ethics approval status, and remember Studio operationalization rules live in browser localStorage.",
  },
  report: {
    title: "Rewriting claims using STROBE & SAMPL standards (synthetic)",
    description: "Synthetic cross-sectional findings for practicing cautious, reproducible manuscript sentences. No real participants.",
    columns: ["Finding", "Estimate", "95% CI", "Design", "Weak claim to fix"],
    rows: [
      ["Exposure → outcome", "AOR 1.80", "[1.10, 2.95]", "Cross-sectional", "'Exposure causes the outcome (p < 0.05).'"],
      ["Age (per 10 yrs)", "AOR 1.20", "[0.90, 1.55]", "Cross-sectional", "'Age has no effect on the outcome.'"],
    ],
    tasks: [
      "Rewrite row 1 without causal overclaiming, naming the design, reference group, estimate, 95% CI, and p.",
      "Rewrite row 2 without claiming 'no effect' (explain what the interval 0.90–1.55 means).",
      "Name 3 STROBE/SAMPL items you must add (e.g., setting/dates, raw→analytic flow, software & test variants).",
    ],
    approach:
      "Row 1 rewrite: 'In this cross-sectional sample (N = [n]), exposure was associated with higher adjusted odds of the outcome compared with non-exposure (AOR 1.80, 95% CI 1.10–2.95, p = [exact p]), adjusting for [prespecified covariates]; longitudinal evidence is needed to evaluate causality.' Row 2 rewrite: 'Each 10-year increase in age showed an imprecise conditional association compatible with both slightly lower and moderately higher odds (AOR 1.20, 95% CI 0.90–1.55, p = [exact p]).' Add study dates/setting, flow from raw N to final n, missing-data handling, and software/test names.",
  },
};

function PracticeLab({ lessonId }: { lessonId: string }) {
  const [showApproach, setShowApproach] = useState(false);
  const practice = practiceLibrary[lessonId];
  if (!practice) return null;

  return (
    <section className="border-t border-border py-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">Practice lab</p>
          <h2 className="mt-2 text-lg font-bold text-foreground">{practice.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{practice.description}</p>
        </div>
        <span className="shrink-0 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground">Synthetic</span>
      </div>

      <div className="mt-5 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] border-collapse text-left text-xs">
          <thead>
            <tr className="bg-muted/60">
              {practice.columns.map((column) => (
                <th key={column} className="border-b border-border px-3 py-2.5 font-bold text-foreground">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {practice.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-b border-border last:border-b-0">
                {row.map((value, columnIndex) => (
                  <td key={columnIndex} className="px-3 py-2.5 text-muted-foreground">{value === null ? "Missing" : value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(220px,.8fr)]">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">Try it</h3>
          <ol className="mt-3 space-y-2">
            {practice.tasks.map((task, index) => (
              <li key={task} className="flex gap-2 text-sm leading-6 text-muted-foreground">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-bold text-foreground">{index + 1}</span>
                {task}
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-xl border border-border bg-muted/20 p-4">
          <p className="text-xs leading-5 text-muted-foreground">Use the table as a teaching dataset. Your result will not be submitted or saved.</p>
          <button type="button" onClick={() => setShowApproach((value) => !value)} aria-expanded={showApproach} className="mt-3 rounded-lg border border-border bg-card px-3 py-2 text-xs font-bold text-foreground">
            {showApproach ? "Hide worked approach" : "Reveal worked approach"}
          </button>
        </div>
      </div>
      {showApproach && (
        <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4 text-sm leading-6 text-foreground/85">
          <span className="font-bold text-emerald-700 dark:text-emerald-400">Worked approach: </span>{practice.approach}
        </div>
      )}
    </section>
  );
}

type LessonSection = {
  heading: string;
  text: string;
  bullets?: string[];
  callout?: string;
};

type QuizItem = {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
};

type Lesson = {
  id: string;
  module: string;
  eyebrow: string;
  title: string;
  summary: string;
  minutes: number;
  objectives?: string[];
  sections: LessonSection[];
  studioSteps?: string[];
  reportTemplate?: string;
  commonMistakes?: string[];
  terms: Array<[string, string]>;
  check: QuizItem;
  quiz?: QuizItem[];
  references?: Array<{ label: string; href?: string }>;
};

const lessons: Lesson[] = [
  {
    id: "question",
    module: "01 · Foundations",
    eyebrow: "Lesson 1",
    title: "From research question to analysis",
    summary: "Turn a broad health topic into a focused, testable, and ethical question before touching data.",
    minutes: 10,
    objectives: [
      "Frame a health research question using PICO/PICOT (Population, Intervention/Exposure, Comparator, Outcome, Timeframe).",
      "Evaluate feasibility and value using the FINER criteria (Feasible, Interesting, Novel, Ethical, Relevant).",
      "Distinguish descriptive, association, causal, and predictive questions—and prespecify one primary outcome.",
    ],
    sections: [
      {
        heading: "Start with the question, not the statistical test",
        text: "Every analysis decision flows from a clear question: who is being studied, what factor or group is compared, what result is measured, and over what period. Writing this down before collecting data keeps your study aligned with real health decisions.",
        bullets: [
          "Descriptive: How common is hypertension among adult clinic attendees?",
          "Association: Is current tobacco smoking associated with higher systolic blood pressure (BP)?",
          "Causal: Does a clinic counseling program reduce systolic BP? (Requires stronger design, such as an RCT or rigorous causal assumptions.)",
          "Predictive: Can age, BP, and clinic visits predict 6-month loss to follow-up?",
        ],
      },
      {
        heading: "Use PICO/PICOT to sharpen scope",
        text: "Structured clinical and public-health questions specify five pieces so any reader can judge who your findings apply to and what comparison is being made (Farrugia et al., 2010).",
        callout: "Example: Among adult outpatient clinic patients (P), is current tobacco smoking (I/E) associated with higher systolic blood pressure in mmHg (O) compared with non-smokers (C) measured at the same visit (T)?",
        bullets: [
          "Population (P): setting, age range, inclusion and exclusion criteria.",
          "Intervention or Exposure (I/E): the factor or program you are examining.",
          "Comparator (C): the reference group (e.g., non-smokers, standard care).",
          "Outcome (O): one clearly defined, measurable endpoint (units included).",
          "Timeframe (T): cross-sectional visit, 30-day follow-up, or 1-year incidence.",
        ],
      },
      {
        heading: "Check FINER and separate primary from exploratory aims",
        text: "Before running your study, check whether your question is Feasible (sample size, time, budget), Interesting, Novel, Ethical, and Relevant. Then name one primary outcome and objective before viewing results. Secondary and exploratory analyses are useful, but labeling them clearly prevents cherry-picking favorable p-values.",
        bullets: [
          "Primary objective: the main comparison that drives your sample size and headline conclusion.",
          "Secondary objectives: additional prespecified questions answered with the same dataset.",
          "Exploratory analyses: hypothesis-generating checks that should be replicated in future studies.",
        ],
      },
    ],
    studioSteps: [
      "Open your study in Tinat and verify the Study Title, Objective, and Target Population match your PICO statement.",
      "In Analysis Studio, open Table 1 & Cleaning → Codebook & Completeness to confirm your primary outcome and exposure variables exist with clear labels and units.",
    ],
    reportTemplate: "This [study design] aimed to estimate [descriptive measure / association] between [exposure] and [primary outcome, with units] among [population] in [setting/timeframe]. Secondary objectives examined [prespecified factors]. Additional subgroup analyses were exploratory.",
    commonMistakes: [
      "Writing a vague aim such as 'To assess factors related to health' with no named outcome, comparator, or timeframe.",
      "Using causal wording ('causes', 'reduces', 'improves') for a cross-sectional survey that can only show association.",
      "Changing the primary outcome after seeing which variable had p < 0.05.",
    ],
    terms: [
      ["PICO/PICOT", "Framework naming Population, Intervention/Exposure, Comparator, Outcome, and Timeframe."],
      ["FINER", "Checklist assessing whether a question is Feasible, Interesting, Novel, Ethical, and Relevant."],
      ["Primary outcome", "The single prespecified endpoint used to answer the main research objective."],
      ["Comparator", "The reference group used for comparison (e.g., non-exposed or standard care)."],
      ["Exploratory aim", "An unplanned analysis used to generate new hypotheses rather than confirm a primary claim."],
    ],
    check: {
      prompt: "Why should the primary outcome be named before analyzing the dataset?",
      options: ["It makes the dataset smaller.", "It limits hindsight-driven selection among many possible claims.", "It automatically proves causation.", "It removes missing data."],
      answer: 1,
      explanation: "Prespecifying the primary outcome keeps the main claim honest and limits cherry-picking statistically significant results after viewing the data.",
    },
    quiz: [
      {
        prompt: "Why should the primary outcome be named before analyzing the dataset?",
        options: ["It makes the dataset smaller.", "It limits hindsight-driven selection among many possible claims.", "It automatically proves causation.", "It removes missing data."],
        answer: 1,
        explanation: "Prespecifying the primary outcome keeps the main claim focused and limits cherry-picking favorable results after seeing the data.",
      },
      {
        prompt: "In the question 'Among pregnant women attending clinic X, is iron supplementation associated with higher hemoglobin at week 28 compared with no supplementation?', what is the Outcome (O)?",
        options: ["Pregnant women attending clinic X", "Iron supplementation", "Hemoglobin at week 28", "No supplementation"],
        answer: 2,
        explanation: "Hemoglobin measured at week 28 is the measurable endpoint being compared between supplemented (I/E) and unsupplemented (C) groups.",
      },
      {
        prompt: "Which question type is appropriate for a single cross-sectional clinic survey?",
        options: ["Does exposure cause disease?", "Is exposure associated with the outcome in this sample?", "Did treatment prevent deaths over 5 years?", "Will changing policy eliminate the condition?"],
        answer: 1,
        explanation: "Cross-sectional surveys measure exposure and outcome at the same point in time, so they support descriptive and association questions—not direct causal claims.",
      },
      {
        prompt: "Which element is NOT part of the FINER criteria?",
        options: ["Feasible", "Ethical", "Relevant", "Statistically significant"],
        answer: 3,
        explanation: "FINER evaluates whether a question is Feasible, Interesting, Novel, Ethical, and Relevant. Statistical significance is a result property, not a question-quality criterion.",
      },
    ],
    references: [
      { label: "Farrugia P, Petrisor BA, Farrokhyar F, Bhandari M (2010). Practical tips for surgical research: Research questions, hypotheses and objectives. Can J Surg, 53(4): 278–281 (PMC2912019).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2912019/" },
      { label: "Diez D, Çetinkaya-Rundel M, Barr CD. OpenIntro Statistics (4th ed.), Ch. 1: Introduction to Data.", href: "https://open.umn.edu/opentextbooks/textbooks/openintro-statistics" },
    ],
  },
  {
    id: "variables",
    module: "01 · Foundations",
    eyebrow: "Lesson 2",
    title: "Variables, scales and roles",
    summary: "Classify every variable's study role and measurement scale before choosing summaries or tests.",
    minutes: 11,
    objectives: [
      "Separate a variable's analytical role (identifier, exposure, outcome, covariate) from its measurement scale.",
      "Classify nominal, ordinal, discrete numeric, and continuous numeric variables accurately.",
      "Recognize how Tinat Analysis Studio classifies question types (including LINEAR_SCALE and MULTIPLE_CHOICE).",
    ],
    sections: [
      {
        heading: "Separate role from measurement scale",
        text: "Two different questions describe every column in a study: (1) What role does it play in your question? (2) How was it measured? Both matter when picking summaries, charts, and statistical tests.",
        bullets: [
          "Identifier (e.g., Participant ID, phone, kebele code): links records; never enter as a numeric predictor.",
          "Exposure / predictor: the factor or group compared across participants.",
          "Outcome: the endpoint used to answer the primary question.",
          "Covariate / potential confounder: extra variable collected for stratification or regression adjustment.",
        ],
      },
      {
        heading: "Four practical measurement levels",
        text: "Measurement scale determines which arithmetic operations make sense. You can count categories, rank ordered categories, and average true numeric quantities with meaningful equal intervals.",
        bullets: [
          "Nominal (unordered categories): sex, blood type, clinic site, district code.",
          "Ordinal (ordered categories, unequal gaps): education level (Primary < Secondary < Tertiary), disease stage.",
          "Discrete numeric (countable whole numbers): number of clinic visits, parity, household size.",
          "Continuous numeric (measured on a continuum with units): age (years), height (cm), systolic BP (mmHg).",
        ],
      },
      {
        heading: "Codes are not numbers—and know how Studio reads your questions",
        text: "Storing 'Urban = 1, Rural = 2, Peri-urban = 3' does not make residence numeric; the mean (1.8) is meaningless. Always record value meanings in a codebook.",
        callout: "Studio behavior note: Tinat treats NUMBER and LINEAR_SCALE as numeric (shown in Group Tests and Correlation), SINGLE_CHOICE / YES_NO / DROPDOWN as categorical (Table 1, Cross-Tabs, Logistic), and MULTIPLE_CHOICE (checkboxes) as multi-choice—excluded from Table 1, Cross-Tabs, Group Tests, and Logistic Regression.",
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Table 1 & Cleaning → Codebook & Completeness.",
      "Click Edit metadata on any variable to record its Variable Code (e.g., SBP_MMHG), Measurement Level (Nominal / Ordinal / Continuous / etc.), Unit, and Operational Definition.",
      "Check which variables appear in the Cross-Tabs dropdown (categorical only) vs. Group Tests outcome dropdown (NUMBER and LINEAR_SCALE).",
    ],
    reportTemplate: "Variables were classified as categorical (reported as n and % [with valid denominator]) or numeric (reported as mean ± SD if approximately symmetric, or median [IQR] if skewed). Ordered scales were documented explicitly in the codebook.",
    commonMistakes: [
      "Averaging numeric-looking nominal codes (e.g., reporting 'mean district code = 2.4').",
      "Treating a short Likert item as continuous without checking its distribution or considering rank-based sensitivity checks.",
      "Expecting checkbox (MULTIPLE_CHOICE) questions to appear in Cross-Tabs or Logistic Regression—recode into separate binary indicators if needed.",
    ],
    terms: [
      ["Nominal", "Categories with no natural order (e.g., blood group, clinic site)."],
      ["Ordinal", "Categories with a meaningful order but not necessarily equal spacing (e.g., mild/moderate/severe)."],
      ["Continuous", "Numeric measure that can take fractional values on a scale with units (e.g., weight in kg)."],
      ["Discrete count", "Whole-number counts (e.g., number of clinic visits in 12 months)."],
      ["Codebook", "Companion document recording variable names, definitions, units, allowed values, and missing rules."],
    ],
    check: {
      prompt: "A district identifier is stored as 1, 2, 3. What is the safest initial classification?",
      options: ["A continuous numeric variable", "A time variable", "A nominal categorical identifier", "An outcome automatically"],
      answer: 2,
      explanation: "The digits are labels for districts; arithmetic operations like taking a mean have no real meaning.",
    },
    quiz: [
      {
        prompt: "A district identifier is stored as 1, 2, 3. What is the safest initial classification?",
        options: ["A continuous numeric variable", "A time variable", "A nominal categorical identifier", "An outcome automatically"],
        answer: 2,
        explanation: "The digits label distinct districts; their numeric differences carry no quantitative meaning.",
      },
      {
        prompt: "Education level recorded as None, Primary, Secondary, Tertiary is best classified as:",
        options: ["Nominal", "Ordinal", "Continuous numeric", "Identifier"],
        answer: 1,
        explanation: "The levels have a clear order from least to most schooling, without equal numeric spacing between steps.",
      },
      {
        prompt: "How does Tinat Analysis Studio classify a checkbox (MULTIPLE_CHOICE) question?",
        options: ["As continuous numeric", "As multi-choice, excluded from Table 1, Cross-Tabs, Group Tests, and Logistic Regression", "As binary YES_NO automatically", "As an ordinal scale"],
        answer: 1,
        explanation: "Because one participant can pick multiple options simultaneously, responses are not mutually exclusive categories and are excluded from single-column contingency/regression tests.",
      },
      {
        prompt: "Why should you inspect a codebook before analyzing coded numbers like 0, 1, 2?",
        options: ["To verify what each code means (including whether a code represents 'Unknown' or 'Prefer not to answer')", "To remove decimals automatically", "To force a normal distribution", "To skip checking missing values"],
        answer: 0,
        explanation: "Without a codebook, a special missing code like 99 or 2 ('Unknown') could be silently analyzed as a real numeric value or exposure level.",
      },
    ],
    references: [
      { label: "Diez D, Çetinkaya-Rundel M, Barr CD. OpenIntro Statistics (4th ed.), Ch. 1.2: Data Basics.", href: "https://open.umn.edu/opentextbooks/textbooks/openintro-statistics" },
      { label: "Farrugia P, Petrisor BA, Farrokhyar F, Bhandari M (2010). Practical tips for surgical research: Research questions, hypotheses and objectives. Can J Surg, 53(4): 278–281 (PMC2912019).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2912019/" },
    ],
  },
  {
    id: "data-quality",
    module: "02 · Preparing evidence",
    eyebrow: "Lesson 3",
    title: "Data quality and response audit",
    summary: "Catch structural problems, duplicates, and implausible values systematically—without corrupting raw data.",
    minutes: 13,
    objectives: [
      "Structure tabular study data following tidy spreadsheet rules (one row per unit, one variable per column, one header row, ISO dates).",
      "Apply the three-stage data cleaning cycle: screening, diagnosing, and editing (Van den Broeck et al., 2005).",
      "Use Tinat's Data Cleaning & Audit workbench accurately and keep a reproducible exclusion log.",
    ],
    sections: [
      {
        heading: "Keep raw data as a clean rectangle",
        text: "Broman and Woo (2018) emphasize simple rules that prevent silent errors before analysis even begins: one observation per row, one variable per column, a single header row, consistent codes, ISO dates (YYYY-MM-DD), and explicit missing markers—never font colors or merged cells to store meaning.",
        bullets: [
          "Put only one piece of information in each cell (e.g., '120' in `sbp_mmhg`, not '120 mmHg').",
          "Never run totals or formulas inside your raw data sheet; keep a read-only original copy.",
          "Use consistent variable names without spaces or symbols (e.g., `age_years`, `clinic_site`).",
        ],
      },
      {
        heading: "Screen → Diagnose → Edit (Van den Broeck et al., 2005)",
        text: "Data cleaning is a planned scientific step—not ad-hoc deleting. First screen for anomalies (duplicates, missing values, out-of-range numbers, contradictory pairs). Next diagnose the likely cause (typo, unit error, valid skip, true extreme value). Only then edit, leave unchanged, or exclude with documented justification.",
        callout: "Valid skips vs. errors: A 'Not asked' branch question is a valid non-response—never replace it with 0 or 'No'. In Tinat Studio, `PREFER_NOT_TO_ANSWER` is automatically counted as missing rather than a real answer.",
      },
      {
        heading: "How Tinat's Data Cleaning & Audit tab flags records",
        text: "Understanding Studio's exact automated rules helps you judge every warning accurately rather than excluding blindly:",
        bullets: [
          "Missing required items: checks every required question—including each individual row inside grid questions.",
          "Duplicate answer pattern: flags identical response signatures when the study has ≥ 3 questions and ≥ 2 answers provided.",
          "Numeric outliers (1.5×IQR): flags extreme values only on NUMBER questions with ≥ 6 valid numeric entries (an outlier may still be a real clinical case!).",
          "Record-level exclusion is non-destructive: clicking Exclude removes the record from active Studio charts, tests, and SPSS export without deleting the raw submission.",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Table 1 & Cleaning → Data Cleaning & Audit.",
      "Review the four summary cards: Total Collected, Missing Required, Duplicate Patterns, and Numeric Outliers (IQR).",
      "Inspect flagged rows individually before using Exclude or the Exclude Flagged toggle in the More menu. Record Raw n, each reason, and Final n in your study notes.",
    ],
    reportTemplate: "Prior to analysis, [Raw N] collected submissions were screened for missing required fields, duplicate patterns, and implausible numeric values. [k] confirmed duplicate(s) and [m] out-of-range/incomplete record(s) were excluded according to prespecified rules, leaving an analytic cohort of N = [Final N]. Raw submissions were preserved unchanged.",
    commonMistakes: [
      "Deleting every flagged IQR outlier automatically—a true severe clinical value (e.g., SBP 210 mmHg) can be scientifically vital.",
      "Overwriting the raw dataset file so you can never reconstruct what was changed.",
      "Converting skipped branch questions or 'Unknown' entries into zero.",
    ],
    terms: [
      ["Data screening", "Systematic checks for missingness, duplicates, implausible/out-of-range entries, and cross-field contradictions."],
      ["Diagnosis", "Determining whether an anomaly is a typo, unit mismatch, valid skip, duplicate, or true extreme value."],
      ["Exclusion log", "Audit record listing raw n, each rule, number of excluded records, reasons, and final analytic n."],
      ["1.5×IQR rule", "Standard fence identifying points below Q1 − 1.5×IQR or above Q3 + 1.5×IQR as potential outliers."],
      ["Valid skip", "A field intentionally not asked because of branching/skip logic—not an error or a zero."],
    ],
    check: {
      prompt: "When should a missing response be left as missing rather than converted to zero?",
      options: ["When zero means 'not present' and is substantively equivalent", "Whenever software cannot calculate", "When missing means not asked, skipped, or unknown", "Only for text variables"],
      answer: 2,
      explanation: "Turning unknown or skipped entries into zero invents false observations and distorts means, percentages, and tests.",
    },
    quiz: [
      {
        prompt: "When should a missing response be left as missing rather than converted to zero?",
        options: ["When zero means 'not present' and is substantively equivalent", "Whenever software cannot calculate", "When missing means not asked, skipped, or unknown", "Only for text variables"],
        answer: 2,
        explanation: "Turning unknown or skipped entries into zero invents false data and biases summaries.",
      },
      {
        prompt: "What is the safest first step after Tinat Studio flags a record as a '1.5×IQR numeric outlier'?",
        options: ["Delete it immediately without review", "Verify whether it is a data-entry error or a plausible real extreme value before deciding", "Replace it with the sample mean", "Hide the question from Table 1"],
        answer: 1,
        explanation: "IQR fences flag unusual values for inspection—not automatic deletion. True clinical extremes belong in the dataset unless clearly erroneous.",
      },
      {
        prompt: "Which spreadsheet layout follows Broman & Woo (2018)?",
        options: ["Using yellow cell highlights to mark excluded patients", "Combining value and unit in one cell ('135 mmHg')", "One observation per row, one variable per column, single header row, ISO dates (YYYY-MM-DD)", "Adding summary average rows inside the raw data table"],
        answer: 2,
        explanation: "Rectangular raw data with one value per cell, consistent ISO dates, and no formatting-encoded meaning prevents silent import and analysis bugs.",
      },
      {
        prompt: "What happens when you click Exclude on a flagged row inside Studio's Data Cleaning workbench?",
        options: ["The submission is permanently erased from the database", "It is temporarily excluded from active charts, tests, and SPSS export while preserving the raw submission", "It replaces missing fields with zero", "It locks the entire study"],
        answer: 1,
        explanation: "Studio exclusions are non-destructive cohort filters so you can restore records or run sensitivity checks at any time.",
      },
    ],
    references: [
      { label: "Van den Broeck J, Cunningham SA, Eeckels R, Herbst K (2005). Data Cleaning: Detecting, Diagnosing, and Editing Data Abnormalities. PLoS Medicine, 2(10): e267 (PMC1198040).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC1198040/" },
      { label: "Broman KW, Woo KH (2018). Data Organization in Spreadsheets. The American Statistician, 72(1): 2–10.", href: "https://estadistica-dma.ulpgc.es/FCC/pdf/Data%20Organization%20in%20Spreadsheets.pdf" },
    ],
  },
  {
    id: "missing",
    module: "02 · Preparing evidence",
    eyebrow: "Lesson 4",
    title: "Missing data and exclusions",
    summary: "Quantify missingness, distinguish MCAR/MAR/MNAR, and report every denominator honestly.",
    minutes: 12,
    objectives: [
      "Calculate variable-level missingness and complete-case sample size (raw N vs. analytic n).",
      "Distinguish MCAR, MAR, and MNAR missingness mechanisms with concrete health examples.",
      "Explain why complete-case analysis lowers precision (wider CIs) and can bias results, and when multiple imputation helps (Sterne et al., 2009).",
    ],
    sections: [
      {
        heading: "Always report how much data is missing—and why",
        text: "Almost every health study has missing items or loss to follow-up. Missingness matters in two ways: it shrinks your effective sample size (reducing precision) and it can systematically distort estimates if the people with missing values differ from those observed (Sterne et al., 2009).",
        bullets: [
          "MCAR (Missing Completely at Random): missingness is unrelated to both observed and unobserved values (rare in real field surveys—e.g., a randomly dropped paper sheet).",
          "MAR (Missing at Random): missingness depends on observed variables (e.g., older adults skip a digital symptom item more often, and age is recorded).",
          "MNAR (Missing Not at Random): missingness depends on the unobserved value itself (e.g., patients with the most severe depression are least likely to return the questionnaire).",
        ],
      },
      {
        heading: "Complete-case analysis: honest accounting of denominators",
        text: "Most standard statistical routines—including Tinat's Cross-Tabs, Group Tests, Correlation, and Logistic Regression—use complete cases for the variables selected in that specific test. Dropping incomplete rows lowers statistical power and precision (producing wider confidence intervals) and causes bias whenever data are not MCAR.",
        callout: "Always report both raw N and the exact analytic n for each table and model. A smaller complete-case sample has LOWER precision—not higher precision—and may not represent your target population.",
      },
      {
        heading: "When imputation helps—and its limits",
        text: "Single imputation (such as filling blanks with the mean or zero) artificially shrinks variability and produces overly narrow confidence intervals. Multiple imputation (MI) creates several plausible completed datasets under a MAR assumption, analyzes each, and pools results to preserve uncertainty—but MI cannot fix severe MNAR without explicit sensitivity analyses (Sterne et al., 2009).",
        bullets: [
          "Never replace missing values with the mean/median or zero as a default shortcut.",
          "Include predictors of both the missing value and missingness itself in an imputation model.",
          "Run sensitivity analyses comparing complete-case results with alternative assumptions when missingness exceeds ~5–10%.",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Table 1 & Cleaning → Codebook & Completeness to view valid cell counts and Missing (%) for every question.",
      "Compare N = X / Raw N in the Studio header when toggling Exclude incomplete (in the More menu) or adding Filter rules.",
      "In Regression & OR, inspect Complete-Case N (and the per-predictor n shown under Crude OR whenever it differs from the multivariable model).",
    ],
    reportTemplate: "Of [Raw N] collected records, missing data ranged from [min%] to [max%] across study variables ([variable]: [k] missing, [p%]). Primary analyses used complete cases (N = [final n] for [model]). Potential bias from missingness was assessed by comparing [observed baseline characteristics] between included and excluded participants.",
    commonMistakes: [
      "Hiding how many records were dropped when moving from raw data (N) to a multivariable regression table (complete-case n).",
      "Filling blank numeric fields with the variable mean (shrinks SD and inflates false-positive rates).",
      "Assuming 'complete-case analysis is unbiased' without investigating whether missingness varies by age, site, or severity.",
    ],
    terms: [
      ["MCAR", "Missingness unrelated to observed or unobserved data values."],
      ["MAR", "Missingness systematically related to observed variables (not the missing value itself once observed factors are accounted for)."],
      ["MNAR", "Missingness related to the unobserved missing value itself or unmeasured factors."],
      ["Complete-case analysis", "Restricting an analysis to records with no missing values in the variables required for that model."],
      ["Multiple imputation", "Creating multiple plausible datasets to preserve uncertainty when addressing missing data under MAR."],
    ],
    check: {
      prompt: "Which statement about complete-case analysis is safest?",
      options: ["Complete-case analysis is always unbiased.", "Missingness should never be reported.", "If missingness is non-random, dropping records can bias estimates and always lowers precision when sample size shrinks.", "Mean imputation proves data are complete."],
      answer: 2,
      explanation: "Non-random missingness can systematically skew the analyzed sample, and dropping rows shrinks n (lowering precision / widening CIs).",
    },
    quiz: [
      {
        prompt: "Which statement about complete-case analysis is safest?",
        options: ["Complete-case analysis is always unbiased.", "Missingness should never be reported.", "If missingness is non-random, dropping records can bias estimates and lowers precision as n shrinks.", "Mean imputation proves data are complete."],
        answer: 2,
        explanation: "Excluding incomplete records shrinks n (widening confidence intervals) and causes bias whenever missingness is not MCAR.",
      },
      {
        prompt: "Older participants are much more likely to skip a follow-up survey, and age is recorded accurately in the baseline data. Which mechanism fits best?",
        options: ["MAR (Missing at Random)", "MCAR (Missing Completely at Random)", "Zero-inflation", "Perfect blinding"],
        answer: 0,
        explanation: "When missingness depends on an observed variable (age), the pattern aligns with MAR rather than MCAR.",
      },
      {
        prompt: "Why is filling every missing blood pressure reading with the sample mean discouraged?",
        options: ["It makes the file too large", "It artificially reduces variance and yields misleadingly narrow confidence intervals", "It changes the ID column", "It forces a binary outcome"],
        answer: 1,
        explanation: "Replacing unknowns with one constant value underestimates uncertainty and can create false statistical significance.",
      },
      {
        prompt: "If a dataset has N = 120 rows, and 30 rows are missing either age or smoking status, what is the complete-case N for a regression including both?",
        options: ["120", "150", "90", "30"],
        answer: 2,
        explanation: "Only the 90 records with both age and smoking status present can enter a complete-case model containing both predictors.",
      },
    ],
    references: [
      { label: "Sterne JAC, White IR, Carlin JB, et al. (2009). Multiple imputation for missing data in epidemiological and clinical research: potential and pitfalls. BMJ, 338: b2393 (PMC2714692).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2714692/" },
      { label: "Diez D, Çetinkaya-Rundel M, Barr CD. OpenIntro Statistics (4th ed.), Ch. 1: Introduction to Data.", href: "https://open.umn.edu/opentextbooks/textbooks/openintro-statistics" },
    ],
  },
  {
    id: "cleaning",
    module: "02 · Preparing evidence",
    eyebrow: "Lesson 5",
    title: "Cleaning, recoding and operationalization",
    summary: "Turn raw survey items into transparent, documented derived variables and composite scores.",
    minutes: 13,
    objectives: [
      "Operationalize abstract health concepts into measurable variables, units, cut points, and scoring rules.",
      "Preserve raw source fields when creating numeric bins, collapsed categories, or reverse-coded composite scores.",
      "Use Tinat's Recode / Score panel accurately (including its localStorage persistence caveat).",
    ],
    sections: [
      {
        heading: "Operationalization connects theory to measurement",
        text: "Operationalization states exactly how an abstract concept (like 'medication adherence', 'sleep adequacy', or 'hypertension') becomes a coded variable in your dataset. Clear definitions let another researcher reproduce your exact coding rules without guessing.",
        bullets: [
          "Concept / construct: e.g., adequate sleep duration.",
          "Source item & unit: self-reported average sleep hours per night (NUMBER, hours).",
          "Derived rule / cut point: e.g., Inadequate < 7 hours, Adequate ≥ 7 hours (justified by clinical guidelines).",
        ],
      },
      {
        heading: "Keep raw variables intact when recoding or binning",
        text: "Always keep the original variable untouched and save recodes as new derived variables. Categorizing continuous data (e.g., splitting age into bands) can aid tables, but discards within-group differences and depends on boundary rules (`[min, max)` means 40 belongs to `40–59`, not `<40`).",
        callout: "Never adjust cut points repeatedly just to chase p < 0.05. Prespecify clinical or literature-based thresholds whenever possible, and keep the continuous version for sensitivity checks.",
      },
      {
        heading: "How Tinat's Recode / Score panel works",
        text: "Analysis Studio provides three built-in derived variable types right from the Recode / Score button:",
        bullets: [
          "Numeric bins (`numeric_bins`): half-open ranges `[min, max)` from any NUMBER or LINEAR_SCALE question (e.g., `<25, 25-44, >=45` or `Inadequate: <7, Adequate: >=7`).",
          "Category map (`category_map`): collapses categorical options into a target/positive group versus reference/other.",
          "Composite score (`composite_score`): sum or mean of 2–20 NUMBER/LINEAR_SCALE items, with optional reverse-coding (`min + max − value`) for LINEAR_SCALE items. Leaves the score missing if any included item is unanswered.",
          "Storage caveat: Studio operationalization rules and Codebook edits are currently saved in your browser's localStorage—not synced to the server database. Document them in your methods notes or export SPSS/custom CSV when switching devices.",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio and click Recode / Score in the top toolbar.",
      "Choose Recode to create numeric bins or category maps, or Score to combine 2–20 numeric/scale items (tick Reverse code for negatively worded LINEAR_SCALE items).",
      "Open Table 1 & Cleaning → Codebook & Completeness to verify derived variables (`R1…` / `D1…`) appear with clear labels, then export a backup summary.",
    ],
    reportTemplate: "Derived variables were created from raw source fields without altering original data. [Variable] was categorized using prespecified cutoffs ([cutoff rules, citation]). The [Scale Name] composite score was computed as the [sum/mean] of [k] items ([r] negatively worded items reverse-coded on the [min–max] scale) for participants answering all included items.",
    commonMistakes: [
      "Overwriting raw continuous age or BP columns with binned labels so the original numbers are lost.",
      "Forgetting to reverse-code negatively phrased Likert items before summing a scale score.",
      "Assuming operationalization edits saved in one browser automatically appear on a colleague's computer.",
    ],
    terms: [
      ["Operationalization", "Exact procedure defining how an abstract concept is measured and coded as a variable."],
      ["Derived variable", "A new variable computed from one or more preserved source variables (bin, recode, or composite score)."],
      ["Cut point", "A specified boundary value used to group a continuous measure into categories."],
      ["Reverse coding", "Flipping a negatively worded scale item via (scaleMin + scaleMax − value) so higher values mean the same direction."],
      ["Composite score", "A combined sum or mean across multiple items measuring one construct."],
    ],
    check: {
      prompt: "What is the safest approach before grouping a continuous variable like age into bands?",
      options: ["Try cutoffs until p < 0.05", "Prespecify justified cut points and keep the original continuous variable", "Delete the continuous column", "Use different cut points in every table"],
      answer: 1,
      explanation: "Transparent, prespecified cut points plus preserved raw continuous values support valid inference and reproducibility.",
    },
    quiz: [
      {
        prompt: "What is the safest approach before grouping a continuous variable like age into bands?",
        options: ["Try cutoffs until p < 0.05", "Prespecify justified cut points and keep the original continuous variable", "Delete the continuous column", "Use different cut points in every table"],
        answer: 1,
        explanation: "Justified cut points prevent p-hacking, and keeping raw values lets you run continuous analyses too.",
      },
      {
        prompt: "On a 1–5 Likert scale, a negatively worded item receives a score of 2. What is its reverse-coded value?",
        options: ["2", "3", "4", "5"],
        answer: 2,
        explanation: "Using scaleMin + scaleMax − value: 1 + 5 − 2 = 4.",
      },
      {
        prompt: "In Tinat Studio's composite score builder, what happens if a participant skips 1 of 5 selected items?",
        options: ["The skipped item is treated as 0", "The composite score is left missing for that participant", "The entire study is deleted", "The item is replaced with 5"],
        answer: 1,
        explanation: "Studio leaves composite scores missing whenever any component item is unanswered, avoiding silent underestimation.",
      },
      {
        prompt: "Where are Studio operationalization rules (bins, recodes, codebook metadata) currently persisted?",
        options: ["In browser localStorage (local to that browser/device)", "Published publicly on the landing page", "Emailed to every participant", "Deleted on every tab switch"],
        answer: 0,
        explanation: "Because operationalization metadata currently lives in browser localStorage, record your definitions in your methods notes or export datasets when moving between devices.",
      },
    ],
    references: [
      { label: "Van den Broeck J, Cunningham SA, Eeckels R, Herbst K (2005). Data Cleaning: Detecting, Diagnosing, and Editing Data Abnormalities. PLoS Medicine, 2(10): e267 (PMC1198040).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC1198040/" },
      { label: "Broman KW, Woo KH (2018). Data Organization in Spreadsheets. The American Statistician, 72(1): 2–10.", href: "https://estadistica-dma.ulpgc.es/FCC/pdf/Data%20Organization%20in%20Spreadsheets.pdf" },
    ],
  },
  {
    id: "describe",
    module: "03 · Exploration",
    eyebrow: "Lesson 6",
    title: "Descriptive tables and distributions",
    summary: "Summarize location, spread, and shape accurately before running any hypothesis test.",
    minutes: 12,
    objectives: [
      "Choose between mean ± SD and median [IQR] based on distribution shape and extreme values.",
      "Compute and interpret sample SD, linear/type-7 quartiles, IQR, and categorical n (%) with valid denominators.",
      "Recognize why summary bars or means alone hide skew, outliers, and bimodal clusters (Weissgerber et al., 2015).",
    ],
    sections: [
      {
        heading: "Match the summary to the distribution shape",
        text: "Descriptive statistics answer 'What does our sample look like?' before you ask inferential questions. Always pair a measure of center with a measure of spread—never a mean or median alone.",
        bullets: [
          "Categorical (nominal/ordinal): count and percentage — n (% of valid responses, with missing count noted).",
          "Approximately symmetric numeric: Mean ± sample SD (denominator n − 1).",
          "Skewed numeric or extreme outliers: Median [Q1–Q3] (IQR = Q3 − Q1), because the mean is pulled strongly toward extreme tails.",
        ],
      },
      {
        heading: "Exact Studio summary conventions",
        text: "Small numerical differences across software packages usually come from quartile conventions. Knowing Studio's exact rules lets you verify every table cleanly in R or Python:",
        bullets: [
          "Sample SD uses n − 1 (Bessel's correction), matching R's `sd()` and Python/NumPy's `ddof=1`.",
          "Quartiles (Q1, median, Q3) use linear interpolation (`(n − 1) × q`), matching R type 7 and NumPy's default `linear` method.",
          "Studio's Charts tab displays percentages out of valid answered responses (`n`), matching Table 1 conventions.",
        ],
      },
      {
        heading: "Always inspect the distribution, not just one number",
        text: "Two very different samples—one tightly bell-shaped, one bimodal, one skewed with an extreme outlier—can share the exact same mean and SD (Weissgerber et al., 2015). Check a histogram or box plot before committing to a summary or parametric test.",
        callout: "When mean and median sit far apart (e.g., mean = 10.2 vs. median = 6.5), suspect skew or outliers and inspect the raw values visually.",
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Charts and toggle between Histogram and Box plot on numeric questions to inspect skew and potential outliers.",
      "Switch to Table 1 & Cleaning → Table 1 (Manuscript Summary) and toggle Mean ± SD vs. Median [IQR] to compare summaries.",
      "Confirm every categorical row shows n (%) and check Codebook & Completeness for missing counts before copying Table 1.",
    ],
    reportTemplate: "Baseline characteristics were summarized as n (%) for categorical variables using valid response denominators, mean ± SD for approximately symmetric numeric variables, and median [Q1–Q3] for skewed variables (missing counts reported per item).",
    commonMistakes: [
      "Reporting mean ± SD alone for heavily right-skewed data such as hospital length of stay, income, or waiting times.",
      "Reporting percentages without stating the denominator n (especially when responses are missing).",
      "Confusing standard deviation (spread of individual observations) with standard error (precision of the sample mean).",
    ],
    terms: [
      ["Mean", "Arithmetic average Σx / n; sensitive to skew and extreme outliers."],
      ["Median", "50th percentile (middle ordered value, or average of the two middle values when n is even)."],
      ["Sample SD", "Measure of typical spread of observations around the mean using n − 1 denominator."],
      ["IQR (Q1–Q3)", "Interquartile range spanning the middle 50% of ordered values (linear / R type-7 interpolation in Studio)."],
      ["Skewness", "Asymmetry where one tail stretches much further than the other."],
    ],
    check: {
      prompt: "A strongly skewed numeric variable (like clinic waiting time) is best summarized primarily by:",
      options: ["Mean and standard deviation only", "Median and IQR (Q1–Q3)", "The maximum value only", "No summary"],
      answer: 1,
      explanation: "Median and IQR resist extreme tails and better represent the typical observation in skewed data.",
    },
    quiz: [
      {
        prompt: "A strongly skewed numeric variable (like clinic waiting time) is best summarized primarily by:",
        options: ["Mean and standard deviation only", "Median and IQR (Q1–Q3)", "The maximum value only", "No summary"],
        answer: 1,
        explanation: "Median and IQR are robust to extreme values and reflect the typical observation much better than the mean.",
      },
      {
        prompt: "For the ordered dataset [4, 5, 6, 7, 8, 31], why is the mean (10.17) larger than the median (6.5)?",
        options: ["Because the sample size is even", "Because the extreme value 31 pulls the arithmetic mean upward without moving the middle values much", "Because the median ignores 50% of rows randomly", "Because SD is negative"],
        answer: 1,
        explanation: "The mean incorporates the magnitude of every observation, so one large outlier pulls it far above the center.",
      },
      {
        prompt: "Which statement accurately distinguishes SD from SE?",
        options: ["They are identical for every sample size", "SD describes spread among individual observations; SE describes precision of the estimated mean", "SE is always larger than SD", "SD can only be computed for categorical variables"],
        answer: 1,
        explanation: "Use SD when describing sample variability in Table 1; use SE (or better, a 95% CI) when expressing uncertainty around an estimate.",
      },
      {
        prompt: "Which quartile convention does Tinat Analysis Studio use?",
        options: ["Linear interpolation (matching R type 7 and NumPy default)", "Random jitter", "Rounding all values to integers first", "Dropping Q1 and Q3 when n is even"],
        answer: 0,
        explanation: "Studio computes quartiles at position (n − 1) × q with linear interpolation, matching R type 7 and NumPy's linear method.",
      },
    ],
    references: [
      { label: "Diez D, Çetinkaya-Rundel M, Barr CD. OpenIntro Statistics (4th ed.), Ch. 2: Summarizing Data.", href: "https://open.umn.edu/opentextbooks/textbooks/openintro-statistics" },
      { label: "Weissgerber TL, Milic NM, Winham SJ, Garovic VD (2015). Beyond Bar and Line Graphs: Time for a New Data Presentation Paradigm. PLoS Biology, 13(4): e1002128 (PMC4406565).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4406565/" },
      { label: "Wilke CO (2019). Fundamentals of Data Visualization, Ch. 7: Visualizing Distributions.", href: "https://clauswilke.com/dataviz/" },
    ],
  },
  {
    id: "visualization",
    module: "03 · Exploration",
    eyebrow: "Lesson 7",
    title: "Choosing honest visualizations",
    summary: "Pick chart types that reveal real distributions, show uncertainty, and avoid misleading scales.",
    minutes: 10,
    objectives: [
      "Match chart type to variable types (counts, distributions, group comparisons, two numeric variables, time series).",
      "Explain why bar charts hide continuous data distributions, especially in small samples (Weissgerber et al., 2015).",
      "Spot deceptive scaling, truncated bar baselines, 3D distortion, and inaccessible color palettes (Wilke, 2019).",
    ],
    sections: [
      {
        heading: "Match visual encoding to the data question",
        text: "Readers judge position along a common scale and bar length far more accurately than angles, areas, or 3D perspective (Wilke, 2019). Choose the simplest plot that answers your exact question.",
        bullets: [
          "Categorical counts or proportions: horizontal or vertical bar chart (avoid pie charts for >2–3 slices).",
          "Single numeric distribution: histogram (shape, skew, peaks) or box/violin plot with raw points when n is small.",
          "Two numeric variables: scatter plot (reveals linear/nonlinear pattern, clusters, and outliers).",
          "Ordered change over time: line plot with consistent time spacing.",
        ],
      },
      {
        heading: "Move beyond bar charts for continuous data",
        text: "Weissgerber et al. (2015) showed that bar charts of means ± SE/SD hide skew, outliers, bimodal distributions, and unequal group sizes—making very different datasets look identical. Show the actual distribution or individual data points whenever feasible.",
        callout: "Rule of thumb: use bars for counts/proportions starting at zero; for continuous outcomes, prefer dot/strip plots (small n), box plots, or histograms.",
      },
      {
        heading: "Prevent visual distortion and unreadable palettes",
        text: "Even accurate numbers can mislead if drawn poorly. Check baselines, shared panel axes, colorblind-safe palettes, and explicit denominator/exclusion annotations before putting a figure into a manuscript.",
        bullets: [
          "Bar charts must start at zero because viewers compare bar lengths.",
          "Avoid dual y-axes and unnecessary 3D effects.",
          "Keep scales identical when comparing panels side by side.",
          "Include units, n, and uncertainty intervals (e.g., 95% CI) where estimates are shown.",
        ],
      },
    ],
    reportTemplate: "Figure [k] displays [variable with units] across [groups/time] among [population] (n = [valid n]; [missing] missing). [Box plot / histogram / bar chart] summarizes [median, IQR, and individual outliers / counts and valid %].",
    commonMistakes: [
      "Using a bar chart of means for small continuous samples, hiding outliers or bimodal clusters.",
      "Starting a bar chart y-axis above zero (making a small difference look dramatic).",
      "Using red-green color encoding alone without labels, shapes, or colorblind-safe contrast.",
    ],
    terms: [
      ["Encoding", "How data values map to visual properties such as position, length, angle, or color."],
      ["Zero baseline", "Starting a bar-chart axis at 0 so lengths accurately reflect ratios."],
      ["Bimodal distribution", "A distribution with two distinct peaks/clusters that a single mean obscures."],
      ["Overplotting", "Data points stacking on top of each other so density is hidden."],
      ["Colorblind-safe palette", "Distinct hues/luminance readable by viewers with color-vision deficiencies."],
    ],
    check: {
      prompt: "For inspecting the relationship between two continuous numeric variables (e.g., age and systolic BP), which default plot is clearest?",
      options: ["A 3D pie chart", "A scatter plot", "A stacked bar chart", "A single mean bar"],
      answer: 1,
      explanation: "A scatter plot displays every paired observation directly, revealing direction, curvature, clusters, and outliers.",
    },
    quiz: [
      {
        prompt: "For inspecting the relationship between two continuous numeric variables (e.g., age and systolic BP), which default plot is clearest?",
        options: ["A 3D pie chart", "A scatter plot", "A stacked bar chart", "A single mean bar"],
        answer: 1,
        explanation: "A scatter plot directly maps each pair onto x and y axes so pattern and outliers are immediately visible.",
      },
      {
        prompt: "Why did Weissgerber et al. (2015) advise against bar graphs for small continuous samples?",
        options: ["Bar graphs cannot show whole numbers", "Many completely different distributions (skewed, bimodal, outliers) produce identical mean bars", "Bar graphs always invert the x-axis", "Journals ban all figures"],
        answer: 1,
        explanation: "Summary bars conceal raw spread, outliers, and multimodal shapes; showing individual points or distributions is far more transparent.",
      },
      {
        prompt: "Why must a bar chart's value axis start at zero?",
        options: ["To save printer ink", "Because readers judge bar values by their visual length relative to the baseline", "To make every bar equal height", "To hide missing data"],
        answer: 1,
        explanation: "Truncating a bar baseline exaggerates relative differences visually.",
      },
      {
        prompt: "Three clinics all have mean waiting time = 22.5 min, but Clinic C has patients waiting either ~11 min or ~34 min. Which plot reveals this immediately?",
        options: ["A bar chart of the three means", "A dot plot / strip plot or histogram per clinic", "A single pie chart", "A table with only the grand mean"],
        answer: 1,
        explanation: "Plotting the actual values or histogram exposes both clusters clearly, whereas mean bars hide the bimodal pattern.",
      },
    ],
    references: [
      { label: "Weissgerber TL, Milic NM, Winham SJ, Garovic VD (2015). Beyond Bar and Line Graphs: Time for a New Data Presentation Paradigm. PLoS Biology, 13(4): e1002128 (PMC4406565).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4406565/" },
      { label: "Wilke CO (2019). Fundamentals of Data Visualization.", href: "https://clauswilke.com/dataviz/" },
    ],
  },
  {
    id: "studio-charts",
    module: "03 · Studio modules",
    eyebrow: "Lesson 8",
    title: "Analysis Studio Charts",
    summary: "Navigate every control in Studio's Charts tab—and hand off figures cleanly to Graph Builder or print.",
    minutes: 9,
    objectives: [
      "Use Studio's actual Charts controls: % / # toggle, Histogram vs. Box plot, click-to-stratify, and Responses over time.",
      "Verify active cohort counts (filtered N vs. raw N) and valid-response denominators before exporting.",
      "Move cleanly from quick exploration in Charts to custom publication figures in Graph Builder or Print Figures.",
    ],
    sections: [
      {
        heading: "What Studio's Charts tab actually generates",
        text: "Unlike generic plotting software, the Charts tab automatically builds one card per question using the active cohort filter—so you can audit your data visually in seconds.",
        bullets: [
          "Responses over time: daily submission line chart (appears once submissions span ≥ 2 calendar dates).",
          "Categorical & multi-choice cards: bar charts with the `% / #` toggle (percentages use valid answered responses, not missing).",
          "LINEAR_SCALE cards: score distribution bars alongside Mean and SD.",
          "NUMBER cards: toggle between Histogram (3–10 bins via ⌈√n⌉) and Box plot (1.5×IQR whiskers with orange outlier points).",
          "Derived / operationalized variables (`R…` / `D…`): rendered in their own section below raw questions.",
        ],
      },
      {
        heading: "Click-to-stratify: powerful, but check the pill",
        text: "Clicking any category bar in Charts sets an active cohort filter (`Active Cohort Stratification`) that updates Charts, Table 1, Cross-Tabs, Group Tests, Regression, and Power simultaneously. Always clear it before quoting whole-study numbers.",
        callout: "Check `N = filtered / raw` at the top left of Analysis Studio before taking screenshots or printing figures—silent active filters are one of the easiest ways to misreport a cohort size.",
      },
      {
        heading: "Print Figures vs. Graph Builder",
        text: "Use Print Figures (under the More menu) for a quick printable overview of your current cohort cards. When you need custom axes, D3 figure types (grouped bar, box, scatter, line), colors, or manuscript captions, choose Graph Builder from the More menu to open your study dataset directly there.",
        bullets: [
          "Pair every exported figure with population, units, valid n, and exclusion criteria.",
          "Keep underlying raw tables/exports alongside figures for reproducibility.",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Charts and note the header `N = …` count.",
      "Toggle `%` and `#` on a categorical question, then switch a numeric card between Histogram and Box plot.",
      "Click a category bar to test Click-to-Stratify, verify the emerald filter pill updates `N = filtered / raw`, then click Clear Filter.",
      "Try Print Figures for a quick PDF/print snapshot, or choose Graph Builder from the More menu for customizable manuscript charts.",
    ],
    reportTemplate: "Figures were generated in Tinat Analysis Studio from the [unfiltered / filtered] analytic cohort (N = [n] of [raw N] collected). Numeric distributions are shown as [histograms / 1.5×IQR box plots]; categorical items display valid response percentages (missing counts noted in Table 1).",
    commonMistakes: [
      "Forgetting an active Click-to-Stratify bar filter or `Filter` rule is still turned on before copying figures.",
      "Exporting a Print Figures snapshot without noting units, missing counts, or exclusion criteria in the caption.",
      "Relying solely on default histograms when comparing subgroups—use Graph Builder or Table 1 side-by-side summaries.",
    ],
    terms: [
      ["Click-to-stratify", "Clicking a bar in Charts to filter every Studio tab to that subgroup."],
      ["Active cohort N", "Number of responses remaining after manual exclusions, cleaning toggles, and filter rules."],
      ["Responses over time", "Daily line chart tracking submission volume across study dates."],
      ["Print Figures", "Built-in print-friendly view exporting Studio's current question cards."],
      ["Graph Builder", "Tinat's customizable D3 visualization tool linked directly from Analysis Studio."],
    ],
    check: {
      prompt: "Before printing or exporting a figure from Studio's Charts tab, what should you verify first?",
      options: ["Only that the colors look nice", "Active cohort filter, header N vs. raw N, valid denominator, units, and labels", "That p is below 0.05", "That every bar has the same height"],
      answer: 1,
      explanation: "A clean visual is misleading if an unintended filter, wrong denominator, or missing unit label is active.",
    },
    quiz: [
      {
        prompt: "Before printing or exporting a figure from Studio's Charts tab, what should you verify first?",
        options: ["Only that the colors look nice", "Active cohort filter, header N vs. raw N, valid denominator, units, and labels", "That p is below 0.05", "That every bar has the same height"],
        answer: 1,
        explanation: "Confirming cohort filters, denominators, and labels ensures the figure matches your stated analysis population.",
      },
      {
        prompt: "In Studio's Charts tab, if 6 of 9 valid respondents pick 'Yes' and 1 respondent skipped the question (total N = 10), what % does 'Yes' show?",
        options: ["60%", "67% (6 of 9 valid responses)", "10%", "90%"],
        answer: 1,
        explanation: "Studio's Charts tab divides single-choice and Likert percentages by valid answered responses (6/9 = 66.7%, rounded to 67%).",
      },
      {
        prompt: "What happens when you click a category bar inside Studio's Charts tab?",
        options: ["It deletes those records permanently", "It applies a global cohort filter across all Studio tabs until you click Clear Filter", "It runs a logistic regression automatically", "It changes the question type"],
        answer: 1,
        explanation: "Click-to-stratify sets an active cohort filter shared by Charts, Table 1, Cross-Tabs, Group Tests, Regression, and Power.",
      },
      {
        prompt: "When should you click Graph Builder instead of using Print Figures?",
        options: ["When you want customizable D3 chart types, axes, labels, and publication styling", "Only when the study has zero responses", "To delete duplicate submissions", "To configure server backups"],
        answer: 0,
        explanation: "Print Figures prints quick card snapshots; Graph Builder provides full D3 chart customization using your study data.",
      },
    ],
    references: [
      { label: "Wilke CO (2019). Fundamentals of Data Visualization, Ch. 29: Telling a Story and Making a Point.", href: "https://clauswilke.com/dataviz/" },
      { label: "Weissgerber TL, Milic NM, Winham SJ, Garovic VD (2015). Beyond Bar and Line Graphs: Time for a New Data Presentation Paradigm. PLoS Biology, 13(4): e1002128 (PMC4406565).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4406565/" },
    ],
  },
  {
    id: "table1-workbench",
    module: "03 · Studio modules",
    eyebrow: "Lesson 9",
    title: "Table 1, Cleaning and Codebook",
    summary: "Build reproducible baseline tables, understand automatic stratification tests, and avoid the Table 1 fallacy.",
    minutes: 14,
    objectives: [
      "Generate overall and stratified manuscript Table 1 summaries using Studio's Copy Table (TSV) and CSV export.",
      "Know exactly which hypothesis test Table 1 runs automatically—and its subgroup edge cases.",
      "Avoid baseline significance-testing misuse in randomized trials (the Table 1 fallacy, PMC12677328).",
    ],
    sections: [
      {
        heading: "How Studio's Table 1 builds summaries and tests",
        text: "Table 1 follows the familiar medical-journal structure popularized by packages like gtsummary (Sjoberg et al., 2021): categorical rows show `n (%)` and numeric rows toggle between `Mean ± SD` and `Median [Q1–Q3]`.",
        bullets: [
          "Toggling Mean ± SD on a stratified Table 1 runs Welch's t-test (2 groups) or One-Way ANOVA (3+ groups).",
          "Toggling Median [IQR] automatically switches numeric tests to Mann–Whitney U (2 groups) or Kruskal–Wallis (3+ groups).",
          "Categorical rows run uncorrected Pearson χ², switching to 2-sided Fisher's exact for 2×2 tables with any expected count < 5 (larger sparse tables show `χ² (sparse)`).",
          "Edge case: subgroups with only n = 1 valid observation are silently omitted from the numeric p-value calculation.",
        ],
      },
      {
        heading: "The Table 1 fallacy: be careful with baseline p-values",
        text: "In randomized controlled trials (RCTs), testing baseline balance with p-values is statistically inappropriate because groups were assigned by chance—any difference is by definition random noise (PMC12677328). Even in observational studies, use Table 1 mainly to describe who participated and identify clinically important imbalances rather than scanning for p < 0.05.",
        callout: "Do not choose covariates for regression solely because baseline p < 0.05 in Table 1—choose confounders from subject-matter knowledge and study design.",
      },
      {
        heading: "Cleaning Workbench & Codebook caveats",
        text: "The Data Cleaning & Audit sub-tab shows up to the first 100 records in the scrollable table (use Exclude Flagged in the More menu to apply across the full dataset). In Codebook & Completeness, editing variable codes, levels, units, or definitions stores changes in browser `localStorage`—document them in your study protocol before switching devices.",
        bullets: [
          "Copy Table exports tab-separated (TSV) text ready to paste straight into Word, Google Docs, or Excel.",
          "CSV exports headers including exact subgroup sample sizes `(n=…)` and test labels.",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Table 1 & Cleaning → Table 1 (Manuscript Summary).",
      "Choose a grouping variable under Stratify Table 1 by variable (optional), then toggle Mean ± SD vs. Median [IQR] and inspect the test name shown beneath each p-value.",
      "Click Copy Table (for Word/Docs) or CSV, then switch to Codebook & Completeness to verify valid/missing counts per item.",
    ],
    reportTemplate: "Table 1 summarizes baseline characteristics of the analytic cohort (N = [n]), overall and stratified by [grouping variable]. Values are presented as n (%) for categorical variables, mean ± SD for symmetric numeric variables, and median [Q1–Q3] for skewed variables. [For observational studies only: exploratory group comparisons used Welch's t / ANOVA, Mann–Whitney U / Kruskal–Wallis, or χ² / Fisher's exact tests as noted.]",
    commonMistakes: [
      "Running baseline p-values in an RCT to 'prove' randomization worked (Table 1 fallacy).",
      "Assuming Table 1 keeps the same statistical test when toggling between Mean ± SD and Median [IQR].",
      "Assuming the Data Cleaning table displays more than the first 100 rows without checking the footnote.",
    ],
    terms: [
      ["Table 1", "Summary table presenting baseline/cohort characteristics overall and optionally by subgroup."],
      ["Table 1 fallacy (baseline testing)", "Misuse of null-hypothesis p-values on randomized baseline variables to test whether randomization succeeded."],
      ["Stratification", "Splitting Table 1 columns by a categorical variable (e.g., exposure or clinic site)."],
      ["TSV copy", "Tab-separated text copied cleanly for direct pasting into Word, Docs, or spreadsheets."],
      ["Data dictionary / Codebook", "Record of variable codes, measurement levels, units, definitions, and missingness."],
    ],
    check: {
      prompt: "When you toggle Table 1 from 'Mean ± SD' to 'Median [IQR]' on a 2-group stratified table, what happens to numeric p-values?",
      options: ["They stay Welch's t-test", "Studio automatically switches to Mann–Whitney U", "They are deleted", "They switch to Fisher's exact"],
      answer: 1,
      explanation: "Studio ties the Table 1 numeric test directly to the display toggle: Welch t/ANOVA for Mean ± SD, and Mann–Whitney/Kruskal–Wallis for Median [IQR].",
    },
    quiz: [
      {
        prompt: "When you toggle Table 1 from 'Mean ± SD' to 'Median [IQR]' on a 2-group stratified table, what happens to numeric p-values?",
        options: ["They stay Welch's t-test", "Studio automatically switches to Mann–Whitney U", "They are deleted", "They switch to Fisher's exact"],
        answer: 1,
        explanation: "Studio switches automatically from Welch's t (or ANOVA for 3+ groups) to Mann–Whitney U (or Kruskal–Wallis for 3+ groups).",
      },
      {
        prompt: "Why do meta-research studies (e.g., PMC12677328) discourage baseline p-values in randomized controlled trials?",
        options: ["Randomization already assigns groups by chance, so baseline p-values test a null known to be true", "Means cannot be calculated in RCTs", "Tables cannot contain numbers", "p-values are only for qualitative data"],
        answer: 0,
        explanation: "In properly randomized trials, any baseline imbalance occurs by chance; describe baseline distributions instead of significance-testing them.",
      },
      {
        prompt: "What happens in Table 1 if a stratified 2×2 categorical row has an expected count below 5?",
        options: ["It deletes the entire column", "It switches to two-sided Fisher's exact test", "It adds 100 to every cell", "It converts the variable to numeric"],
        answer: 1,
        explanation: "For 2×2 tables with any expected count < 5, Table 1 replaces uncorrected χ² with Fisher's exact test (larger sparse tables display `χ² (sparse)`).",
      },
      {
        prompt: "What should you remember if a study has 250 responses and you open the Data Cleaning & Audit table?",
        options: ["The table shows only the first 100 rows; use the global Exclude Flagged toggle to apply across all 250 records", "Records 101–250 are deleted", "Duplicate checks stop working", "SPSS export only includes 100 rows"],
        answer: 0,
        explanation: "The scrollable workbench caps rendering at 100 rows for speed, while global cleaning toggles and exports cover the entire dataset.",
      },
    ],
    references: [
      { label: "Sjoberg DD, Whiting K, Curry M, Lavery JA, Larmarange J (2021). Reproducible Summary Tables with the gtsummary Package. The R Journal, 13(1): 570–580.", href: "https://journal.r-project.org/archive/2021/RJ-2021-053/index.html" },
      { label: "The Enduring Table 1 Fallacy: A Meta-research Study of Baseline Testing in Anesthesiology and Pain Trials (PMC12677328).", href: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12677328/" },
    ],
  },
  {
    id: "crosstabs",
    module: "03 · Studio modules",
    eyebrow: "Lesson 10",
    title: "Cross-Tabs and categorical inference",
    summary: "Run contingency tables, understand exact χ² / Fisher rules, and interpret OR vs. RR without overclaiming.",
    minutes: 14,
    objectives: [
      "Compute row percentages, expected counts, Pearson χ², Cramér's V, odds ratio (OR), and risk ratio (RR).",
      "Know Studio's exact formulas: uncorrected Pearson χ² (no Yates), Fisher's exact rule, and Wald/Woolf OR 95% CI.",
      "Avoid misinterpreting OR as RR when the outcome is common (PMC3348192) or reporting RR in case-control designs.",
    ],
    sections: [
      {
        heading: "Exact formulas used in Studio's Cross-Tabs (χ²) tab",
        text: "Software packages differ on continuity corrections and small-sample rules. Knowing Studio's exact choices keeps your methods section transparent and reproducible:",
        bullets: [
          "Empty rows/columns (zero marginals) are excluded automatically so df and Cramér's V are not inflated.",
          "Chi-square: uncorrected Pearson χ² (no Yates continuity correction). Note: Campbell (2007) alternatively recommends the N − 1 chi-square when all expected counts ≥ 1.",
          "Fisher's exact (2-sided): computed for EVERY 2×2 table alongside χ². Studio switches its significance banner to Fisher's exact whenever any expected count < 5.",
          "Odds Ratio (OR): `(a×d)/(b×c)` with Wald/Woolf 95% CI `exp(ln(OR) ± 1.96·√(1/a+1/b+1/c+1/d))`. Omitted if any cell is 0 (no Haldane +0.5 correction).",
          "Relative Risk (RR): shown on 2×2 tables with NO confidence interval and regardless of study design—only report it when prospective risks apply!",
        ],
      },
      {
        heading: "Expected counts and independence matter",
        text: "Both Pearson χ² and Fisher's exact require independent observations (one row per participant, no repeated measurements). Inspect expected counts `(row total × col total) / N` alongside row percentages.",
        callout: "Do not use Cross-Tabs on `MULTIPLE_CHOICE` (checkbox) questions—respondents can appear in more than one cell, violating independence.",
      },
      {
        heading: "Odds ratio vs. risk ratio (Bland & Altman, 2000; PMC3348192)",
        text: "An odds ratio compares the odds of an outcome across two groups; a risk ratio compares probabilities. When an outcome is rare (< ~10%), OR ≈ RR. When an outcome is common, the OR is ALWAYS farther from 1.0 than the RR—never say '3.5 times more likely' for an OR of 3.5!",
        bullets: [
          "Name the row/column reference levels explicitly.",
          "Report counts, row %, test statistic (χ², df, p or Fisher p), Cramér's V, and OR with 95% CI.",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Cross-Tabs (χ²).",
      "Select distinct categorical (or recoded `R…`) variables for Row and Column.",
      "Review cell counts + row %, expected-count warning (if any), Pearson χ² (df, p), Fisher Exact p (for 2×2), Cramér's V, and OR [95% CI]. Only quote RR for cohort/RCT designs.",
    ],
    reportTemplate: "Categorical association between [exposure] and [outcome] (N = [n]) was evaluated using [uncorrected Pearson χ² / two-sided Fisher's exact test]. [Exposed %] ([a/r1]) vs. [unexposed %] ([c/r2]); χ²([df]) = [stat], p = [p] [or Fisher p = [fp]], Cramér's V = [V], crude OR = [OR] (95% CI [lo]–[hi]; ref: [ref]).",
    commonMistakes: [
      "Interpreting an OR of 3.5 as '3.5 times the risk' when the outcome is common (use '3.5 times the odds').",
      "Reporting RR from a case-control study (baseline risk is fixed by sampling design, so RR is invalid).",
      "Assuming Studio applies Yates's continuity correction—it uses uncorrected Pearson χ².",
    ],
    terms: [
      ["Expected count", "Cell count expected under independence: (Row total × Column total) / N."],
      ["Pearson χ² (uncorrected)", "Test statistic Σ(O − E)² / E without Yates's continuity correction."],
      ["Fisher's exact test", "Exact two-sided hypergeometric test for 2×2 tables, especially when expected counts are small (< 5)."],
      ["Cramér's V", "Standardized effect size for contingency tables from 0 (no association) to 1."],
      ["Odds ratio (OR)", "Ratio of odds across two categories; diverges from RR when outcomes are common."],
    ],
    check: {
      prompt: "In Studio's Cross-Tabs tab, when does the significance headline switch from Pearson χ² to Fisher's exact p?",
      options: ["Never", "On 2×2 tables when any expected cell count is below 5", "Only when N > 1,000", "When OR equals 1.0"],
      answer: 1,
      explanation: "Studio displays Fisher's exact p for every 2×2 table and switches its significance decision to Fisher's exact when any expected count < 5.",
    },
    quiz: [
      {
        prompt: "In Studio's Cross-Tabs tab, when does the significance headline switch from Pearson χ² to Fisher's exact p?",
        options: ["Never", "On 2×2 tables when any expected cell count is below 5", "Only when N > 1,000", "When OR equals 1.0"],
        answer: 1,
        explanation: "On 2×2 tables with any expected count < 5, Studio uses two-sided Fisher's exact p to determine the significance banner.",
      },
      {
        prompt: "Which χ² variant does Tinat Studio compute?",
        options: ["Yates-corrected χ²", "Uncorrected Pearson χ²", "Mantel–Haenszel stratified χ²", "McNemar paired χ²"],
        answer: 1,
        explanation: "Both Table 1 and Cross-Tabs compute uncorrected Pearson χ² (no Yates correction).",
      },
      {
        prompt: "If 60% of exposed and 30% of unexposed participants experience an outcome, why is OR (3.50) larger than RR (2.00)?",
        options: ["Rounding error", "Odds ratios diverge from risk ratios whenever the outcome is common (not rare)", "Fisher's exact changed the counts", "Sample size was even"],
        answer: 1,
        explanation: "When outcomes are common, odds inflate faster than probabilities, so OR always overestimates RR in magnitude (PMC3348192).",
      },
      {
        prompt: "Why does Studio omit the Odds Ratio and 95% CI when a 2×2 cell count is 0?",
        options: ["Woolf/Wald log-OR SE divides by cell counts (1/a + 1/b + 1/c + 1/d) and Studio applies no +0.5 correction", "Zero outcomes mean p = 0.001", "Zero cells are converted to 10 automatically", "Only R can count zeros"],
        answer: 0,
        explanation: "Without a continuity/Haldane (+0.5) adjustment or exact CI, a zero cell makes standard Wald/Woolf OR or its SE undefined.",
      },
    ],
    references: [
      { label: "Campbell I (2007). Chi-squared and Fisher–Irwin tests of two-by-two tables with small sample recommendations. Statistics in Medicine, 26(19): 3661–3675.", href: "https://zendy.io/title/10.1002/sim.2832" },
      { label: "Bland JM, Altman DG (2000). Statistics Notes: The odds ratio. BMJ, 320(7247): 1468 (PMC1127651).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC1127651/" },
      { label: "Overestimation of risk ratios by odds ratios in trials and cohort studies: alternatives to logistic regression (PMC3348192).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3348192/" },
    ],
  },
  {
    id: "group-tests",
    module: "03 · Studio modules",
    eyebrow: "Lesson 11",
    title: "Group Tests",
    summary: "Compare numeric outcomes across 2 or 3+ independent groups using Studio's exact parametric and rank tests.",
    minutes: 14,
    objectives: [
      "Choose between Parametric and Non-parametric routes in Studio based on distribution, outliers, and group count.",
      "Know Studio's exact methods: Welch's t-test (pooled-SD Cohen's d), tie-corrected asymptotic Mann–Whitney U, One-Way ANOVA (η²), and Kruskal–Wallis (ε²).",
      "Recognize Studio's limits: no paired/repeated-measures tests and no post-hoc pairwise tests after 3+ group omnibus tests.",
    ],
    sections: [
      {
        heading: "Parametric route in Studio (2 vs. 3+ groups)",
        text: "Parametric tests compare group means under approximate normality (or sufficiently large n) and independent observations. Studio picks the test automatically from the number of non-empty subgroups:",
        bullets: [
          "2 independent groups → Welch's Independent t-test (Welch–Satterthwaite df, unequal variances allowed—NOT pooled Student's t), mean difference with 95% CI, and pooled-SD Cohen's d.",
          "3+ independent groups → One-Way ANOVA (F, df1/df2, p, and eta-squared η²). Warns when any subgroup has n < 10.",
        ],
      },
      {
        heading: "Non-parametric (rank-based) route in Studio",
        text: "When distributions are strongly skewed, ordinal (`LINEAR_SCALE`), or contain influential outliers, rank tests compare distributions without assuming normal errors:",
        bullets: [
          "2 independent groups → Mann–Whitney U (asymptotic normal approximation with exact N(N − 1) tie correction, no continuity correction, rank-biserial r). Warns when combined N < 10.",
          "3+ independent groups → Kruskal–Wallis H (tie-corrected chi-square approximation, df = k − 1, epsilon-squared ε²).",
          "Rank tests assess stochastic dominance / rank distributions—only interpret as a 'difference in medians' when group distributions have similar shapes.",
        ],
      },
      {
        heading: "Important limits: paired data & post-hoc comparisons",
        text: "Two things Studio does NOT run automatically:",
        callout: "Paired / before-after observations violate independence—never feed them into Group Tests (use paired t-test or Wilcoxon signed-rank in R/SPSS). Likewise, a significant ANOVA or Kruskal–Wallis only says 'at least one group differs'—run pairwise post-hoc tests (Tukey HSD / Dunn) externally.",
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Group Tests.",
      "Pick a numeric or LINEAR_SCALE Outcome and a categorical (or recoded `R…`) grouping factor.",
      "Toggle Parametric vs. Non-parametric to compare test statistics, effect sizes (Cohen's d, rank-biserial r, η², ε²), warnings, and the subgroup summary table (n, Mean ± SD, Median [IQR], Min–Max).",
    ],
    reportTemplate: "[Group A] (n = [n1], mean [M1] ± [SD1] [or median Med1, IQR Q1–Q3]) was compared with [Group B] (n = [n2], ...) using [Welch's independent t-test / Mann–Whitney U test / one-way ANOVA / Kruskal–Wallis H test]: [t(df) / U / F(df1,df2) / H(df)] = [stat], p = [p], [effect size label] = [es] [95% CI if Welch t].",
    commonMistakes: [
      "Feeding before/after repeated measurements from the same participants into an independent-groups test.",
      "Assuming Studio runs Student's pooled-variance t-test—it always runs Welch's t-test for 2 parametric groups.",
      "Claiming 'Group 2 beat Group 3' from an omnibus ANOVA/Kruskal–Wallis p-value alone without post-hoc pairwise testing.",
    ],
    terms: [
      ["Welch's t-test", "Two-group mean comparison that does NOT assume equal variances (uses Welch–Satterthwaite df)."],
      ["Mann–Whitney U", "Rank-based test for two independent groups (asymptotic normal with exact N(N−1) tie correction in Studio)."],
      ["One-Way ANOVA", "Omnibus parametric comparison of means across 3+ independent groups (reports η²)."],
      ["Kruskal–Wallis H", "Omnibus rank-based comparison across 3+ independent groups (reports ε²)."],
      ["Paired observations", "Repeated or matched measurements from the same unit—require paired tests, not independent tests."],
    ],
    check: {
      prompt: "A participant contributes both a before-training and an after-training score. Which assumption is violated by Studio's Group Tests?",
      options: ["Categorical coding", "Independence of observations (scores are paired)", "Sample size must be zero", "Scores cannot be numeric"],
      answer: 1,
      explanation: "Before/after scores from the same participant are correlated, violating the independence assumption of Welch t, Mann–Whitney, ANOVA, and Kruskal–Wallis.",
    },
    quiz: [
      {
        prompt: "A participant contributes both a before-training and an after-training score. Which assumption is violated by Studio's Group Tests?",
        options: ["Categorical coding", "Independence of observations (scores are paired)", "Sample size must be zero", "Scores cannot be numeric"],
        answer: 1,
        explanation: "Repeated observations on the same person require a paired test (e.g., paired t-test or Wilcoxon signed-rank).",
      },
      {
        prompt: "Which two-group parametric test does Tinat Studio always run?",
        options: ["Pooled-variance Student's t-test", "Welch's independent t-test (unequal variances allowed)", "Paired t-test", "One-sample z-test"],
        answer: 1,
        explanation: "Studio always uses Welch's t-test with Welch–Satterthwaite degrees of freedom (and pooled-SD Cohen's d for effect size).",
      },
      {
        prompt: "A 3-group One-Way ANOVA yields F(2, 12) = 15.89, p = 0.0004. What can you validly conclude from this alone?",
        options: ["Every pair of groups differs significantly", "At least one group mean differs from the others; post-hoc tests are needed to identify which pairs", "Group 2 caused the difference", "Normality is proven"],
        answer: 1,
        explanation: "An omnibus test detects an overall difference across groups but does not specify which individual pairs differ.",
      },
      {
        prompt: "When is it safest to switch Studio from Parametric to Non-parametric?",
        options: ["Only when Parametric gives p > 0.05", "When distributions are strongly skewed, contain severe outliers, or use short ordinal scales", "Whenever group sizes are equal", "Never"],
        answer: 1,
        explanation: "Choose tests from data distribution and design—never by shopping for a lower p-value.",
      },
    ],
    references: [
      { label: "Diez D, Çetinkaya-Rundel M, Barr CD. OpenIntro Statistics (4th ed.), Ch. 7: Inference for Numerical Data.", href: "https://open.umn.edu/opentextbooks/textbooks/openintro-statistics" },
      { label: "Rush University. Reference Table for Choosing the Right Statistical Test [VERIFY direct PDF availability].", href: "https://www.rushu.rush.edu/sites/default/files/2025-10/Reference%20Table%20for%20Choosing%20the%20Right%20Statistical%20Test.pdf" },
    ],
  },
  {
    id: "studio-regression",
    module: "04 · Studio models",
    eyebrow: "Lesson 12",
    title: "Regression and OR",
    summary: "Run Studio's Binary Logistic Regression (COR & AOR) and Correlation / Simple Linear Regression workbenches accurately.",
    minutes: 15,
    objectives: [
      "Configure binary outcomes (event y = 1 vs. reference), predictors, and reference categories in Studio's Logistic Regression tab.",
      "Read Crude OR, Adjusted OR, Wald 95% CI, McFadden / Nagelkerke R², and differing complete-case n values accurately.",
      "Use Studio's Correlation & Linear Regression sub-tab (Pearson r with 95% CI, Spearman ρ, R², OLS slope and p).",
    ],
    sections: [
      {
        heading: "Binary Logistic Regression workbench (what Studio computes)",
        text: "Studio fits multivariable logistic regression via Newton–Raphson / IRLS with a small ridge guard (`1e-6`), reporting Wald χ² (`df = 1`), Wald 95% CI (`exp(β ± 1.96·SE)`), McFadden R², and Nagelkerke R².",
        bullets: [
          "Minimum requirement: ≥ 6 complete-case rows with at least 1 event and 1 non-event.",
          "Event coding: if your chosen outcome has 3+ categories, Studio treats the selected event as y = 1 and silently collapses ALL other categories into y = 0—recode explicitly first if you need a cleaner comparison!",
          "Sample size honesty: Crude OR uses each predictor's own complete cases, while Adjusted OR uses multivariable complete cases. Studio prints `n = …` beneath Crude OR whenever those counts differ.",
          "Built-in warnings: flags low events (< 5 cases or non-cases), large SE (> 10) or OR (> 1000), and iteration cap (possible quasi-complete separation). Studio does NOT run Cook's distance, leverage, or Hosmer–Lemeshow calibration checks.",
        ],
      },
      {
        heading: "Correlation & Simple Linear Regression sub-tab",
        text: "Switching to Correlation & Linear Regression evaluates two distinct numeric or `LINEAR_SCALE` variables (paired `n ≥ 3`).",
        bullets: [
          "Pearson r: linear correlation with exact t-test p-value (df = n − 2) and Fisher-z 95% CI.",
          "Spearman ρ: monotonic rank correlation with t-approximation p-value (df = n − 2).",
          "Simple linear fit: OLS equation `ŷ = slope·x + intercept`, R² (% variance explained), and Slope p-value.",
        ],
      },
      {
        heading: "Reading the table safely (preview of Lesson 15)",
        text: "Every categorical predictor's OR is relative to its listed reference category (`Ref: …`). Remember: adjusting for covariates estimates conditional association—not proven causation—and you should inspect the 'Table 2 fallacy' in Lesson 15 before interpreting confounder rows causally.",
        callout: "Wide CIs like [1.11, 160.12] signal low precision or sparse cells—even when p < 0.05! Report the interval width honestly.",
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Regression & OR.",
      "Under Logistic Regression, pick your Dependent Outcome Variable, confirm the Target Case / Event Category (`y = 1`), and tick your justified predictors.",
      "Inspect Complete-Case N, Events count, pseudo-R², any amber warnings, reference labels, and Crude vs. Adjusted OR (95% CI). Click Copy OR Table for TSV export.",
      "Switch to Correlation & Linear Regression to inspect Pearson r [95% CI], Spearman ρ, R², OLS equation, Slope p, and the scatter plot.",
    ],
    reportTemplate: "Binary logistic regression (complete-case N = [n], [events] events; Nagelkerke R² = [r2]%) estimated crude and adjusted odds ratios using Wald 95% confidence intervals. Relative to [reference], [exposure] showed COR = [cor] ([lo]–[hi], p = [p]) and AOR = [aor] ([lo]–[hi], p = [p]) after adjusting for [covariates].",
    commonMistakes: [
      "Running logistic regression on a 3+ category outcome without realizing Studio collapses all non-event categories into 0.",
      "Ignoring amber warnings for low events (< 5), huge SE (> 10), or OR > 1000 caused by sparse cells or separation.",
      "Assuming Studio computes Cook's distance, VIF, or Hosmer–Lemeshow goodness-of-fit—verify advanced diagnostics in R/SPSS.",
    ],
    terms: [
      ["COR (Crude OR)", "Univariable odds ratio estimated with one predictor at a time."],
      ["AOR (Adjusted OR)", "Odds ratio from a multivariable model conditional on the other included predictors."],
      ["Wald 95% CI", "Large-sample interval exp(β ± 1.96 × SE) reported by Studio's logistic model."],
      ["Pseudo-R² (McFadden / Nagelkerke)", "Relative likelihood-based fit indices—not identical to linear regression's % variance explained."],
      ["Quasi-complete separation", "Sparse pattern where a predictor nearly perfectly separates y = 0 and y = 1, inflating β and SE."],
    ],
    check: {
      prompt: "In Studio's Logistic Regression tab, what must you always check for every categorical predictor row?",
      options: ["The file size", "Its named reference category (`Ref: …`), event count, and CI width", "Whether the chart is blue", "Whether p is zero"],
      answer: 1,
      explanation: "An odds ratio only has meaning relative to its stated reference category, and sparse events yield unstable, wide CIs.",
    },
    quiz: [
      {
        prompt: "In Studio's Logistic Regression tab, what must you always check for every categorical predictor row?",
        options: ["The file size", "Its named reference category (`Ref: …`), event count, and CI width", "Whether the chart is blue", "Whether p is zero"],
        answer: 1,
        explanation: "Every categorical OR compares against its reference category, and sparse cells create wide, fragile intervals.",
      },
      {
        prompt: "What happens if you choose a 4-category outcome variable in Studio's Logistic Regression workbench?",
        options: ["It fits multinomial logistic regression", "It sets your chosen event category to y = 1 and collapses the other 3 categories into y = 0", "It drops 2 categories randomly", "It runs ANOVA instead"],
        answer: 1,
        explanation: "Studio fits binary logistic regression only, so all non-event levels combine into y = 0.",
      },
      {
        prompt: "Why can Crude OR show a different sample size (`n = …`) than Adjusted OR in Studio's table?",
        options: ["A rounding bug", "Each Crude OR uses that single predictor's complete cases, while Adjusted OR requires non-missing values across ALL selected predictors", "Crude OR drops events", "Adjusted OR doubles every row"],
        answer: 1,
        explanation: "Missingness in another covariate shrinks the multivariable complete-case N; Studio shows `n` beneath Crude OR whenever it differs.",
      },
      {
        prompt: "Which diagnostic is NOT built into Tinat Studio's logistic workbench?",
        options: ["Low event count warning (< 5)", "Iteration cap / possible separation warning", "Cook's distance and Hosmer–Lemeshow calibration test", "Large SE (> 10) warning"],
        answer: 2,
        explanation: "Studio checks event counts, large SE/OR, and convergence only; run leverage, VIF, Cook's distance, and calibration checks in R/SPSS for final manuscripts.",
      },
    ],
    references: [
      { label: "Bland JM, Altman DG (2000). Statistics Notes: The odds ratio. BMJ, 320(7247): 1468 (PMC1127651).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC1127651/" },
      { label: "Overestimation of risk ratios by odds ratios in trials and cohort studies: alternatives to logistic regression (PMC3348192).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3348192/" },
      { label: "Westreich D, Greenland S (2013). The Table 2 Fallacy: Presenting and Interpreting Confounder and Modifier Coefficients. Am J Epidemiol, 177(4): 292–298.", href: "https://pubmed.ncbi.nlm.nih.gov/23371353/" },
    ],
  },
  {
    id: "power",
    module: "04 · Studio models",
    eyebrow: "Lesson 13",
    title: "Power and sample-size simulation",
    summary: "Plan study sample sizes prospectively, read Studio's z-approx curve honestly, and account for attrition.",
    minutes: 13,
    objectives: [
      "Explain how effect size (Cohen's d), significance level (α), and target power (1 − β) drive required sample size.",
      "Interpret Tinat Studio's Power tab accurately (equal-allocation 2-group z-approximation, Total N across both groups combined).",
      "Adjust planned sample size for attrition and distinguish prospective power from misleading post-hoc power.",
    ],
    sections: [
      {
        heading: "How the three inputs trade off",
        text: "Prospective sample-size planning asks: 'Before collecting data, how many participants do we need to reliably detect a meaningful effect?' Smaller effects, stricter α (0.01 vs. 0.05), and higher target power (90% vs. 80%) all require larger samples.",
        bullets: [
          "Type I error (α): false-positive threshold (commonly 0.05 two-sided).",
          "Target power (1 − β): probability of detecting the specified effect if it truly exists (commonly 80% or 90%).",
          "Effect size (Cohen's d): standardized difference between two means (small ≈ 0.2, medium ≈ 0.5, large ≈ 0.8).",
          "Attrition buffer: inflate N for expected dropout/missingness via `N_adj = ⌈N / (1 − dropout rate)⌉`.",
        ],
      },
      {
        heading: "Exact formula used by Studio's Power tab",
        text: "Studio plots an equal-allocation two-sample normal z-approximation: `Required Total N = ⌈4 · ((zα + zβ) / d)²⌉` (where `N` is TOTAL participants across both groups combined, NOT per group!).",
        callout: "Because the z-approximation does not use the exact non-central t distribution, Studio outputs slightly fewer participants than G*Power 3 (e.g., 126 vs. 128 total for d = 0.5, α = 0.05, 80% power). Confirm formal protocol sample sizes in G*Power 3 (Faul et al., 2007), WHO Lwanga & Lemeshow (1991), or R—especially for prevalence, clustered, or logistic designs.",
      },
      {
        heading: "Prospective planning vs. post-hoc power",
        text: "Studio compares your active filtered cohort `N` against the curve for a *prespecified* target effect size—useful for checking recruitment progress against your protocol target. Avoid computing 'post-hoc power' by plugging in an *observed* non-significant effect size: it adds no new evidence beyond the p-value and 95% confidence interval.",
        bullets: [
          "For non-significant results, inspect the 95% CI to see whether clinically important effects remain plausible.",
          "Remember prevalence surveys and cluster-randomized trials use different formulas (design effect, finite-population correction; Lwanga & Lemeshow, 1991).",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio → Power.",
      "Set Anticipated Effect Size (Cohen's d), Type I Error Rate (α), and Target Statistical Power (e.g., 80% or 90%).",
      "Check Required Sample Size (N) — total across 2 equal groups — against your Active Cohort N, and note the attrition buffer separately in your protocol.",
    ],
    reportTemplate: "For a two-sided independent comparison at α = [0.05], detecting Cohen's d = [0.5] with [80%] power requires approximately N = [128] total participants ([64] per group; exact non-central t via G*Power 3 [or ~126 via normal z-approximation]). Allowing for [10%] attrition, target enrollment is N = [143].",
    commonMistakes: [
      "Confusing per-group sample size (64) with total combined sample size (128).",
      "Using Studio's 2-group mean comparison formula for a prevalence survey or clustered study without adjusting for design effect.",
      "Calculating post-hoc power from an observed non-significant effect size to claim a study was 'adequately powered'.",
    ],
    terms: [
      ["Statistical power (1 − β)", "Probability of detecting a prespecified true effect under stated design assumptions."],
      ["Cohen's d", "Standardized mean difference between two groups measured in pooled SD units."],
      ["Total N vs. per-group n", "Total N sums both groups together (e.g., 128 total = 64 per group for equal allocation)."],
      ["Attrition adjustment", "Inflating target enrollment via ⌈N / (1 − dropout rate)⌉ to offset lost or incomplete responses."],
      ["Post-hoc power", "Power computed from an observed study effect—determined mainly by the p-value and discouraged for interpretation."],
    ],
    check: {
      prompt: "Which statement about required sample size (N) is safest?",
      options: ["Required N is always exact", "Post-hoc power proves the study was adequate", "Required N depends on assumed effect size, α, target power, and design (and should add an attrition buffer)", "Power is independent of sample size"],
      answer: 2,
      explanation: "Sample-size calculations are planning estimates conditional on effect, α, power, variability, and study design assumptions.",
    },
    quiz: [
      {
        prompt: "Which statement about required sample size (N) is safest?",
        options: ["Required N is always exact", "Post-hoc power proves the study was adequate", "Required N depends on assumed effect size, α, target power, and design", "Power is independent of sample size"],
        answer: 2,
        explanation: "Every required N is conditional on your assumed effect size, α, target power, and statistical model.",
      },
      {
        prompt: "For d = 0.5, α = 0.05 (two-sided), and 80% power in an equal 2-group study, what does Studio's Power tab report as Required N?",
        options: ["64 total (32 per group)", "126 total (normal z-approximation; exact t is 128 total / 64 per group)", "25 total", "500 total"],
        answer: 1,
        explanation: "Studio reports total N across both groups combined using a z-approximation (126), just below exact non-central t (128 = 64/group).",
      },
      {
        prompt: "If your formula gives N = 128 and you expect 10% incomplete responses, how many should you plan to enroll?",
        options: ["115", "128", "143 (⌈128 / 0.90⌉)", "256"],
        answer: 2,
        explanation: "Divide by (1 − dropout rate) to keep the final complete sample at ≥ 128: 128 / 0.90 = 142.2 → 143.",
      },
      {
        prompt: "Why is 'post-hoc power' from an observed p = 0.25 discouraged in research reports?",
        options: ["It requires Python", "It is directly tied to the observed effect/p-value and adds no valid extra evidence; report the 95% CI instead", "Power cannot exceed 10%", "Journals prohibit confidence intervals"],
        answer: 1,
        explanation: "Observed power merely re-expresses the observed p-value; the confidence interval shows directly which effect sizes remain plausible.",
      },
    ],
    references: [
      { label: "Faul F, Erdfelder E, Lang A-G, Buchner A (2007). G*Power 3: a flexible statistical power analysis program for the social, behavioral, and biomedical sciences. Behav Res Methods, 39(2): 175–191.", href: "https://pubmed.ncbi.nlm.nih.gov/17695343/" },
      { label: "Lwanga SK, Lemeshow S (1991). Sample Size Determination in Health Studies: A Practical Manual. World Health Organization, Geneva (ISBN 92-4-154405-8)." },
      { label: "Morris TP, White IR, Crowther MJ (2019). Using simulation studies to evaluate statistical methods. Statistics in Medicine, 38(11): 2074–2102 (PMC6492164).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6492164/" },
    ],
  },
  {
    id: "association",
    module: "04 · Methods",
    eyebrow: "Lesson 14",
    title: "Choosing the right statistical test",
    summary: "Map variable types and study dependence (independent, paired, clustered, survival) to the right method—inside or outside Studio.",
    minutes: 12,
    objectives: [
      "Choose an appropriate test from three questions: outcome type, predictor/group structure, and independence.",
      "Know cleanly which methods live inside Tinat Analysis Studio vs. which require R, Stata, or SPSS.",
      "Avoid common mismatches such as using Student's/Welch's t on paired data or independent χ² on multi-select items.",
    ],
    sections: [
      {
        heading: "Three questions before picking any test",
        text: "Instead of memorizing formulas, answer three structural questions in order. That single habit prevents most beginner analysis errors:",
        bullets: [
          "1. What is the outcome type? (Binary/categorical, numeric continuous, count, or time-to-event.)",
          "2. How many groups or predictors? (2 groups, 3+ groups, continuous predictor, or multivariable.)",
          "3. Are observations independent? (One row per person vs. paired before/after, repeated visits, or clustered by clinic/school.)",
        ],
      },
      {
        heading: "Quick map: methods built into Tinat Studio",
        text: "For independent observations (one row per participant), Studio covers the core health-research tests directly:",
        bullets: [
          "Categorical × Categorical → Cross-Tabs: uncorrected Pearson χ² (2-sided Fisher's exact for 2×2 with exp < 5), Cramér's V, OR.",
          "Numeric × 2 independent groups → Group Tests: Welch's t-test (parametric) or Mann–Whitney U (non-parametric).",
          "Numeric × 3+ independent groups → Group Tests: One-Way ANOVA (parametric) or Kruskal–Wallis H (non-parametric).",
          "Numeric × Numeric → Regression & OR: Pearson r, Spearman ρ, simple linear regression.",
          "Binary outcome × 1+ predictors → Regression & OR: binary logistic regression (COR & AOR).",
        ],
      },
      {
        heading: "When to export to R, Stata, or SPSS",
        text: "Knowing a tool's boundaries is a core research skill. Export your cleaned cohort (SPSS `.sav` or CSV via Custom Export) whenever your design needs methods outside Studio:",
        callout: "Export externally for: paired/repeated measures (paired t, Wilcoxon signed-rank, McNemar, mixed models), post-hoc pairwise tests (Tukey HSD, Dunn), survival analysis (Kaplan–Meier, Cox PH), adjusted Risk Ratios (log-binomial / modified Poisson), multinomial/ordinal regression, or clustered standard errors.",
      },
    ],
    studioSteps: [
      "Before running a test, write down: Outcome type + Predictor type + Independence status.",
      "If your study fits an independent-observation design above, run the matching Studio tab directly.",
      "If your study is paired, clustered, multi-category outcome, or time-to-event, click Export SPSS or Custom Export and analyze in R, Stata, or SPSS.",
    ],
    reportTemplate: "Because [outcome] was [type] and observations were [independent / paired / clustered across sites], comparisons used [exact test name] [conducted in Tinat Analysis Studio / R / Stata / SPSS] with [α = 0.05, two-sided].",
    commonMistakes: [
      "Using Welch's t-test or χ² on paired before/after observations from the same participants.",
      "Running Cross-Tabs on multi-select checkbox questions (one person counted in multiple cells).",
      "Confusing One-Way ANOVA (3+ independent groups) with a 2-group t-test or paired comparison.",
    ],
    terms: [
      ["Independence", "Each observation contributes unique information without pairing, repetition, or clustering."],
      ["Omnibus test", "A 3+ group test (ANOVA / Kruskal–Wallis) checking if any group differs overall—not which pair."],
      ["McNemar's test", "Paired alternative to χ² for binary before/after outcomes on the same participants."],
      ["Wilcoxon signed-rank", "Non-parametric paired alternative to Mann–Whitney U for two matched measurements."],
      ["Censoring", "Incomplete follow-up time (e.g., participant still event-free at study end)—requires survival methods."],
    ],
    check: {
      prompt: "What three factors determine the right statistical test?",
      options: ["Desired p-value, font, and chart color", "Outcome type, group/predictor structure, and independence (design)", "File name, author order, and journal", "Only whether N > 30"],
      answer: 1,
      explanation: "Test selection follows the variable types, predictor structure, and dependence structure—never a target p-value.",
    },
    quiz: [
      {
        prompt: "What three factors determine the right statistical test?",
        options: ["Desired p-value, font, and chart color", "Outcome type, group/predictor structure, and independence (design)", "File name, author order, and journal", "Only whether N > 30"],
        answer: 1,
        explanation: "Always match the method to outcome type, number/type of predictors, and observation independence.",
      },
      {
        prompt: "You measure the same 40 patients' blood pressure before and after an intervention. Which test is appropriate?",
        options: ["Studio's independent Welch's t-test", "Paired t-test or Wilcoxon signed-rank (export to R/SPSS)", "Pearson χ²", "Kruskal–Wallis H"],
        answer: 1,
        explanation: "Repeated measurements on the same patients are paired, so use a paired test outside Studio's independent Group Tests tab.",
      },
      {
        prompt: "Which comparison uses One-Way ANOVA (or Kruskal–Wallis H)?",
        options: ["Binary outcome across 2 groups", "Numeric outcome across 3+ independent groups", "Two numeric variables", "Before/after binary outcomes"],
        answer: 1,
        explanation: "One-Way ANOVA (parametric) and Kruskal–Wallis H (rank-based) compare numeric outcomes across 3 or more independent groups.",
      },
      {
        prompt: "Why should you export to R/Stata/SPSS for time-to-event data with dropouts before recovery?",
        options: ["Time-to-event data contains censored follow-up times requiring Kaplan–Meier or Cox regression", "Studio rejects numeric columns", "Exporting makes p smaller", "Chi-square replaces survival time"],
        answer: 0,
        explanation: "Ignoring censored follow-up biases recovery times; survival analysis handles censoring properly.",
      },
    ],
    references: [
      { label: "Diez D, Çetinkaya-Rundel M, Barr CD. OpenIntro Statistics (4th ed.), Ch. 6–7.", href: "https://open.umn.edu/opentextbooks/textbooks/openintro-statistics" },
      { label: "Rush University. Reference Table for Choosing the Right Statistical Test [VERIFY direct PDF availability].", href: "https://www.rushu.rush.edu/sites/default/files/2025-10/Reference%20Table%20for%20Choosing%20the%20Right%20Statistical%20Test.pdf" },
    ],
  },
  {
    id: "regression",
    module: "04 · Methods",
    eyebrow: "Lesson 15",
    title: "Confounding, adjustment and model pitfalls",
    summary: "Think causally when selecting covariates—and avoid the Table 2 fallacy, collider bias, and overfitting.",
    minutes: 15,
    objectives: [
      "Distinguish confounders, mediators, and colliders before adding variables to a regression model.",
      "Explain the Table 2 fallacy (Westreich & Greenland, 2013) and avoid over-interpreting confounder rows causally.",
      "Recognize key multivariable modeling checks: events per variable (EPV), OR vs. RR in cohorts, collinearity, and diagnostics.",
    ],
    sections: [
      {
        heading: "Choose covariates from science, not p-values",
        text: "Multivariable regression can control for confounding ONLY when you adjust for the right variables. Throwing every column from Table 1 into a model—or selecting covariates solely by univariable p < 0.2—can introduce bias or overfit small samples.",
        bullets: [
          "Confounder (adjust): affects BOTH exposure and outcome (not on the causal pathway).",
          "Mediator (do NOT adjust for total effect): lies *between* exposure and outcome on the causal path.",
          "Collider (do NOT adjust): caused *by* both exposure and outcome (or their precursors); adjusting opens spurious bias.",
        ],
      },
      {
        heading: "The Table 2 Fallacy (Westreich & Greenland, 2013)",
        text: "When a single regression table lists an adjusted primary exposure alongside several confounders, readers often treat *every* row as a causal total effect. That is misleading: each covariate generally needs a different adjustment set, and holding mediators or downstream variables constant changes what the coefficient estimates.",
        callout: "Label clearly which variable is your primary exposure and describe adjustment covariates as conditional associations—do not narrate every row in Table 2 as an independent causal effect!",
      },
      {
        heading: "Model adequacy, OR vs. RR, and external diagnostics",
        text: "Regression outputs look precise even when assumptions fail. Always check sample-size adequacy and whether Odds Ratios match your study design:",
        bullets: [
          "Events per variable (EPV): sparse binary models (e.g., < ~10 events per predictor term) produce unstable coefficients and huge CIs.",
          "Common outcomes in cohorts/RCTs: OR overestimates RR (`PMC3348192`). Consider modified Poisson (robust SE) or log-binomial regression in R/Stata when reporting Risk Ratios.",
          "Diagnostics to verify in R/SPSS for manuscripts: multicollinearity (VIF), linearity in the logit / residuals, influential observations (Cook's distance), and calibration.",
        ],
      },
    ],
    reportTemplate: "Covariates ([list]) were selected a priori based on [clinical/epidemiologic rationale / literature] to adjust for potential confounding of the [primary exposure]–[outcome] association. Coefficients for adjustment covariates are reported for transparency and should not be interpreted as independent causal total effects. Model diagnostics checked [VIF / residual plots / EPV] in [software].",
    commonMistakes: [
      "Adjusting for a mediator (e.g., blood vessel stiffness when estimating smoking's total effect) and mistakenly claiming smoking 'has no effect'.",
      "Interpreting every covariate row in a single multivariable table as a causal risk factor (Table 2 fallacy).",
      "Fitting 8 predictors on a binary dataset with only 15 events, causing severe overfitting and wide intervals.",
    ],
    terms: [
      ["Confounder", "A variable associated with exposure and independently causing the outcome, distorting the crude association."],
      ["Mediator", "An intermediate variable lying on the causal pathway from exposure to outcome."],
      ["Collider", "A variable influenced by two other variables; conditioning on it creates spurious bias."],
      ["Table 2 fallacy", "Mistakenly interpreting confounder coefficients in a single regression table as independent causal total effects."],
      ["Events per variable (EPV)", "Ratio of outcome events (minority class) to predictor parameters—low EPV signals overfitting risk."],
    ],
    check: {
      prompt: "An adjusted odds ratio from a multivariable observational model is best interpreted as:",
      options: ["Proof of causation", "An association conditional on specified model variables", "A probability", "A certain individual risk"],
      answer: 1,
      explanation: "An adjusted odds ratio summarizes a model-based conditional association—residual confounding, measurement error, and design limits still remain.",
    },
    quiz: [
      {
        prompt: "An adjusted odds ratio from a multivariable observational model is best interpreted as:",
        options: ["Proof of causation", "An association conditional on specified model variables", "A probability", "A certain individual risk"],
        answer: 1,
        explanation: "Adjustment controls only for measured variables entered correctly; it does not prove causation.",
      },
      {
        prompt: "What is the 'Table 2 fallacy' described by Westreich & Greenland (2013)?",
        options: ["Putting numbers in bold", "Treating confounder/covariate coefficients from a single primary-exposure model as independent causal total effects", "Reporting p-values to 3 decimals", "Using logistic regression on binary data"],
        answer: 1,
        explanation: "Each covariate usually requires its own causal adjustment set; interpreting every row as a causal total effect is misleading.",
      },
      {
        prompt: "If you want the TOTAL causal effect of smoking on stroke, should you adjust for elevated blood pressure caused by smoking?",
        options: ["Yes—adjust for every variable", "No—it is a mediator on the causal pathway; adjusting blocks part of smoking's total effect", "Only if p < 0.05", "Always delete stroke instead"],
        answer: 1,
        explanation: "Adjusting for a mediator removes part of the causal effect you are trying to estimate.",
      },
      {
        prompt: "In a cohort study where 45% of participants develop the outcome, why might you consider modified Poisson regression in R/Stata instead of logistic regression?",
        options: ["Odds ratios substantially overestimate risk ratios when outcomes are common", "Logistic regression cannot use age", "Poisson ignores sample size", "Odds ratios are only for graphs"],
        answer: 0,
        explanation: "When outcomes are common, modified Poisson or log-binomial regression directly estimates adjusted Risk Ratios (PMC3348192).",
      },
    ],
    references: [
      { label: "Westreich D, Greenland S (2013). The Table 2 Fallacy: Presenting and Interpreting Confounder and Modifier Coefficients. Am J Epidemiol, 177(4): 292–298.", href: "https://pubmed.ncbi.nlm.nih.gov/23371353/" },
      { label: "Overestimation of risk ratios by odds ratios in trials and cohort studies: alternatives to logistic regression (PMC3348192).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3348192/" },
      { label: "Bland JM, Altman DG (2000). Statistics Notes: The odds ratio. BMJ, 320(7247): 1468 (PMC1127651).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC1127651/" },
    ],
  },
  {
    id: "inference",
    module: "05 · Interpretation",
    eyebrow: "Lesson 16",
    title: "P-values, intervals and uncertainty",
    summary: "Interpret p-values and 95% confidence intervals honestly—avoiding the classic statistical misinterpretations.",
    minutes: 14,
    objectives: [
      "State accurately what a p-value measures—and list common misinterpretations (Wasserstein & Lazar, 2016; Greenland et al., 2016).",
      "Interpret a 95% confidence interval accurately (coverage across repeated sampling & compatibility of effect sizes).",
      "Separate statistical significance from clinical or public-health importance.",
    ],
    sections: [
      {
        heading: "What a p-value actually tells you (ASA 2016)",
        text: "A p-value summarizes how surprising or incompatible your observed data are with a specified statistical model (usually the null hypothesis of no difference, plus every assumption of the test—independence, random sampling, correct model, no unmeasured bias). It is NOT a truth score for your hypothesis.",
        bullets: [
          "FALSE: 'p = 0.03 means there is a 3% chance the null hypothesis is true.'",
          "FALSE: 'p = 0.07 proves there is no effect.' (Absence of strong evidence is not evidence of absence!)",
          "FALSE: 'p < 0.001 means the effect is large or clinically important.' (Huge samples make tiny trivial effects 'significant'.)",
          "FALSE: 'p = 0.049 and p = 0.051 mean opposite conclusions.' (There is no cliff at 0.05.)",
        ],
      },
      {
        heading: "Confidence intervals carry far more information",
        text: "Under repeated random sampling from the same model with assumptions met, 95% of identically constructed intervals would contain the true parameter value. For a single study, read the interval as the range of effect sizes most compatible with your data (Greenland et al., 2016).",
        callout: "Always check BOTH endpoints of the 95% CI: Is the lower bound clinically trivial? Does a 'non-significant' interval still include a large, meaningful benefit or harm?",
      },
      {
        heading: "Six habits for honest inference (Wasserstein & Lazar, 2016)",
        text: "Good reporting never hides behind a star (`*`) or binary label ('significant' / 'NS'):",
        bullets: [
          "Report exact p-values (e.g., p = 0.032, or p < 0.001 for very small values), never bare 'p < 0.05' or 'NS'.",
          "Always pair p-values with the effect estimate and 95% confidence interval.",
          "Report ALL planned tests transparently—selective reporting invalidates p-values (p-hacking).",
          "Judge clinical/public-health importance separately from statistical precision.",
        ],
      },
    ],
    reportTemplate: "In this sample, [group A vs. group B] differed by [estimate] [units] (95% CI [lower] to [upper], p = [exact p]). While the interval [excludes / includes] [null value], values ranging from [lower] to [upper] remain compatible with the data under the study's assumptions.",
    commonMistakes: [
      "Saying 'p = 0.04 proves the hypothesis has a 96% chance of being true.'",
      "Concluding 'no difference' simply because p > 0.05 when the 95% CI is wide and includes meaningful effects.",
      "Dropping non-significant secondary comparisons from the table (selective reporting / p-hacking).",
    ],
    terms: [
      ["P-value", "Probability of data at least as extreme as observed, assuming the null hypothesis and all model assumptions hold."],
      ["95% Confidence Interval", "Interval estimator covering the true parameter in 95% of repeated samples (if assumptions hold); shows compatible magnitudes."],
      ["Type I / Type II error", "Type I (α): rejecting a true null (false positive). Type II (β): failing to reject a false null (false negative)."],
      ["Clinical significance", "Whether an effect size is large enough to matter in real patient care or policy—distinct from p < 0.05."],
      ["P-hacking", "Running multiple unplanned analyses or exclusions and reporting only those with p < 0.05."],
    ],
    check: {
      prompt: "Which statement about a p-value is INCORRECT?",
      options: ["It assumes the null hypothesis and model assumptions hold.", "A non-significant p-value does not prove there is no effect.", "A p-value is the probability that the null hypothesis is true.", "Effect size and 95% CI should accompany p-values."],
      answer: 2,
      explanation: "A p-value measures data compatibility under the null model—it is never the probability that the null hypothesis itself is true.",
    },
    quiz: [
      {
        prompt: "Which statement about a p-value is INCORRECT?",
        options: ["It assumes the null hypothesis and model assumptions hold.", "A non-significant p-value does not prove there is no effect.", "A p-value is the probability that the null hypothesis is true.", "Effect size and 95% CI should accompany p-values."],
        answer: 2,
        explanation: "P-values are computed assuming the null hypothesis is true; they cannot give the probability of the hypothesis itself.",
      },
      {
        prompt: "A study reports mean BP reduction = +4.2 mmHg (95% CI −0.4 to +8.8, p = 0.073), where ≥ 5 mmHg is clinically meaningful. What is the most accurate conclusion?",
        options: ["The intervention definitely has zero effect", "The result is inconclusive: both no effect and a meaningful benefit up to +8.8 mmHg remain compatible with the data", "The intervention proves a +8.8 mmHg effect", "The study must have used the wrong font"],
        answer: 1,
        explanation: "Because the CI spans from −0.4 to +8.8, neither zero nor a clinically important benefit can be ruled out.",
      },
      {
        prompt: "A huge survey (N = 4,000) finds a 0.6 mmHg difference (95% CI 0.2 to 1.0, p = 0.004). Why is this NOT automatically a major clinical breakthrough?",
        options: ["Large samples shrink p-values even for tiny effects that fall far below clinical relevance", "CIs are invalid when N > 1,000", "p = 0.004 is always non-significant", "Small effects cannot happen by chance"],
        answer: 0,
        explanation: "Statistical significance tracks precision against zero, not whether the effect magnitude matters to patients.",
      },
      {
        prompt: "According to the ASA Statement (Wasserstein & Lazar, 2016), what invalidates p-value interpretation?",
        options: ["Reporting exact p-values", "Showing 95% confidence intervals", "Cherry-picking or hiding analyses until p < 0.05 (selective reporting)", "Stating study limitations"],
        answer: 2,
        explanation: "Full transparency of planned analyses, exclusions, and tests is required for honest statistical inference.",
      },
    ],
    references: [
      { label: "Greenland S, Senn SJ, Rothman KJ, et al. (2016). Statistical tests, P values, confidence intervals, and power: a guide to misinterpretations. Eur J Epidemiol, 31(4): 337–350 (PMC4877414).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4877414/" },
      { label: "Wasserstein RL, Lazar NA (2016). The ASA's Statement on p-Values: Context, Process, and Purpose. The American Statistician, 70(2): 129–133.", href: "https://www.tandfonline.com/doi/full/10.1080/00031305.2016.1154108" },
    ],
  },
  {
    id: "studio",
    module: "06 · Tinat workflow",
    eyebrow: "Lesson 17",
    title: "Using Analysis Studio safely",
    summary: "Run a repeatable cohort workflow while meeting Ethiopia's data-protection law and international health-research ethics.",
    minutes: 15,
    objectives: [
      "Follow a reproducible Studio sequence from raw audit through filtered analysis, export, and methods logging.",
      "Apply core privacy and consent principles from Ethiopia's Personal Data Protection Proclamation No. 1321/2024 and CIOMS (2016).",
      "Prevent accidental leaks of identifiers in exports and understand Tinat's browser-local operationalization storage.",
    ],
    sections: [
      {
        heading: "Legal & ethical baseline: Ethiopia PDPA 1321/2024 & CIOMS 2016",
        text: "Health research data are sensitive personal data. In Ethiopia, the Personal Data Protection Proclamation No. 1321/2024 (published July 2024; overseen by the Ethiopian Communications Authority, ECA) establishes lawful, fair, purpose-limited processing, data minimization, data-subject rights, data-localization/cross-border rules, and strict breach-notification obligations (72 hours). Internationally, CIOMS (2016) provides 25 ethical guidelines covering informed consent, privacy/confidentiality for health data (Guidelines 11–12), protections for vulnerable groups (Guidelines 15–20), independent ethics committee review (Guidelines 22–23), and transparent dissemination of results (Guideline 24).",
        callout: "Always obtain appropriate institutional ethics/IRB approval and informed consent before collecting sensitive health data—and never upload real identifiable participant records into unapproved external tools or AI chat prompts.",
      },
      {
        heading: "De-identify before exporting or sharing",
        text: "Even when Tinat uses respondent codes instead of names, participants can accidentally type phone numbers, names, addresses, or rare facility combinations into open-text fields. Review open-text columns before sharing CSV or SPSS files with advisors or journals.",
        bullets: [
          "Collect only the minimum fields needed for your research question (data minimization).",
          "Strip direct identifiers and inspect free-text answers for accidental names or phone numbers.",
          "Guard small subgroup cells (e.g., 1–2 participants in a rural clinic) where someone could be indirectly re-identified.",
        ],
      },
      {
        heading: "Reproducible Studio workflow & local-storage note",
        text: "Run Studio in a disciplined order: Audit & Cleaning → Codebook & Operationalize → Charts & Table 1 → Planned Cross-Tabs / Group Tests / Regression → Export & Log.",
        bullets: [
          "Always log every active `Filter` rule, `Exclude Flagged` / `Exclude incomplete` toggle, and manual exclusion so Raw N → Analytic n is fully traceable.",
          "Remember: Studio operationalization rules (bins, recodes, scores, codebook edits) save in browser `localStorage`—save a copy in your methods notes or export SPSS/CSV backups.",
          "Never tweak filters repeatedly just to achieve p < 0.05.",
        ],
      },
    ],
    studioSteps: [
      "Open Analysis Studio and record Raw N before touching any toggle.",
      "Review Data Cleaning & Audit + free-text responses for accidental personal identifiers before exporting.",
      "Document all Filter rules and exclusions (`N = filtered / raw`), then export your cleaned dataset via Export SPSS or Custom Export and archive a dated methods note.",
    ],
    reportTemplate: "Ethical approval was obtained from [IRB / Committee Name, Ref #] and informed consent from all participants. Personal identifiers were removed prior to analysis in accordance with data-minimization and privacy obligations (Ethiopia Proclamation No. 1321/2024; CIOMS 2016). From [Raw N] submissions, prespecified filtering yielded N = [Final N] for analysis.",
    commonMistakes: [
      "Exporting raw open-text comments containing participant names or phone numbers to collaborators.",
      "Sharing small-cell cross-tabs where an individual in a single clinic could be re-identified.",
      "Pasting identifiable health survey rows into third-party AI tools without consent or de-identification.",
    ],
    terms: [
      ["Data minimization", "Collecting and keeping only the personal data strictly necessary for the stated research purpose."],
      ["De-identification", "Removing direct and indirect identifiers so exported records cannot readily identify individuals."],
      ["Proclamation No. 1321/2024", "Ethiopia's Personal Data Protection law establishing privacy principles, rights, localization, and breach reporting (ECA oversight)."],
      ["CIOMS 2016", "International Ethical Guidelines for Health-related Research Involving Humans (25 guidelines developed with WHO)."],
      ["Audit trail", "Dated log capturing filter rules, exclusions, recodes, raw N, and final analytic n."],
    ],
    check: {
      prompt: "Why should you inspect free-text survey columns before exporting a dataset to collaborators?",
      options: ["Free text cannot hold letters", "Participants may accidentally type names, phone numbers, or other identifying details", "Free text changes p-values automatically", "SPSS rejects short words"],
      answer: 1,
      explanation: "Coded IDs do not protect against accidental identifiers written inside open-ended comments—always screen and redact before sharing.",
    },
    quiz: [
      {
        prompt: "Why should you inspect free-text survey columns before exporting a dataset to collaborators?",
        options: ["Free text cannot hold letters", "Participants may accidentally type names, phone numbers, or other identifying details", "Free text changes p-values automatically", "SPSS rejects short words"],
        answer: 1,
        explanation: "Open-text answers frequently contain accidental names, phone numbers, or clinic details that must be stripped before export.",
      },
      {
        prompt: "Which authority oversees Ethiopia's Personal Data Protection Proclamation No. 1321/2024?",
        options: ["Ethiopian Communications Authority (ECA)", "Any university library", "No agency exists", "A journal editorial board"],
        answer: 0,
        explanation: "Proclamation No. 1321/2024 assigns independent regulatory oversight and breach-notification receipt to the Ethiopian Communications Authority (ECA).",
      },
      {
        prompt: "Under CIOMS (2016), what does Guideline 24 emphasize regarding study results?",
        options: ["Publish only results with p < 0.05", "Publicly register and disseminate results transparently—including negative or inconclusive findings", "Delete datasets immediately after publication", "Skip ethics review for surveys"],
        answer: 1,
        explanation: "CIOMS Guideline 24 calls for accountable public dissemination of study outcomes, including null or inconclusive findings.",
      },
      {
        prompt: "Why should you log Raw N, active Filter rules, and exclusion counts whenever using Analysis Studio?",
        options: ["To ensure statistical significance", "So your analytic cohort and findings remain transparent and reproducible", "To hide missing responses", "To unlock paid credits"],
        answer: 1,
        explanation: "Transparent cohort accounting lets reviewers and future readers trace exactly who entered each table and model.",
      },
    ],
    references: [
      { label: "Federal Democratic Republic of Ethiopia. Personal Data Protection Proclamation No. 1321/2024. Federal Negarit Gazette, 30th Year, No. 35 (July 24, 2024) [VERIFY official Gazette PDF link]." },
      { label: "CIOMS / WHO (2016). International Ethical Guidelines for Health-related Research Involving Humans.", href: "https://cioms.ch/publications/product/international-ethical-guidelines-for-health-related-research-involving-humans/" },
    ],
  },
  {
    id: "report",
    module: "07 · Communication",
    eyebrow: "Lesson 18",
    title: "Reporting and responsible claims",
    summary: "Write transparent, reproducible, appropriately cautious results using STROBE and SAMPL standards.",
    minutes: 13,
    objectives: [
      "Include core STROBE reporting items for observational studies (setting, eligibility, flow, variables, bias, limitations).",
      "Apply SAMPL statistical reporting standards (exact p, effect sizes with 95% CIs, numerators/denominators, software & test variants).",
      "Separate descriptive results, inferential estimates, and cautious interpretation without causal overclaiming.",
    ],
    sections: [
      {
        heading: "STROBE essentials for observational health studies",
        text: "STROBE (Strengthening the Reporting of Observational Studies in Epidemiology) provides a structured checklist so peer reviewers can judge study validity fairly—without guessing how participants were selected or analyzed.",
        bullets: [
          "Title/Abstract: state the study design (e.g., cross-sectional, cohort, case-control) clearly.",
          "Methods: setting, locations, dates, eligibility criteria, exact variable definitions/cutoffs, missing-data handling, and statistical methods.",
          "Results: participant flow (raw N → exclusions → final n), descriptive Table 1, unadjusted AND confounder-adjusted estimates with 95% CIs.",
          "Discussion: key findings, explicit limitations (confounding, selection, measurement), interpretation, and generalizability.",
        ],
      },
      {
        heading: "SAMPL checklist for statistical methods & results",
        text: "The SAMPL guidelines (Lang & Altman) translate good statistical hygiene into concrete reporting rules for manuscripts and theses:",
        bullets: [
          "Name every exact test variant used (e.g., Welch's independent t-test, uncorrected Pearson χ², two-sided Fisher's exact, Wald 95% CI).",
          "Always give numerators AND denominators for percentages (e.g., 18/30, 60.0%).",
          "Report effect sizes + 95% CIs alongside exact p-values (avoid bare 'p < 0.05' or 'NS').",
          "State software/platform used (e.g., Tinat Analysis Studio, plus R/Stata/SPSS version for external analyses).",
        ],
      },
      {
        heading: "Keep description, inference, and interpretation separate",
        text: "Present *what happened in the sample* (Results) separately from *what it might mean and why it could be wrong* (Discussion). Use association language for observational designs unless strong causal assumptions genuinely hold.",
        callout: "Replace 'X causes Y' with 'X was associated with higher odds/mean of Y after adjusting for [covariates].' Replace 'X has no effect' with 'Results were inconclusive (95% CI [lo] to [hi]).'",
      },
    ],
    studioSteps: [
      "Gather your Table 1 export (TSV/CSV), Cross-Tabs or Group Test outputs, OR table (TSV), and printed/Graph Builder figures.",
      "Double-check that every table reports exact valid n, test name/variant, estimate, 95% CI, and exact p-value.",
      "Walk through STROBE and SAMPL once more before submission to catch missing flow counts, missing units, or overclaiming verbs.",
    ],
    reportTemplate: "In this [design] study conducted in [setting, dates], [Final N] of [Raw N] submissions met inclusion criteria. Using [exact test/model in Tinat Analysis Studio / software], [exposure] was associated with [estimate, 95% CI, exact p] compared with [reference]. Limitations include [e.g., cross-sectional design, potential unmeasured confounding, missingness]. Findings require confirmation in [next design].",
    commonMistakes: [
      "Writing 'proves', 'causes', or 'prevents' for an observational cross-sectional association.",
      "Reporting bare percentages ('60%') or bare 'p < 0.05' without counts, estimates, or 95% CIs.",
      "Omitting exact test variants (e.g., writing 't-test' without saying Welch vs. Student vs. paired) or omitting software names.",
    ],
    terms: [
      ["STROBE", "Reporting checklist for observational studies (cohort, case-control, cross-sectional) hosted by the EQUATOR Network."],
      ["SAMPL", "Statistical Analyses and Methods in the Published Literature guidelines (Lang & Altman) for complete statistical reporting."],
      ["Generalizability", "Extent to which findings apply beyond the specific sample and setting studied."],
      ["Association vs. causation", "Observational studies estimate statistical links; causal claims require stronger design and assumptions."],
      ["Reproducible supplement", "Archived codebook, exclusion log, derived-variable rules, and exported tables supporting independent verification."],
    ],
    check: {
      prompt: "Which statement is the LEAST cautious for an observational cross-sectional association?",
      options: ["Exposure was associated with the outcome after adjustment.", "Unmeasured confounding may contribute to the observed link.", "Exposure caused the outcome.", "The finding warrants longitudinal replication."],
      answer: 2,
      explanation: "A causal claim exceeds what an observational cross-sectional association can establish on its own.",
    },
    quiz: [
      {
        prompt: "Which statement is the LEAST cautious for an observational cross-sectional association?",
        options: ["Exposure was associated with the outcome after adjustment.", "Unmeasured confounding may contribute to the observed link.", "Exposure caused the outcome.", "The finding warrants longitudinal replication."],
        answer: 2,
        explanation: "Use association wording for cross-sectional designs; causal claims require stronger design and assumptions.",
      },
      {
        prompt: "Which statistical reporting line BEST satisfies the SAMPL guidelines?",
        options: ["Results were significant (p < 0.05).", "60% vs. 30% had the outcome (NS).", "18/30 (60.0%) vs. 9/30 (30.0%); crude OR 3.50 (95% CI 1.20–10.20), uncorrected Pearson χ²(1) = 5.45, p = 0.020.", "The test worked well."],
        answer: 2,
        explanation: "SAMPL asks for numerators/denominators, effect estimate with 95% CI, exact test variant, statistic, df, and exact p-value.",
      },
      {
        prompt: "What does STROBE ask authors to report about participants in Results?",
        options: ["Only the final p-value", "Participant flow from raw records through exclusions to the final analyzed sample, plus reasons for non-inclusion", "Home addresses of participants", "Only statistically significant subgroups"],
        answer: 1,
        explanation: "Reporting the full flow (raw N → exclusions → analytic n) lets readers assess selection bias and missingness.",
      },
      {
        prompt: "Which sentence correctly reports AOR = 1.20 (95% CI 0.90–1.55, p = 0.21)?",
        options: ["Age has no effect on the outcome.", "Age showed a positive but imprecise association compatible with both 0.90 and 1.55 adjusted odds.", "Age always causes higher risk.", "Remove age from the table."],
        answer: 1,
        explanation: "A non-significant CI spanning 0.90 to 1.55 is inconclusive—never assert 'no effect' or hide the estimate.",
      },
    ],
    references: [
      { label: "STROBE Statement — Strengthening the Reporting of Observational Studies in Epidemiology (EQUATOR Network).", href: "https://www.equator-network.org/reporting-guidelines/strobe/index.html" },
      { label: "Lang TA, Altman DG. Basic Statistical Reporting for Articles Published in Biomedical Journals: The 'SAMPL' Guidelines.", href: "https://pdixon.stat.iastate.edu/stat511/resources/SAMPL%20guidelines.pdf" },
    ],
  },
];

const resources = [
  { title: "OpenIntro Statistics (4th ed.)", description: "Free open textbook covering data basics, probability, inference, ANOVA, linear and logistic regression.", href: "https://open.umn.edu/opentextbooks/textbooks/openintro-statistics", tag: "Textbook" },
  { title: "Martin Bland — BMJ Statistics Notes", description: "Short, classic plain-English notes on odds ratios, confidence intervals, and clinical research errors.", href: "https://www-users.york.ac.uk/~mb55/pubs/pbstnote.htm", tag: "Reference" },
  { title: "Fundamentals of Data Visualization", description: "Claus Wilke's free online book on honest, clear, and accessible scientific figures.", href: "https://clauswilke.com/dataviz/", tag: "Visualization" },
  { title: "STROBE Reporting Guidelines", description: "EQUATOR Network checklist for reporting cohort, case-control, and cross-sectional studies.", href: "https://www.equator-network.org/reporting-guidelines/strobe/index.html", tag: "Reporting" },
  { title: "SAMPL Statistical Reporting Guidelines", description: "Practical rules by Lang & Altman for reporting statistical methods, tests, CIs, and effect sizes.", href: "https://pdixon.stat.iastate.edu/stat511/resources/SAMPL%20guidelines.pdf", tag: "Reporting" },
  { title: "Greenland et al. (2016) — Guide to Misinterpretations", description: "Open-access guide to 25 common p-value, confidence interval, and power misunderstandings (PMC4877414).", href: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4877414/", tag: "Inference" },
];

const modules = [...new Set(lessons.map((lesson) => lesson.module))];

export function AnalysisStudioGuide({ studyId }: { studyId: string }) {
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState(lessons[0].id);
  const [completed, setCompleted] = useState<string[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [mobilePickerOpen, setMobilePickerOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("tinat_analysis_guide_progress") || "[]");
      if (Array.isArray(saved)) setCompleted(saved.filter((id) => typeof id === "string"));
    } catch {}
  }, []);

  const visibleLessons = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return lessons;
    return lessons.filter((lesson) =>
      [lesson.title, lesson.summary, lesson.module, lesson.sections.map((section) => `${section.heading} ${section.text}`).join(" "), lesson.terms.flat().join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    );
  }, [query]);

  const lesson = lessons.find((item) => item.id === activeId) ?? lessons[0];
  const lessonIndex = lessons.findIndex((item) => item.id === lesson.id);
  const quizItems: QuizItem[] = lesson.quiz && lesson.quiz.length > 0 ? lesson.quiz : [lesson.check];
  const allQuizCorrect =
    quizItems.every((item, qIdx) => checkedItems[qIdx] && selectedAnswers[qIdx] === item.answer);
  const progress = Math.round((completed.length / lessons.length) * 100);

  function selectLesson(id: string) {
    setActiveId(id);
    setSelectedAnswers({});
    setCheckedItems({});
    setMobilePickerOpen(false);
  }

  function saveCompleted(id: string) {
    const next = completed.includes(id) ? completed : [...completed, id];
    setCompleted(next);
    try {
      localStorage.setItem("tinat_analysis_guide_progress", JSON.stringify(next));
    } catch {}
  }

  function moveLesson(direction: -1 | 1) {
    const next = lessons[lessonIndex + direction];
    if (next) selectLesson(next.id);
  }

  const lessonPicker = (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-emerald-600" />
          <div>
            <p className="text-sm font-bold text-foreground">Analysis Academy</p>
            <p className="text-[11px] text-muted-foreground">{completed.length} of {lessons.length} lessons complete</p>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <label className="relative mt-3 block">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search lessons"
            className="h-9 w-full rounded-lg border border-border bg-card pl-8 pr-3 text-xs outline-none focus:border-emerald-500"
          />
        </label>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto p-2">
        {modules.map((module) => {
          const moduleLessons = visibleLessons.filter((item) => item.module === module);
          if (!moduleLessons.length) return null;
          return (
            <div key={module} className="mb-3">
              <p className="px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{module}</p>
              {moduleLessons.map((item) => {
                const index = lessons.findIndex((entry) => entry.id === item.id);
                const active = item.id === activeId;
                const done = completed.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectLesson(item.id)}
                    className={`mb-1 flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                      active
                        ? "border-emerald-500/30 bg-emerald-500/10"
                        : "border-transparent hover:bg-muted"
                    }`}
                  >
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${
                      done ? "bg-emerald-600 text-white" : active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300" : "bg-muted text-muted-foreground"
                    }`}>
                      {done ? <Check className="h-3 w-3" /> : index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-[11px] font-semibold ${active ? "text-emerald-800 dark:text-emerald-300" : "text-foreground"}`}>{item.title}</span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">{item.minutes} min</span>
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
        {visibleLessons.length === 0 && <p className="px-3 py-6 text-xs text-muted-foreground">No lessons match “{query}”.</p>}
      </nav>
      <div className="border-t border-border p-3">
        <Link href={`/researcher/studies/${studyId}?view=visualizations`} className="flex min-h-9 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700">
          <BarChart3 className="h-4 w-4" />
          Open Analysis Studio
        </Link>
      </div>
    </div>
  );

  return (
    <main className="h-full min-h-0 bg-muted/10">
      <div className="grid h-full min-h-0 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="hidden h-full min-h-0 border-r border-border bg-card lg:block">
          {lessonPicker}
        </aside>

        {mobilePickerOpen && (
          <div className="fixed inset-0 z-[70] lg:hidden">
            <button aria-label="Close lesson picker" className="absolute inset-0 bg-black/40" onClick={() => setMobilePickerOpen(false)} />
            <aside className="absolute bottom-0 left-0 top-14 w-[min(88vw,320px)] border-r border-border bg-card shadow-2xl">
              <button className="absolute right-2 top-2 z-10 rounded-md p-2 text-muted-foreground" onClick={() => setMobilePickerOpen(false)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
              {lessonPicker}
            </aside>
          </div>
        )}

        <div className="min-h-0 overflow-y-auto">
          <div className="sticky top-0 z-20 flex h-12 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur lg:hidden">
            <button onClick={() => setMobilePickerOpen(true)} className="flex items-center gap-2 text-xs font-bold text-foreground">
              <Menu className="h-4 w-4" /> Lessons
            </button>
            <Link href={`/researcher/studies/${studyId}?view=visualizations`} className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Studio</Link>
          </div>

          <article className="mx-auto max-w-[1100px] px-5 py-8 sm:px-8 sm:py-10 xl:px-12">
            <header className="border-b border-border pb-7">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">{lesson.module} · {lesson.eyebrow}</p>
                <span className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground">{lesson.minutes} min</span>
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{lesson.title}</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{lesson.summary}</p>
              {lesson.objectives && lesson.objectives.length > 0 && (
                <div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">Learning objectives</p>
                  <ul className="mt-2 space-y-1.5">
                    {lesson.objectives.map((obj) => (
                      <li key={obj} className="flex gap-2 text-xs leading-5 text-foreground/85">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </header>

            <div className="divide-y divide-border">
              {lesson.sections.map((section, index) => (
                <section key={section.heading} className="py-7">
                  <div className="flex gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">{index + 1}</span>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-foreground">{section.heading}</h2>
                      <p className="mt-2 text-sm leading-7 text-foreground/85">{section.text}</p>
                      {section.bullets && (
                        <ul className="mt-3 space-y-2">
                          {section.bullets.map((bullet) => (
                            <li key={bullet} className="flex gap-2 text-sm leading-6 text-muted-foreground">
                              <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              {bullet}
                            </li>
                          ))}
                        </ul>
                      )}
                      {section.callout && (
                        <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 text-sm leading-6 text-foreground/85">
                          <span className="mr-2 font-bold text-emerald-700 dark:text-emerald-400">Key:</span>{section.callout}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              ))}
            </div>

            <section className="border-t border-border py-8">
              <h2 className="flex items-center gap-2 text-base font-bold text-foreground"><BookOpen className="h-4 w-4 text-emerald-600" /> Terms in this lesson</h2>
              <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                {lesson.terms.map(([term, definition]) => (
                  <div key={term} className="rounded-xl border border-border p-4">
                    <dt className="text-sm font-bold text-foreground">{term}</dt>
                    <dd className="mt-1 text-xs leading-5 text-muted-foreground">{definition}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <PracticeLab key={lesson.id} lessonId={lesson.id} />

            {lesson.studioSteps && lesson.studioSteps.length > 0 && (
              <section className="border-t border-border py-7">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">Try it in Studio</p>
                <ol className="mt-3 space-y-2">
                  {lesson.studioSteps.map((step, i) => (
                    <li key={step} className="flex gap-2.5 text-sm leading-6 text-foreground/85">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">{i + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {(lesson.reportTemplate || (lesson.commonMistakes && lesson.commonMistakes.length > 0)) && (
              <section className="border-t border-border py-7 grid gap-4 md:grid-cols-2">
                {lesson.reportTemplate && (
                  <div className="rounded-xl border border-border bg-muted/20 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-foreground">How to report the result</p>
                    <p className="mt-2 text-xs leading-6 text-muted-foreground italic">{lesson.reportTemplate}</p>
                  </div>
                )}
                {lesson.commonMistakes && lesson.commonMistakes.length > 0 && (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300">Common mistakes</p>
                    <ul className="mt-2 space-y-1.5">
                      {lesson.commonMistakes.map((mistake) => (
                        <li key={mistake} className="flex gap-2 text-xs leading-5 text-muted-foreground">
                          <span className="text-amber-600 dark:text-amber-400">•</span>
                          <span>{mistake}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-bold text-foreground">
                    {quizItems.length > 1 ? `Quick check (${quizItems.length} questions)` : "Quick check"}
                  </h2>
                </div>
                {completed.includes(lesson.id) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <Check className="h-3 w-3" /> Complete
                  </span>
                )}
              </div>

              <div className="mt-4 divide-y divide-border/70">
                {quizItems.map((item, qIdx) => {
                  const selected = selectedAnswers[qIdx] ?? null;
                  const isChecked = Boolean(checkedItems[qIdx]);
                  return (
                    <div key={item.prompt} className={qIdx === 0 ? "pb-5 last:pb-0" : "py-5 last:pb-0"}>
                      <p className="text-sm font-medium text-foreground">
                        {quizItems.length > 1 ? `${qIdx + 1}. ` : ""}{item.prompt}
                      </p>
                      <div className="mt-3 grid gap-2">
                        {item.options.map((option, optIdx) => {
                          const correct = isChecked && optIdx === item.answer;
                          const incorrect = isChecked && selected === optIdx && optIdx !== item.answer;
                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() => {
                                setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
                                setCheckedItems((prev) => ({ ...prev, [qIdx]: false }));
                              }}
                              className={`rounded-lg border px-3 py-2.5 text-left text-xs leading-5 transition ${
                                correct ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                                  : incorrect ? "border-red-500/60 bg-red-500/[0.08] text-red-700 dark:text-red-300"
                                  : selected === optIdx ? "border-emerald-500/50 bg-muted"
                                  : "border-border hover:bg-muted"
                              }`}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                      {isChecked && (
                        <p className={`mt-2.5 text-xs leading-5 ${selected === item.answer ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>
                          {selected === item.answer ? "Correct. " : "Not quite. "}{item.explanation}
                        </p>
                      )}
                      <div className="mt-3">
                        <button
                          type="button"
                          disabled={selected === null}
                          onClick={() => setCheckedItems((prev) => ({ ...prev, [qIdx]: true }))}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-foreground disabled:opacity-40"
                        >
                          Check answer
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {allQuizCorrect && (
                <div className="mt-4 border-t border-border pt-4">
                  <button type="button" onClick={() => saveCompleted(lesson.id)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark complete
                  </button>
                </div>
              )}
            </section>

            {lesson.references && lesson.references.length > 0 && (
              <section className="mt-6 rounded-xl border border-border/70 bg-muted/15 p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">References</p>
                <ul className="mt-2 space-y-1.5">
                  {lesson.references.map((ref) => (
                    <li key={ref.label} className="text-xs leading-5 text-muted-foreground">
                      {ref.href ? (
                        <a href={ref.href} target="_blank" rel="noreferrer" className="inline-flex items-baseline gap-1 hover:text-foreground hover:underline">
                          <span>{ref.label}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span>{ref.label}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="flex items-center justify-between gap-3 py-8">
              <button type="button" disabled={lessonIndex === 0} onClick={() => moveLesson(-1)} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-bold text-foreground disabled:opacity-30">
                <ArrowLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button type="button" disabled={lessonIndex === lessons.length - 1} onClick={() => moveLesson(1)} className="inline-flex items-center gap-2 rounded-lg bg-foreground px-3 py-2 text-xs font-bold text-background disabled:opacity-30">
                Next lesson <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <section className="border-t border-border pb-12 pt-8">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">Further learning</p>
              <h2 className="mt-2 text-xl font-bold text-foreground">Curated free resources</h2>
              <p className="mt-2 text-xs text-muted-foreground">Independent resources for deeper study. Availability and course structure may change.</p>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {resources.map((resource) => (
                  <a key={resource.title} href={resource.href} target="_blank" rel="noreferrer" className="group rounded-xl border border-border p-4 transition hover:border-emerald-500/50 hover:bg-muted/30">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{resource.tag}</span>
                        <h3 className="mt-1 text-sm font-bold text-foreground">{resource.title}</h3>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-emerald-600" />
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">{resource.description}</p>
                  </a>
                ))}
              </div>
            </section>
          </article>
        </div>
      </div>
    </main>
  );
}
