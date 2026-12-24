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
    title: "Clinic blood-pressure study",
    description: "Synthetic records for planning a research question. No real participants.",
    columns: ["Participant", "Exposure", "Comparator", "Systolic BP"],
    rows: [["P01", "Smoker", "Non-smoker", 142], ["P02", "Smoker", "Non-smoker", 136], ["P03", "Non-smoker", "Smoker", 128], ["P04", "Non-smoker", "Smoker", 124]],
    tasks: ["Identify the population, exposure, comparator and outcome.", "Write PICO in one sentence.", "Name one primary outcome and one possible secondary outcome."],
    approach: "Population: adult clinic patients. Exposure/comparator: tobacco exposure versus no exposure. Outcome: systolic blood pressure. Primary question: is tobacco exposure associated with systolic BP? Secondary: explore age or diastolic BP only if planned.",
  },
  variables: {
    title: "Variable classification",
    description: "Practice distinguishing role and measurement level.",
    columns: ["Record", "District code", "Education", "Visits", "Systolic BP"],
    rows: [["R01", 1, "Secondary", 2, 118], ["R02", 2, "Primary", 4, 132], ["R03", 3, "Tertiary", 1, 126], ["R04", 1, "Secondary", null, 141]],
    tasks: ["Classify district code, education, visits and blood pressure.", "Identify each variable's possible role.", "Explain why a numeric-looking district code may be nominal."],
    approach: "District code: nominal identifier. Education: ordinal. Visits: discrete count numeric. Systolic BP: continuous numeric. District numbers should not be averaged unless the code itself is scientifically meaningful.",
  },
  "data-quality": {
    title: "Response-quality audit",
    description: "Find structural issues in a tiny synthetic response extract.",
    columns: ["Response", "Age", "Required value", "Status", "Unit"],
    rows: [["A1", 34, "Yes", "Complete", "kg"], ["A1", 34, "Yes", "Complete", "kg"], ["A2", 201, "Yes", "Complete", "kg"], ["A3", 29, null, "Incomplete", "kg"]],
    tasks: ["Find duplicate records.", "Identify implausible or missing values.", "Draft one exclusion/audit rule for each issue."],
    approach: "A1 appears duplicated and should be investigated—not silently deleted. Age 201 is implausible and needs validation. A3's required value is missing and should be recorded as incomplete rather than converted to zero.",
  },
  missing: {
    title: "Missingness and denominators",
    description: "Compare raw and complete-case counts.",
    columns: ["Participant", "Exposure", "Outcome", "Age", "Complete?"],
    rows: [["M01", "Yes", 12, 42, "Yes"], ["M02", "No", null, 51, "No"], ["M03", "Yes", 15, null, "No"], ["M04", "No", 11, 38, "Yes"], ["M05", "No", 13, null, "No"]],
    tasks: ["Calculate raw n and complete-case n.", "State why an outcome or age missingness count matters.", "Describe one possible MAR mechanism."],
    approach: "Raw n is 5. Complete cases with both outcome and age are M01 and M04 (n=2). Missingness may be related to age, response burden or another observed variable; investigate patterns rather than assuming MCAR.",
  },
  cleaning: {
    title: "Recoding and bins",
    description: "Practice documenting derived variables.",
    columns: ["Participant", "Age", "Age band", "Smoking code", "Smoking label"],
    rows: [["C01", 23, "", 1, ""], ["C02", 47, "", 0, ""], ["C03", 66, "", 1, ""], ["C04", 39, "", 2, ""]],
    tasks: ["Propose age bands and document boundaries.", "Map code 1/0/2 to labels if a codebook is provided.", "Explain what is lost by grouping age."],
    approach: "Example bands: 18–39, 40–59, 60+. Code labels require a codebook; do not invent 2's meaning. Age grouping discards within-band differences and boundary detail; preserve source age.",
  },
  describe: {
    title: "Small numeric and categorical extract",
    description: "Choose summaries for the sample.",
    columns: ["Participant", "Group", "Score", "Completed"],
    rows: [["D01", "A", 4, "Yes"], ["D02", "A", 5, "Yes"], ["D03", "A", 31, "No"], ["D04", "B", 6, "Yes"], ["D05", "B", 7, "Yes"]],
    tasks: ["Choose a categorical summary for completion.", "Choose a summary for score and justify it.", "Suggest a denominator for each summary."],
    approach: "Completion is 3/5 (60%) or 3 Yes, 2 No if missing status means not complete. Scores include 31; median/IQR are more robust than mean/SD for this tiny skewed extract. Report n and missing where applicable.",
  },
  visualization: {
    title: "Chart-choice exercise",
    description: "Match displays to questions.",
    columns: ["Week", "Clinic", "Visits", "Satisfaction"],
    rows: [["1", "North", 18, 72], ["2", "North", 22, 75], ["1", "South", 15, 68], ["2", "South", 19, 71]],
    tasks: ["Choose a plot for visits over weeks.", "Choose a plot for satisfaction by clinic.", "Identify one scaling mistake to avoid."],
    approach: "Use a line plot for visits over ordered weeks, with clinic as separate series. Use a dot or bar summary for clinic satisfaction; keep comparable scales and show uncertainty if available.",
  },
  "studio-charts": {
    title: "Charts workspace",
    description: "Practice choosing a chart and preparing it for export.",
    columns: ["Week", "Clinic", "Visits", "Satisfaction"],
    rows: [["1", "North", 18, 72], ["2", "North", 22, 75], ["1", "South", 15, 68], ["2", "South", 19, 71]],
    tasks: ["Choose a chart for visits across ordered weeks.", "Choose a chart for categorical clinic membership.", "Write one title, one axis label and one denominator note for export."],
    approach: "Use a line chart for visits across weeks and a bar chart for clinic counts or satisfaction summaries. Title the measure and population, label units and state the included n or denominator.",
  },
  "table1-workbench": {
    title: "Table 1, cleaning and codebook",
    description: "Prepare a manuscript table and audit the cohort.",
    columns: ["Record", "Age", "Sex", "Required complete", "Flag"],
    rows: [["T01", 27, "Female", "Yes", "None"], ["T02", 204, "Male", "Yes", "Range"], ["T03", 41, "Female", "No", "Required"], ["T04", null, "Male", "Yes", "Missing"]],
    tasks: ["Choose summaries for age and sex.", "Describe which records need review.", "Draft codebook fields: label, type, allowed values and missing rule."],
    approach: "Review age 204 and missing age; required incomplete T03 should not be silently accepted or converted. Table 1 should separate categorical n/% and numeric summary plus denominators.",
  },
  "crosstabs": {
    title: "Cross-tabulation",
    description: "Practice interpreting a 2 × 2 table and odds ratio.",
    columns: ["Exposure", "Outcome yes", "Outcome no", "Total"],
    rows: [["Exposed", 18, 12, 30], ["Not exposed", 9, 21, 30]],
    tasks: ["Calculate row proportions.", "Calculate crude OR in 2 × 2 form.", "Decide whether low expected counts should trigger Fisher exact review."],
    approach: "Exposed 60% vs 30% not exposed. OR = (18 × 21)/(12 × 9)=3.5. All expected counts are above 5 in this table, but confirm software assumptions; Fisher exact is especially relevant for sparse/small 2 × 2 tables.",
  },
  "group-tests": {
    title: "Group-test method selection",
    description: "Choose parametric or non-parametric routes.",
    columns: ["Group", "Scores", "Outlier?", "Independence"],
    rows: [["A", "10, 11, 12, 13", "No", "Independent"], ["B", "14, 15, 16, 80", "Yes", "Independent"]],
    tasks: ["Identify two-group method options.", "Explain which assumption 80 challenges.", "Choose what to report beyond p."],
    approach: "The extreme 80 challenges normal/mean assumptions. Welch t-test may be considered for approximate normality/variance, Mann-Whitney for rank comparison, but inspect design and estimand. Report group n, median/IQR or mean/SD, effect size and interval.",
  },
  "studio-regression": {
    title: "Crude and adjusted odds ratios",
    description: "Distinguish univariable and multivariable logistic output.",
    columns: ["Participant", "Outcome", "Exposure", "Age", "Clinic"],
    rows: [["O01", 1, "Yes", 28, "A"], ["O02", 0, "No", 35, "A"], ["O03", 1, "Yes", 52, "B"], ["O04", 0, "No", 61, "B"]],
    tasks: ["Name the binary outcome and exposure reference.", "Explain crude versus adjusted OR.", "Identify one covariate to justify before modeling."],
    approach: "Outcome = binary 0/1; use a prespecified exposure reference and report levels. Crude OR is univariable; adjusted OR includes justified covariates. Age may be a covariate/confounder candidate, but the tiny table cannot support reliable adjustment.",
  },
  "power": {
    title: "Power and sample-size curve",
    description: "Interpret prospective and post-hoc power inputs.",
    columns: ["Scenario", "Alpha", "Effect size", "Target power", "N"],
    rows: [["A", 0.05, "Medium", "80%", 64], ["B", 0.05, "Large", "80%", 26], ["C", 0.01, "Medium", "80%", 92]],
    tasks: ["Explain why N changes with alpha/effect size.", "Describe what the power curve represents.", "Explain why post-hoc power should not rescue an underpowered result."],
    approach: "Smaller effects and stricter alpha generally require larger samples. The curve shows power across sample sizes for stated assumptions. Post-hoc power is largely determined by observed effect/p-value and should not be used as a new validity judgment.",
  },
  association: {
    title: "2 × 2 exposure outcome table",
    description: "A synthetic contingency-table exercise.",
    columns: ["Exposure", "Outcome yes", "Outcome no", "Total"],
    rows: [["Exposed", 18, 12, 30], ["Not exposed", 9, 21, 30]],
    tasks: ["Calculate row proportions.", "State the association question.", "List assumptions or small-cell concerns."],
    approach: "Exposed outcome proportion: 18/30=60%; not exposed: 9/30=30%. This suggests association in the sample. Check independence, expected counts and study design before selecting chi-square or exact methods.",
  },
  regression: {
    title: "Numeric outcome model",
    description: "Practice interpreting model variables.",
    columns: ["Participant", "Outcome", "Age", "Exposure", "Clinic"],
    rows: [["R01", 118, 25, "No", "A"], ["R02", 126, 34, "Yes", "A"], ["R03", 135, 48, "Yes", "B"], ["R04", 142, 61, "No", "B"]],
    tasks: ["Identify outcome and candidate predictors.", "Name one possible confounder.", "Write how to interpret an exposure coefficient after adjustment."],
    approach: "Outcome is the numeric value; age, exposure and clinic are candidates. Age could confound. A linear exposure coefficient is the adjusted mean difference versus reference, conditional on included variables—not proof of causation.",
  },
  inference: {
    title: "Estimate and uncertainty",
    description: "Interpret a synthetic result.",
    columns: ["Comparison", "Estimate", "95% CI", "P-value"],
    rows: [["Exposed - unexposed mean", 4.2, "[-0.4, 8.8]", 0.07], ["Model A vs B", 1.3, "[0.2, 2.4]", 0.021]],
    tasks: ["Interpret the interval containing zero.", "Explain what the p-value does—and does not—show.", "Identify the more precise estimate."],
    approach: "The first interval includes zero and magnitude remains uncertain. It does not prove no effect. The second interval excludes zero in this synthetic scale and is more compatible with a non-zero effect, but context and assumptions matter.",
  },
  studio: {
    title: "Analysis Studio filter audit",
    description: "Practice documenting an included cohort.",
    columns: ["Record", "Age", "Required complete", "Clinic", "Include?"],
    rows: [["S01", 22, "Yes", "A", "Yes"], ["S02", 17, "Yes", "A", "No"], ["S03", 45, "No", "B", "No"], ["S04", 38, "Yes", "B", "Yes"]],
    tasks: ["Apply: age ≥18 and required complete.", "Report raw and filtered counts.", "List what should be logged before export."],
    approach: "Raw n=4; filter yields S01 and S04 (n=2). Log the filter expression, raw/filtered counts, exclusion reasons and variable settings. Check whether clinic strata are too small.",
  },
  report: {
    title: "Responsible result statement",
    description: "Rewrite claims using the synthetic evidence.",
    columns: ["Finding", "Estimate", "Interval", "Design"],
    rows: [["Exposure association", "Adjusted OR 1.8", "[1.1, 2.9]", "Cross-sectional"], ["Age association", "1.2/10 years", "[0.9, 1.5]", "Cross-sectional"]],
    tasks: ["Draft one cautious association statement.", "Separate description, inference and interpretation.", "Name at least two limitations or alternative explanations."],
    approach: "Example: 'In this cross-sectional sample, exposure was associated with higher adjusted odds after the specified adjustment; findings require replication and cannot establish causation.' Consider confounding, selection and measurement.",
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
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">Practice lab</p>
          <h2 className="mt-2 text-lg font-bold text-foreground">{practice.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{practice.description}</p>
        </div>
        <span className="shrink-0 rounded-full border border-border px-2.5 py-1 text-[10px] text-muted-foreground">Synthetic</span>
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
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-muted text-[10px] font-bold text-foreground">{index + 1}</span>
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

type Lesson = {
  id: string;
  module: string;
  eyebrow: string;
  title: string;
  summary: string;
  minutes: number;
  sections: LessonSection[];
  terms: Array<[string, string]>;
  check: {
    prompt: string;
    options: string[];
    answer: number;
    explanation: string;
  };
};

const lessons: Lesson[] = [
  {
    id: "question",
    module: "01 · Foundations",
    eyebrow: "Lesson 1",
    title: "From research question to analysis",
    summary: "Translate a broad aim into a testable, measurable question.",
    minutes: 8,
    sections: [
      { heading: "Start with the decision", text: "A useful analysis begins with what a reader must know or decide. Write the question, population, exposure or predictor, outcome, and timeframe before choosing software or a test.", bullets: ["What exactly is being compared or estimated?", "In whom are you measuring the result?", "Which result would change a decision?"] },
      { heading: "Define PICO where appropriate", text: "PICO—population, intervention/exposure, comparator, and outcome—helps make clinical and public-health questions explicit. Non-clinical studies can use an adapted participant/exposure/comparator/outcome structure.", callout: "Example: Among adult clinic patients (P), is tobacco exposure (I/E) associated with elevated blood pressure (O) compared with no tobacco exposure (C)?", bullets: ["Population: who can the finding describe?", "Exposure: the factor whose association or effect is of interest.", "Comparator: the alternative condition or reference category.", "Outcome: the variable used to answer the question."] },
      { heading: "Primary and exploratory aims", text: "Name one primary outcome and the most important comparison before inspecting results. Exploratory analyses are valuable, but should be identified and interpreted more cautiously.", bullets: ["Primary aim: supports the main claim.", "Secondary aims: additional prespecified questions.", "Exploratory aim: generated for discovery and hypothesis formulation."] },
    ],
    terms: [["Research question", "The specific knowledge gap the study addresses."], ["Outcome", "The result or response being studied."], ["Exposure/predictor", "A factor examined for association or effect."], ["Comparator", "The reference condition used for comparison."], ["Primary outcome", "The main result used to address the primary aim."]],
    check: { prompt: "Why should the primary outcome be identified before analysis?", options: ["It makes the dataset smaller.", "It reduces motivated selection among many possible claims.", "It automatically proves causation.", "It removes missing data."], answer: 1, explanation: "Pre-specifying the primary outcome helps keep the main claim focused and limits hindsight-driven reporting." },
  },
  {
    id: "variables",
    module: "01 · Foundations",
    eyebrow: "Lesson 2",
    title: "Variables, scales and roles",
    summary: "Classify variables correctly before summarizing or testing.",
    minutes: 10,
    sections: [
      { heading: "Separate role from measurement level", text: "A variable can be an outcome, predictor, covariate, or identifier, and it also has a measurement level. Both classifications influence the appropriate analysis.", bullets: ["Role describes where the variable enters the question.", "Type describes how values are measured or coded.", "An identifier should not normally enter a statistical model as a numeric quantity."] },
      { heading: "Measurement levels", text: "Nominal categories have no meaningful order; ordinal categories have an order; numeric variables express distances. Distinguish interval and ratio scales when interpreting concepts such as true zero.", bullets: ["Nominal: sex, district, blood type.", "Ordinal: pain score bands, education category.", "Discrete numeric: count of visits.", "Continuous numeric: height, blood pressure, age."] },
      { heading: "Coding is not meaning", text: "A number is not automatically numeric. District codes, Likert response IDs, and Boolean 0/1 indicators may require categorical treatment even when stored as numbers.", callout: "Always inspect a codebook and raw values. A 0/1 variable can be perfectly valid numerically, but its interpretation should be explicit." },
    ],
    terms: [["Nominal", "Unordered categories."], ["Ordinal", "Categories with meaningful order."], ["Continuous", "Numeric measure with many possible values."], ["Covariate", "An additional variable used for adjustment or context."], ["Codebook", "Documentation mapping fields and values to their meaning."]],
    check: { prompt: "A district identifier is stored as 1, 2, 3. What is usually the safest initial treatment?", options: ["A continuous numeric variable", "A time variable", "A nominal categorical identifier", "An outcome automatically"], answer: 2, explanation: "The numbers label districts; their arithmetic distance generally has no substantive meaning." },
  },
  {
    id: "data-quality",
    module: "02 · Preparing evidence",
    eyebrow: "Lesson 3",
    title: "Data quality and response audit",
    summary: "Find preventable errors before they become persuasive findings.",
    minutes: 12,
    sections: [
      { heading: "Audit structure before analysis", text: "Check one row per unit, expected variables, unexpected values, duplicate identifiers, units, date formats, and response completeness. An analysis cannot repair a systematically inconsistent data source.", bullets: ["Confirm record and variable counts.", "Check duplicate or impossible identifiers.", "Inspect ranges and units.", "Compare free text with coded values."] },
      { heading: "Required, skip, and missing", text: "Missingness is not always an error. Required-question omissions, deliberate skips, and not-applicable responses have different meanings and should not be combined blindly.", callout: "A skip rule may be a valid non-response for the branch, but it can become misleading if analyzed as a negative or zero." },
      { heading: "Create an exclusion log", text: "Every excluded record or variable should have a count, reason, and reproducible rule. Preserve the original dataset and work in a separate cleaned copy.", bullets: ["Raw to clean record flow.", "Rule and reason for each exclusion.", "Before/after counts.", "Date and analyst if relevant."] },
    ],
    terms: [["Data audit", "Systematic review of structure and quality."], ["Duplicate", "More than one record representing the same analysis unit."], ["Missing", "A value not available or applicable to the record."], ["Exclusion", "Removal from an analysis according to a documented rule."], ["Skip logic", "Rules that make questions applicable only under specified conditions."]],
    check: { prompt: "When is a missing response best left as missing rather than converted to zero?", options: ["When zero means 'not present' and is substantively equivalent", "Whenever the software cannot calculate", "When missing could mean not asked or unknown", "Only for text variables"], answer: 2, explanation: "Converting unknown or not-applicable responses to zero invents a category and can distort interpretation." },
  },
  {
    id: "missing",
    module: "02 · Preparing evidence",
    eyebrow: "Lesson 4",
    title: "Missing data and exclusions",
    summary: "Understand denominators and missingness mechanisms.",
    minutes: 11,
    sections: [
      { heading: "Report why data are absent", text: "State counts and percentages for missing values. Ask whether missingness is associated with respondents, questions, collection mode, or other variables.", bullets: ["MCAR: unrelated to observed or unobserved information.", "MAR: related to observed variables.", "MNAR: related to the missing value itself or unobserved factors."] },
      { heading: "Complete-case analysis", text: "Removing records with missing variables can reduce sample size and introduce bias if missingness is not random. Report both the raw and analysis denominators.", callout: "A small complete-case sample can have high precision in one sense and limited generalizability in another." },
      { heading: "Do not overclaim", text: "Imputation may be useful under assumptions, but it is not automatic rescue. Sensitivity analysis compares conclusions under plausible alternative approaches.", bullets: ["Preserve uncertainty.", "Consider multiple imputation when appropriate.", "Check whether imputations are plausible.", "Report excluded cases."] },
    ],
    terms: [["MCAR", "Missing completely at random."], ["MAR", "Missingness explained by observed variables."], ["MNAR", "Missingness related to unobserved or missing values."], ["Denominator", "The available count used for a summary or analysis."], ["Sensitivity analysis", "Re-analysis under alternative reasonable assumptions."]],
    check: { prompt: "Which statement is safest?", options: ["Complete-case analysis is always unbiased.", "Missingness should never be described.", "If missingness is non-random, exclusions may bias findings.", "Imputation proves data are complete."], answer: 2, explanation: "Non-random missingness can make the analyzed sample differ systematically from the target population." },
  },
  {
    id: "cleaning",
    module: "02 · Preparing evidence",
    eyebrow: "Lesson 5",
    title: "Cleaning, recoding and operationalization",
    summary: "Make transformations explicit and reproducible.",
    minutes: 13,
    sections: [
      { heading: "Operationalization", text: "Operationalization states how an abstract concept becomes variables, cut points, and rules. It should be consistent with the question and defensible for the population.", bullets: ["Concept: what is intended.", "Construct: the measured dimension.", "Variable: the field or derived measure.", "Rule: the scoring or coding procedure."] },
      { heading: "Recoding", text: "Recoding changes representation without changing the underlying response. Keep the original field and create a documented derived variable.", callout: "Avoid collapsing categories unless there is a sound substantive reason; information and sample size can be lost." },
      { heading: "Numeric bins", text: "Grouping continuous variables can simplify reporting but may discard information and create arbitrary thresholds. Report cut points and test sensitivity where appropriate.", bullets: ["Prespecify cut points if possible.", "Check edge and boundary behavior.", "Keep the continuous version when scientifically useful.", "Avoid selecting bins only to improve significance."] },
    ],
    terms: [["Operationalization", "How a concept is measured or coded."], ["Recoding", "Mapping values to a new category or representation."], ["Derived variable", "A variable created from one or more source variables."], ["Cut point", "A threshold used to create groups."], ["Data lineage", "Traceability from source data through transformations."]],
    check: { prompt: "What is the safest approach before creating bins from a continuous variable?", options: ["Choose bins after seeing the preferred p-value", "Prespecify or justify cut points and retain source data", "Delete the continuous value", "Use different bins for every output"], answer: 1, explanation: "Transparent, justified cut points and preserved source values support reproducibility." },
  },
  {
    id: "describe",
    module: "03 · Exploration",
    eyebrow: "Lesson 6",
    title: "Descriptive tables and distributions",
    summary: "Understand the sample before testing hypotheses.",
    minutes: 12,
    sections: [
      { heading: "Table 1 thinking", text: "Descriptive tables summarize who was included and how variables are distributed. Include denominators and missing counts so the reader can assess the sample.", bullets: ["Categorical: n and %.", "Symmetric numeric: mean and SD.", "Skewed numeric: median and IQR.", "Range and missing: include where useful."] },
      { heading: "Inspect distributions", text: "Choose displays that reveal shape and sample size. Histograms show numeric shape, dot or violin displays reveal distribution detail, and bar plots show categorical counts.", callout: "A mean can hide a bimodal distribution or extreme tail. Always pair summaries with appropriate visual inspection." },
      { heading: "Table and figure hygiene", text: "Use understandable labels, units, denominators, and consistent rounding. A reader should not need the software screen to interpret an output.", bullets: ["Name the group and analysis population.", "State n for every row or panel.", "Label axes and units.", "Explain abbreviations."] },
    ],
    terms: [["Mean", "Arithmetic average."], ["Median", "Middle ordered value."], ["Standard deviation", "Typical spread around the mean."], ["IQR", "Range spanning the middle 50%."], ["Skew", "Asymmetry in a distribution."]],
    check: { prompt: "A strongly skewed numeric variable is best summarized primarily by:", options: ["Mean and standard deviation only", "Median and IQR", "Frequency of every decimal", "No summary"], answer: 1, explanation: "Median and IQR are generally more robust summaries for strongly skewed distributions." },
  },
  {
    id: "visualization",
    module: "03 · Exploration",
    eyebrow: "Lesson 7",
    title: "Choosing honest visualizations",
    summary: "Match chart type to question and data.",
    minutes: 9,
    sections: [
      { heading: "Encoding should match meaning", text: "Position and length are usually more accurately interpreted than area or 3D effects. Avoid pie charts for complex comparisons and axes that exaggerate small differences.", bullets: ["Bars: category counts or summaries.", "Histograms: numeric distribution.", "Box or violin: group distribution summaries.", "Scatter: two numeric variables.", "Line: ordered or longitudinal change."] },
      { heading: "Show uncertainty", text: "When an estimate is central, add confidence intervals or equivalent uncertainty displays when available. Do not imply exactness with over-smooth trend lines.", callout: "A chart title should usually state the question or conclusion, not merely list variables." },
      { heading: "Avoid deceptive defaults", text: "Check zero baselines, dual axes, truncation, and implicit grouping. A valid chart can still mislead through scaling or omission.", bullets: ["Declare denominators.", "Avoid 3D.", "Keep scales consistent across comparisons.", "Annotate transformations and exclusions."] },
    ],
    terms: [["Encoding", "How data values become visual marks."], ["Baseline", "The reference scale from which a bar or line starts."], ["Axis truncation", "A non-zero or cropped axis that can exaggerate differences."], ["Overplotting", "Too many marks obscuring data density."], ["Confidence interval", "A range of plausible values under stated assumptions."]],
    check: { prompt: "For two numeric variables, the clearest default is usually:", options: ["A 3D pie chart", "A scatter plot", "A stacked bar", "A district map"], answer: 1, explanation: "A scatter plot directly encodes paired numeric values and reveals pattern and outliers." },
  },
  {
    id: "studio-charts",
    module: "03 · Studio modules",
    eyebrow: "Lesson 8",
    title: "Analysis Studio Charts",
    summary: "Use the Charts workspace to prepare accurate distributions and figures.",
    minutes: 10,
    sections: [
      { heading: "Start with a question", text: "In Analysis Studio, the Charts tab generates distributions and figures for selected variables. Decide whether the need is a frequency, distribution, comparison or relationship before selecting a chart.", bullets: ["Categorical frequencies: bars or counts.", "Numeric distribution: histogram or compact summaries.", "Two numeric variables: scatter-style relationship.", "Small groups: avoid unstable or unreadable panels."] },
      { heading: "Interpret the chart, not the decoration", text: "Check labels, units, sample/denominator, missing values and scale. A polished export can still be based on an unsuitable chart or filtered cohort.", callout: "When using global filters, verify that the chart cohort is the intended cohort and that the displayed n reflects exclusions." },
      { heading: "Prepare for manuscript export", text: "Give each figure a descriptive title, accessible legend, labeled axes/units and a note for analysis population and exclusions. Preserve the chart's underlying table or code if reproducibility is required.", bullets: ["State n or denominator.", "Name the variable and unit.", "Explain abbreviations.", "Check whether sorting is meaningful.", "Keep legends and colors accessible."] },
    ],
    terms: [["Distribution", "How observed values are spread across categories or numeric ranges."], ["Denominator", "Count available for the chart or summary."], ["Legend", "Key connecting visual marks to categories."], ["Filter cohort", "Records included after Studio filter rules."], ["Figure note", "Text needed to interpret or reproduce a figure."]],
    check: { prompt: "Which should be verified before exporting a Chart?", options: ["Only that the colors look good", "The variable, cohort, n/denominator, units and labels", "That p is below 0.05", "That every category has the same count"], answer: 1, explanation: "Chart validity and interpretability depend on the variable, population, denominator, units and labels." },
  },
  {
    id: "table1-workbench",
    module: "03 · Studio modules",
    eyebrow: "Lesson 9",
    title: "Table 1, Cleaning and Codebook",
    summary: "Build manuscript summaries and audit variable and record quality.",
    minutes: 14,
    sections: [
      { heading: "Table 1 & manuscript summary", text: "The Table 1 area summarizes the baseline/analysis cohort. Categorical variables should report n and percent; numeric variables use an appropriate mean/SD or median/IQR summary based on distribution.", bullets: ["Choose whether the table is overall or stratified.", "Inspect missing/denominator rows.", "Check units and categories.", "Keep rounding consistent."] },
      { heading: "Data Cleaning & Audit", text: "The cleaning workbench exposes record-level quality flags. Review required-field omissions, duplicates, out-of-range values and implausible combinations rather than treating every flag as automatically wrong.", callout: "An audit flag is a prompt for review—not permission to delete or recode a record automatically." },
      { heading: "Codebook & Completeness", text: "Use codebook and completeness views to check variable labels, allowed values, coding and missingness. Document edits so derived fields and exports remain traceable.", bullets: ["Label and role.", "Data type and allowed values.", "Source versus derived variable.", "Missing rule and completeness.", "Edit/validation rationale."] },
    ],
    terms: [["Table 1", "Baseline or cohort characteristic summary, often stratified."], ["Quality flag", "Automated or rule-based prompt requiring review."], ["Codebook", "Documentation of variables, labels, values and coding."], ["Completeness", "Extent to which required values are available."], ["Stratification", "Splitting a table or analysis by a grouping variable."]],
    check: { prompt: "What is the safest response to a cleaning flag?", options: ["Delete every flagged record", "Ignore it if the p-value is acceptable", "Review source/logic, document action, and preserve traceability", "Convert every flagged value to zero"], answer: 2, explanation: "Flags require evidence-based review and documented decisions, not automatic deletion or recoding." },
  },
  {
    id: "crosstabs",
    module: "03 · Studio modules",
    eyebrow: "Lesson 10",
    title: "Cross-Tabs and categorical inference",
    summary: "Interpret contingency tables, chi-square, Fisher exact and odds ratios.",
    minutes: 14,
    sections: [
      { heading: "Build the table", text: "Cross-Tabs compare distinct categorical or recoded variables. Confirm the row/column role, category labels and reference categories before interpreting output.", bullets: ["Check total and row/column denominators.", "Confirm categories are mutually interpretable.", "Avoid sparse categories unless justified.", "State the analysis population."] },
      { heading: "Chi-square and expected counts", text: "Pearson χ² assesses departure from independence under assumptions. Low expected counts make the approximation less reliable and should be reviewed.", callout: "In Analysis Studio, a low expected count warning may recommend Fisher's exact for a 2 × 2 table." },
      { heading: "Fisher exact and odds ratio", text: "Fisher exact can be useful for small 2 × 2 tables, but method choice should follow study design and cell counts. An odds ratio compares the odds in one row/category with the reference row/category.", bullets: ["Report OR and 95% CI if available.", "Name reference categories.", "Report p and effect size.", "Do not describe association as causation."] },
    ],
    terms: [["Contingency table", "Table crossing categorical variables."], ["Pearson chi-square", "Test based on deviations from expected category counts."], ["Expected count", "Count expected under an independence model."], ["Fisher exact", "Exact 2 × 2 test often used for sparse/small tables."], ["Odds ratio", "Ratio of odds across categories."]],
    check: { prompt: "A 2 × 2 table has sparse low expected counts. What should you do?", options: ["Ignore expected counts", "Review Fisher exact guidance and assumptions", "Automatically claim causation", "Delete one category"], answer: 1, explanation: "Sparse tables warrant review of exact-method guidance and design assumptions." },
  },
  {
    id: "group-tests",
    module: "03 · Studio modules",
    eyebrow: "Lesson 11",
    title: "Group Tests",
    summary: "Choose comparisons for numeric outcomes across groups.",
    minutes: 14,
    sections: [
      { heading: "Parametric route", text: "The Studio's parametric group route can include t-test-style two-group comparisons and ANOVA-style three-or-more-group comparisons. These depend on appropriate assumptions and independent observations.", bullets: ["Two groups: inspect Welch or pooled approach and variance assumptions.", "Three+ groups: ANOVA.", "Check independence and outliers.", "Report estimated difference and uncertainty."] },
      { heading: "Non-parametric route", text: "Rank-based alternatives can include Mann–Whitney U for two independent groups and Kruskal–Wallis for several groups. They may address distribution assumptions differently, but are not simply interchangeable 'mean tests'.", callout: "State the estimand and output carefully: rank tests often assess distribution/rank differences, not directly an ordinary mean difference." },
      { heading: "Paired and correlated observations", text: "Repeated or paired observations are not independent. Confirm the unit and pairing variable; use a paired method or a model that represents dependence rather than an independent-groups test.", bullets: ["Name the pairing unit.", "Check repeated observations.", "Avoid pseudoreplicates.", "Account for clustering if relevant."] },
    ],
    terms: [["Welch t-test", "Mean comparison allowing unequal variances."], ["ANOVA", "Comparison of means across 3+ groups."], ["Mann–Whitney U", "Rank-based comparison for two independent groups."], ["Kruskal–Wallis", "Rank-based comparison across 3+ independent groups."], ["Paired", "Observations linked by person, time or matched unit."]],
    check: { prompt: "A participant contributes before and after scores in the same analysis. Which assumption is violated by a standard independent-groups test?", options: ["Categorical coding", "Independence because observations are paired", "All variables become ordinal", "The sample must be zero"], answer: 1, explanation: "Repeated observations from the same unit are correlated rather than independent." },
  },
  {
    id: "studio-regression",
    module: "04 · Studio models",
    eyebrow: "Lesson 12",
    title: "Regression and OR",
    summary: "Use crude/adjusted logistic and correlation/linear regression workbenches.",
    minutes: 16,
    sections: [
      { heading: "Binary logistic: crude and adjusted OR", text: "The logistic workbench compares categorical outcome/predictors and can present crude (univariable) OR and adjusted (multivariable) OR. Confirm the outcome coding, reference category and predictor levels.", bullets: ["Binary outcome must be clearly coded.", "Name reference categories.", "Distinguish crude COR from adjusted AOR.", "Check event counts and separation."] },
      { heading: "Correlation & linear regression", text: "The correlation/linear route includes numeric associations and simple regression. Pearson describes linear association under assumptions; Spearman can summarize monotonic rank association. The regression equation and slope require the chosen x/y roles.", callout: "Correlation and slope do not establish causation, and adding variables or changing coding can change interpretation." },
      { heading: "Model checks and reporting", text: "Review table counts, coefficient/effect scale, CI, p, missing cases and model diagnostics. Logistic output needs sufficient events and should avoid unstable adjustment in sparse datasets.", bullets: ["Effect estimate and interval.", "Reference category.", "Adjusted variables.", "Missing and excluded n.", "Separation/influence checks."] },
    ],
    terms: [["COR", "Crude/unadjusted odds ratio."], ["AOR", "Odds ratio adjusted for specified variables."], ["Pearson r", "Linear correlation coefficient."], ["Spearman rho", "Monotonic rank correlation."], ["Linear slope", "Expected change in numeric outcome per unit predictor."]],
    check: { prompt: "Which output needs an explicitly named reference category?", options: ["A continuous histogram", "Categorical logistic predictors and OR tables", "A file name", "Raw missing-count text"], answer: 1, explanation: "Categorical ORs are relative to a specified reference level." },
  },
  {
    id: "power",
    module: "04 · Studio models",
    eyebrow: "Lesson 13",
    title: "Power and sample-size simulation",
    summary: "Interpret the Power tab's assumptions, curve and status.",
    minutes: 13,
    sections: [
      { heading: "Inputs and assumptions", text: "The Power simulator uses target power, alpha and an effect-size assumption along with current sample size. Every output depends on model and parameter assumptions.", bullets: ["State primary contrast.", "Choose/justify effect size.", "Set alpha.", "Set target power.", "Account for attrition where applicable."] },
      { heading: "Read the curve", text: "The power-versus-N curve illustrates how estimated power changes across sample sizes for the stated effect and alpha. Required N is a planning estimate, not a guarantee.", callout: "A 'required N' is only as credible as the effect-size and variance assumptions used to calculate it." },
      { heading: "Prospective vs post-hoc", text: "Prospective planning should happen before data collection. Post-hoc power calculated from observed effect/p-value is generally not a useful interpretation of adequacy or evidence.", bullets: ["Plan target power before the study.", "Report assumptions and attrition.", "Do not treat observed p as a power estimate.", "Use CI and effect uncertainty."] },
    ],
    terms: [["Statistical power", "Probability of detecting a specified effect under assumptions."], ["Alpha", "Type I error threshold."], ["Effect size", "Magnitude standardized or on a meaningful scale."], ["Required N", "Estimated sample needed for target power under assumptions."], ["Post-hoc power", "Power calculated after observing a result; generally difficult to interpret."]],
    check: { prompt: "Which statement is safest?", options: ["Required N is guaranteed", "Post-hoc power proves the study was adequate", "Required N depends on assumed effect, alpha and target power", "Power is independent of sample size"], answer: 2, explanation: "Planning power is conditional on the effect, alpha, variability/design and target power assumptions." },
  },
  {
    id: "association",
    module: "04 · Methods",
    eyebrow: "Lesson 14",
    title: "Comparisons and associations",
    summary: "Select a method from variable roles and measurement.",
    minutes: 15,
    sections: [
      { heading: "Build a method map", text: "Begin with outcome type and predictor type. Independent observations, paired observations, and clustered observations require different approaches.", bullets: ["Categorical × categorical: contingency-table methods.", "Numeric × categorical groups: mean or rank-based comparisons.", "Numeric × numeric: correlation or regression.", "Repeated or clustered units: paired or hierarchical methods."] },
      { heading: "Categorical outcomes", text: "Chi-square may be suitable for sufficiently expected counts in a contingency table. Fisher’s exact test is useful for small 2×2 designs, subject to study design and hypotheses.", callout: "Software availability does not mean the model fits: check independence and cell counts." },
      { heading: "Numeric outcomes", text: "Student’s t-test or ANOVA may suit independent approximately normal groups with appropriate variance assumptions. Rank-based alternatives and robust methods can be considered when assumptions are doubtful.", bullets: ["Check group independence.", "Inspect outliers and distribution.", "Consider sample size and heterogeneity.", "Report effect size and interval."] },
    ],
    terms: [["Chi-square", "A test using categorical frequencies."], ["Fisher’s exact", "An exact test commonly used for small 2×2 tables."], ["T-test", "Compares means under specified assumptions."], ["ANOVA", "Compares means across two or more groups."], ["Correlation", "A measure of linear association in its standard form."]],
    check: { prompt: "What should be considered before choosing a group comparison?", options: ["Outcome type and independence only", "The desired p-value", "Outcome type, groups, independence, and assumptions", "Chart color"], answer: 2, explanation: "Method selection depends on the data structure and assumptions, not a target result." },
  },
  {
    id: "regression",
    module: "04 · Methods",
    eyebrow: "Lesson 15",
    title: "Regression and adjusted effects",
    summary: "Estimate relationships while stating model assumptions.",
    minutes: 16,
    sections: [
      { heading: "Regression is a family", text: "Linear regression targets numeric outcomes, logistic regression binary outcomes, and other families address counts, ordered outcomes, time-to-event outcomes, and clustered data.", bullets: ["Specify outcome and scale.", "Select scientifically justified predictors.", "Define the reference category.", "Plan adjustment rather than data-dredging."] },
      { heading: "Interpret coefficients", text: "A coefficient’s meaning depends on model and scale. Report units and reference groups. Logistic coefficients may be presented as odds ratios, and time-to-event models have their own scales.", callout: "Adjusted association is not necessarily causal: confounding, measurement, selection, and model misspecification remain." },
      { heading: "Diagnostics", text: "Check residual patterns, influential observations, multicollinearity, separation, and model specification. A dashboard can hide influential points or violations.", bullets: ["Linear: residual and leverage checks.", "Logistic: calibration and separation checks.", "All: missingness and influential records.", "Clustered data: account for dependence."] },
    ],
    terms: [["Linear regression", "Models a numeric outcome."], ["Logistic regression", "Models a binary outcome via odds."], ["Adjusted effect", "Association conditional on specified covariates."], ["Confounding", "Distortion by a factor associated with exposure and outcome."], ["Multicollinearity", "Strong linear dependence among predictors."]],
    check: { prompt: "An adjusted odds ratio is best interpreted as:", options: ["Proof of causation", "An association conditional on specified model variables", "A probability", "A guaranteed individual risk"], answer: 1, explanation: "An adjusted odds ratio expresses model-based association, not proof of individual causation or risk." },
  },
  {
    id: "inference",
    module: "05 · Interpretation",
    eyebrow: "Lesson 16",
    title: "P-values, intervals and uncertainty",
    summary: "Separate evidence, magnitude, and certainty.",
    minutes: 14,
    sections: [
      { heading: "What a p-value is", text: "A p-value is the probability of results at least as extreme as observed, under the null and model assumptions. It is not the probability that the null is true and not a measure of effect importance.", callout: "A p-value close to 0.05 is not a cliff. Interpret magnitude and interval alongside it." },
      { heading: "Confidence intervals", text: "A confidence interval gives a range of effect values compatible with the data under the method’s assumptions. It conveys uncertainty and is often more informative than significance alone.", bullets: ["Report estimate and interval.", "Check whether clinically meaningful values are included.", "Avoid claiming non-significant means no effect.", "State the confidence level."] },
      { heading: "Errors and power", text: "Type I error is a false positive; Type II is a false negative. Power depends on effect size, variability, sample size, design, and alpha.", bullets: ["Alpha: evidence threshold.", "Power: detection probability for a specified effect.", "Post-hoc power based on observed effect is generally uninformative.", "Plan sample size before data collection where feasible."] },
    ],
    terms: [["P-value", "Compatibility of data with a null/model under specified assumptions."], ["Alpha", "Pre-set threshold for rejecting a null."], ["Confidence interval", "Interval of values compatible with data under assumptions."], ["Type I error", "Rejecting a true null."], ["Power", "Probability of detecting a specified effect in a design."]],
    check: { prompt: "Which interpretation is incorrect?", options: ["The p-value assumes the null and model.", "A non-significant result does not prove no effect.", "A p-value is the probability the null is true.", "Magnitude should accompany significance."], answer: 2, explanation: "A p-value is not the probability that the null hypothesis is true." },
  },
  {
    id: "studio",
    module: "06 · Tinat workflow",
    eyebrow: "Lesson 17",
    title: "Using Analysis Studio safely",
    summary: "Follow a repeatable workflow and preserve the full context.",
    minutes: 15,
    sections: [
      { heading: "Before opening a module", text: "Confirm the response count, response-quality flags, study question, variable roles, and expected measurement levels. The studio should support a plan—not replace it.", bullets: ["Raw and included counts.", "Cleaning and filter rules.", "Primary outcome and predictors.", "Expected output and caveats."] },
      { heading: "The Studio sequence", text: "Review records and quality → operationalize variables → describe distributions → inspect assumptions → run planned comparisons → export and document.", callout: "Keep raw versus filtered counts visible. Do not tune filters or variables repeatedly to obtain a preferred p-value." },
      { heading: "Filters and cohorts", text: "Filters alter the analysis population and denominator. Document inclusion rules and verify that all downstream tables and figures use the same cohort.", bullets: ["Record filter logic.", "Check empty or tiny strata.", "Avoid contradictory rules.", "Review denominators after each filter.", "Run sensitivity checks for consequential rules."] },
      { heading: "Export and reproduce", text: "Preserve labels, units, denominators, model settings, excluded records, and software/version context. Export is not the same as an audit trail.", bullets: ["Save a table and figure copy.", "Record requested settings.", "Keep source and derived variables.", "Write a short methods note."] },
    ],
    terms: [["Analysis population", "Records meeting data and filter rules."], ["Filter", "A rule that includes or excludes records."], ["Cohort", "A defined group used for analysis."], ["Operationalization", "How concepts become variables and rules."], ["Reproducibility", "Ability to obtain a result using same data and procedures."]],
    check: { prompt: "Why should you keep raw and filtered counts visible?", options: ["Only for visual style", "To understand attrition and denominator changes", "To hide missing data", "To guarantee significance"], answer: 1, explanation: "Counts reveal how filtering changes who is included and whether conclusions may be fragile." },
  },
  {
    id: "report",
    module: "07 · Communication",
    eyebrow: "Lesson 18",
    title: "Reporting and responsible claims",
    summary: "Make the analysis understandable, auditable and appropriately cautious.",
    minutes: 12,
    sections: [
      { heading: "Methods should be readable", text: "Describe data source, dates, population, inclusions/exclusions, variable definitions, summaries, methods, assumptions, adjustments, and software as needed.", bullets: ["Where did records come from?", "Who was included?", "How were variables defined?", "What assumptions and limitations apply?"] },
      { heading: "Results should separate levels", text: "Separate descriptive findings, estimates, inferential findings, and interpretation. Report estimates and uncertainty rather than only significance labels.", callout: "Avoid language such as 'proves', 'causes', or 'no effect' unless the design and evidence genuinely support it." },
      { heading: "Causation and generalization", text: "Causal claims require appropriate design and assumptions. Generalizability depends on sampling and population differences, not simply sample size.", bullets: ["Association ≠ causation.", "Prediction ≠ mechanism.", "Representative is not universal.", "State limitations explicitly."] },
      { heading: "Reproducible supplement", text: "Keep a methods appendix or output note containing analysis population, exclusions, coding, models, sensitivity analyses, and discrepancy resolutions.", bullets: ["Primary analysis.", "Key alternative analyses.", "Missing-data approach.", "Exploratory findings clearly labeled."] },
    ],
    terms: [["Confounding", "Distortion by a factor related to exposure and outcome."], ["Causation", "A design-supported claim of change produced by a factor."], ["Generalizability", "Extent findings may apply beyond the analyzed sample."], ["Limitations", "Constraints affecting interpretation."], ["Exploratory", "Discovery-oriented analysis not primary prespecified evidence."]],
    check: { prompt: "Which claim is least cautious for an observational association?", options: ["Exposure was associated with outcome after adjustment.", "The exposure may contribute alongside unmeasured factors.", "The exposure caused the outcome.", "The finding should be replicated."], answer: 2, explanation: "A causal claim requires design and assumptions beyond an observational adjusted association." },
  },
];

const resources = [
  { title: "OpenStax: Introductory Statistics 2e", description: "Free textbook covering data, probability, distributions, inference, and regression.", href: "https://openstax.org/details/books/introductory-statistics-2e", tag: "Textbook" },
  { title: "Seeing Theory", description: "Brown University’s visual, interactive introduction to probability and statistics.", href: "https://seeing-theory.brown.edu", tag: "Interactive" },
  { title: "Penn State STAT 200", description: "Free online course lessons on statistical reasoning and analysis.", href: "https://online.stat.psu.edu/stat200/", tag: "Course" },
  { title: "UCLA OARC: Choosing a Statistical Test", description: "Practical guidance for selecting analyses by variables and research question.", href: "https://stats.oarc.ucla.edu/other/mult-pkg/whatstat/", tag: "Method guide" },
  { title: "Khan Academy: Statistics and Probability", description: "Free lessons and practice for foundational concepts.", href: "https://www.khanacademy.org/math/statistics-probability", tag: "Lessons" },
  { title: "JASP", description: "Free, open-source statistical software for visualization and inference.", href: "https://jasp-stats.org/", tag: "Software" },
];

const modules = [...new Set(lessons.map((lesson) => lesson.module))];

export function AnalysisStudioGuide({ studyId }: { studyId: string }) {
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState(lessons[0].id);
  const [completed, setCompleted] = useState<string[]>([]);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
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
  const progress = Math.round((completed.length / lessons.length) * 100);

  function selectLesson(id: string) {
    setActiveId(id);
    setSelectedAnswer(null);
    setChecked(false);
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
              <p className="px-2 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{module}</p>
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
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[9px] font-bold ${
                      done ? "bg-emerald-600 text-white" : active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300" : "bg-muted text-muted-foreground"
                    }`}>
                      {done ? <Check className="h-3 w-3" /> : index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-[11px] font-semibold ${active ? "text-emerald-800 dark:text-emerald-300" : "text-foreground"}`}>{item.title}</span>
                      <span className="mt-0.5 block text-[9px] text-muted-foreground">{item.minutes} min</span>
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
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">{lesson.module} · {lesson.eyebrow}</p>
                <span className="rounded-full border border-border px-2.5 py-1 text-[10px] text-muted-foreground">{lesson.minutes} min</span>
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{lesson.title}</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{lesson.summary}</p>
            </header>

            <div className="divide-y divide-border">
              {lesson.sections.map((section, index) => (
                <section key={section.heading} className="py-7">
                  <div className="flex gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">{index + 1}</span>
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

            <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-foreground">Quick check</h2>
              </div>
              <p className="mt-3 text-sm font-medium text-foreground">{lesson.check.prompt}</p>
              <div className="mt-4 grid gap-2">
                {lesson.check.options.map((option, index) => {
                  const correct = checked && index === lesson.check.answer;
                  const incorrect = checked && selectedAnswer === index && index !== lesson.check.answer;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setSelectedAnswer(index)}
                      className={`rounded-lg border px-3 py-2.5 text-left text-xs leading-5 transition ${
                        correct ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                          : incorrect ? "border-red-500/60 bg-red-500/[0.08] text-red-700 dark:text-red-300"
                          : selectedAnswer === index ? "border-emerald-500/50 bg-muted"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
              {checked && (
                <p className={`mt-3 text-xs leading-5 ${selectedAnswer === lesson.check.answer ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>
                  {selectedAnswer === lesson.check.answer ? "Correct. " : "Not quite. "} {lesson.check.explanation}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" disabled={selectedAnswer === null} onClick={() => setChecked(true)} className="rounded-lg border border-border px-3 py-2 text-xs font-bold text-foreground disabled:opacity-40">Check answer</button>
                {checked && selectedAnswer === lesson.check.answer && (
                  <button type="button" onClick={() => saveCompleted(lesson.id)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark complete
                  </button>
                )}
              </div>
            </section>

            <div className="flex items-center justify-between gap-3 py-8">
              <button type="button" disabled={lessonIndex === 0} onClick={() => moveLesson(-1)} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-bold text-foreground disabled:opacity-30">
                <ArrowLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button type="button" disabled={lessonIndex === lessons.length - 1} onClick={() => moveLesson(1)} className="inline-flex items-center gap-2 rounded-lg bg-foreground px-3 py-2 text-xs font-bold text-background disabled:opacity-30">
                Next lesson <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <section className="border-t border-border pb-12 pt-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">Further learning</p>
              <h2 className="mt-2 text-xl font-bold text-foreground">Curated free resources</h2>
              <p className="mt-2 text-xs text-muted-foreground">Independent resources for deeper study. Availability and course structure may change.</p>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {resources.map((resource) => (
                  <a key={resource.title} href={resource.href} target="_blank" rel="noreferrer" className="group rounded-xl border border-border p-4 transition hover:border-emerald-500/50 hover:bg-muted/30">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{resource.tag}</span>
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
