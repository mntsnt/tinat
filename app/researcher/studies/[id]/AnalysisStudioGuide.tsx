"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Search,
  Sparkles,
} from "lucide-react";

const lessons = [
  {
    id: "start",
    eyebrow: "Lesson 1",
    title: "Start with the research question",
    summary: "Choose the analysis that matches what you want to learn.",
    body: [
      "Before selecting a test, write the question in plain language: what relationship or difference are you investigating, and for whom?",
      "Identify the outcome (dependent variable) and explanatory variable(s) (independent variables). This separation prevents a technically valid result from answering the wrong question.",
      "Decide whether the goal is estimation (how large is the effect?), hypothesis testing (is there evidence against a null), prediction, or description.",
    ],
    terms: [
      ["Outcome", "The result or response being studied."],
      ["Exposure/predictor", "The variable that may be associated with or used to explain the outcome."],
      ["Hypothesis", "A precise, testable statement about a population."],
    ],
  },
  {
    id: "variables",
    eyebrow: "Lesson 2",
    title: "Understand variables and measurement",
    summary: "Know what kind of data each variable contains.",
    body: [
      "Nominal variables are categories with no meaningful order. Ordinal variables have an order but unequal or unknown intervals. Interval/ratio variables are numeric; ratio variables have a true zero.",
      "Check whether a response is genuinely numeric or merely coded as numbers. For example, a district code of 1, 2, or 3 should usually be treated as nominal.",
      "Match the summary and graph to the measurement level: counts and proportions for categorical data; median/IQR or mean/SD for numeric data depending on distribution.",
    ],
    terms: [
      ["Nominal", "Unordered categories, such as blood type or district."],
      ["Ordinal", "Ordered categories, such as low/medium/high."],
      ["Continuous", "A numeric measure that can take many values within a range."],
      ["Missing", "An absent observation; distinguish not answered from non-applicable."],
    ],
  },
  {
    id: "cleaning",
    eyebrow: "Lesson 3",
    title: "Clean data and assess quality",
    summary: "Protect the analysis from preventable errors.",
    body: [
      "Begin with a response-quality audit: duplicates, required fields, out-of-range values, implausible combinations, and inconsistent units.",
      "Document every exclusion and transformation. Never delete observations without a predefined, reproducible reason.",
      "If missingness is substantial, report how much is missing and consider whether it differs by respondent or variable. Do not silently treat missing as zero.",
    ],
    terms: [
      ["Data cleaning", "Reviewing and correcting data-quality issues while preserving a trace."],
      ["Recoding", "Mapping values to a new category or numeric representation."],
      ["Missing not at random", "A missingness mechanism related to unobserved or observed values themselves."],
    ],
  },
  {
    id: "describe",
    eyebrow: "Lesson 4",
    title: "Describe before testing",
    summary: "Use tables and plots to understand the sample.",
    body: [
      "Table 1-style summaries show participant characteristics and, when appropriate, comparisons by group. Report denominators so readers know missing or unavailable values.",
      "Choose plots that reveal the distribution rather than merely decorate it: bars for categories, histograms or dot plots for distributions, and box plots for compact group comparison.",
      "Inspect skew, extreme values, ties, and sparse categories before choosing a test.",
    ],
    terms: [
      ["Mean", "Arithmetic average; sensitive to extreme values."],
      ["Median", "Middle ordered value; more robust to extremes."],
      ["Standard deviation", "Typical spread around the mean."],
      ["Interquartile range", "Spread of the middle 50%: 75th minus 25th percentile."],
      ["Confidence interval", "A range of plausible population values under the method’s assumptions."],
    ],
  },
  {
    id: "association",
    eyebrow: "Lesson 5",
    title: "Compare groups and associations",
    summary: "Select tests from variables and assumptions.",
    body: [
      "For a categorical outcome and categorical predictor, contingency-table methods such as chi-square or Fisher’s exact test may be appropriate. Fisher’s exact test is especially useful for small 2×2 tables.",
      "For numeric outcomes across groups, compare means with suitable parametric or rank-based approaches, while checking independence and distribution assumptions.",
      "For a numeric outcome predicted by one or more variables, regression can estimate adjusted associations. Effect size and uncertainty matter alongside a p-value.",
    ],
    terms: [
      ["Chi-square test", "A test of association or goodness-of-fit using categorical frequencies."],
      ["Fisher’s exact test", "An exact test for small 2×2 contingency tables."],
      ["Regression", "A model estimating how outcome values relate to predictors."],
      ["Odds ratio", "The ratio of odds; commonly reported for logistic and 2×2 analyses."],
      ["Effect size", "A quantitative measure of magnitude, not merely statistical significance."],
    ],
  },
  {
    id: "inferential",
    eyebrow: "Lesson 6",
    title: "Interpret inference responsibly",
    summary: "Separate evidence from proof.",
    body: [
      "A p-value is the probability of results at least as extreme as observed, assuming the null and model assumptions; it is not the probability that the null is true.",
      "Report estimate, uncertainty, effect size, sample size, and assumptions. “Not significant” does not prove no effect.",
      "Multiple comparisons increase false-positive risk. Pre-specify primary outcomes and avoid treating every exploratory result as confirmatory.",
    ],
    terms: [
      ["Null hypothesis", "Usually a statement of no difference or no association."],
      ["Alpha", "The pre-set threshold used to define statistical evidence; often 0.05."],
      ["Type I error", "Rejecting a true null hypothesis (false positive)."],
      ["Type II error", "Failing to reject a false null (false negative)."],
      ["Power", "The probability of detecting an effect of a specified size, given the design and sample size."],
    ],
  },
  {
    id: "workflow",
    eyebrow: "Lesson 7",
    title: "Use Analysis Studio safely",
    summary: "Follow a repeatable analysis workflow.",
    body: [
      "1. Confirm the response count and exclusions. 2. Define variables and operationalizations. 3. Create descriptive summaries. 4. Inspect assumptions and data patterns. 5. Run the planned inferential analysis.",
      "Use filters deliberately and keep the filtered versus raw sample counts visible. Do not change filters repeatedly until a desired p-value appears.",
      "Export figures and tables only after labels, units, denominators, and footnotes are clear. Preserve a copy of the analysis settings for reproducibility.",
    ],
    terms: [
      ["Operationalization", "How an abstract concept is measured or coded in variables."],
      ["Filter", "A rule that includes or excludes records from an analysis."],
      ["Reproducibility", "The ability to obtain the same result using the same data and procedures."],
      ["Sensitivity analysis", "Repeating analysis under reasonable alternative assumptions."],
    ],
  },
  {
    id: "report",
    eyebrow: "Lesson 8",
    title: "Report and communicate",
    summary: "Make the analysis understandable and auditable.",
    body: [
      "Write the data source and dates, included/excluded records, variable definitions, descriptive statistics, statistical methods, assumptions, effect estimates, confidence intervals, p-values, and limitations.",
      "Use precise labels and accessible charts. A reader should not need the software screen to understand the table or figure.",
      "Avoid causal language unless the design supports it. Association and prediction are not automatically causation.",
    ],
    terms: [
      ["Confounding", "A third variable associated with both exposure and outcome that can distort an association."],
      ["Causation", "A design-supported claim that a change in one factor produces a change in another."],
      ["Limitations", "Constraints that could affect interpretation or generalizability."],
      ["Generalizability", "Extent to which findings may apply beyond the analyzed sample."],
    ],
  },
];

const resources = [
  {
    title: "OpenStax: Introductory Statistics 2e",
    description: "Free textbook covering data, probability, distributions, inference, and regression.",
    href: "https://openstax.org/details/books/introductory-statistics-2e",
  },
  {
    title: "Seeing Theory",
    description: "Brown University’s visual, interactive introduction to probability and statistics.",
    href: "https://seeing-theory.brown.edu",
  },
  {
    title: "Penn State STAT 200",
    description: "Free online course lessons on statistical reasoning and analysis.",
    href: "https://online.stat.psu.edu/stat200/",
  },
  {
    title: "UCLA OARC: Choosing a Statistical Test",
    description: "Practical guidance for selecting analyses by variable and research question.",
    href: "https://stats.oarc.ucla.edu/other/mult-pkg/whatstat/",
  },
  {
    title: "Khan Academy: Statistics and Probability",
    description: "Free lessons and practice for foundational concepts.",
    href: "https://www.khanacademy.org/math/statistics-probability",
  },
  {
    title: "JASP",
    description: "Free, open-source statistical software for visualization and inference.",
    href: "https://jasp-stats.org/",
  },
];

export function AnalysisStudioGuide({ studyId }: { studyId: string }) {
  const [query, setQuery] = useState("");
  const [activeLesson, setActiveLesson] = useState(lessons[0].id);

  const visibleLessons = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return lessons;
    return lessons.filter((lesson) =>
      [lesson.title, lesson.summary, lesson.body.join(" "), lesson.terms.flat().join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    );
  }, [query]);

  const lesson = lessons.find((item) => item.id === activeLesson) ?? lessons[0];

  return (
    <main className="h-full overflow-y-auto bg-muted/10">
      <div className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">
        <div className="overflow-hidden rounded-2xl border border-emerald-500/20 bg-card shadow-sm">
          <div className="relative overflow-hidden border-b border-border bg-[radial-gradient(circle_at_top_right,_rgba(16,185,129,.18),_transparent_45%),linear-gradient(135deg,_rgba(6,78,59,.08),_transparent)] px-5 py-7 sm:px-8">
            <div className="max-w-3xl">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
                <GraduationCap className="h-4 w-4" />
                Analysis Studio Guide
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Learn statistics by doing rigorous analysis
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
                A practical, terminology-first guide for choosing methods, understanding outputs,
                reporting responsibly, and using Tinat Analysis Studio.
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className="border-b border-border bg-muted/20 p-3 lg:border-b-0 lg:border-r">
              <label className="relative block">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search guide"
                  className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                />
              </label>
              <div className="mt-3 space-y-1">
                {visibleLessons.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveLesson(item.id)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition ${
                      activeLesson === item.id
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {item.eyebrow}
                    </span>
                    <span className="mt-0.5 block text-xs font-semibold">{item.title}</span>
                  </button>
                ))}
                {visibleLessons.length === 0 && (
                  <p className="px-2 py-4 text-xs text-muted-foreground">No lessons match this search.</p>
                )}
              </div>
            </aside>

            <article className="min-w-0 p-5 sm:p-8">
              <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">
                    {lesson.eyebrow}
                  </p>
                  <h2 className="mt-2 text-xl font-bold text-foreground sm:text-2xl">{lesson.title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{lesson.summary}</p>
                </div>
                <Link
                  href={`/researcher/studies/${studyId}?view=visualizations`}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <BarChart3 className="h-4 w-4" />
                  Open Analysis Studio
                </Link>
              </div>

              <div className="mt-6 space-y-4">
                {lesson.body.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-7 text-foreground/85">
                    {paragraph}
                  </p>
                ))}
              </div>

              <section className="mt-8">
                <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <BookOpen className="h-4 w-4 text-emerald-600" />
                  Terms in this lesson
                </h3>
                <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                  {lesson.terms.map(([term, definition]) => (
                    <div key={term} className="rounded-xl border border-border bg-muted/20 p-4">
                      <dt className="text-sm font-bold text-foreground">{term}</dt>
                      <dd className="mt-1 text-xs leading-5 text-muted-foreground">{definition}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="mt-8 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Studio check
                </h3>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  Before moving to inferential output, verify that the sample count, exclusions,
                  variable roles, coding, and missing-data rules match this lesson’s decisions.
                </p>
              </section>
            </article>
          </div>

          <section className="border-t border-border p-5 sm:p-8">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-foreground">Curated free learning resources</h2>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Open educational resources for deeper study. Availability and course structure can change.
            </p>
            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {resources.map((resource) => (
                <a
                  key={resource.title}
                  href={resource.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group rounded-xl border border-border bg-card p-4 transition hover:border-emerald-500/50 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-bold text-foreground">{resource.title}</h3>
                    <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-emerald-600" />
                  </div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{resource.description}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    Open resource <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </a>
              ))}
            </div>
            <p className="mt-5 flex items-center gap-2 text-[11px] text-muted-foreground">
              <ArrowUpRight className="h-3.5 w-3.5" />
              External resources are independently maintained; always verify edition and methodology.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
