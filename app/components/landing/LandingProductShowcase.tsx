"use client";

import { useState } from "react";
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  ClipboardList,
  FileText,
  FolderKanban,
  MapPin,
  MessageCircleQuestion,
  Microscope,
  Search,
  Users,
} from "lucide-react";
import { TinatLogo } from "../ui/TinatLogo";

type FeatureId = "studies" | "analysis" | "projects" | "field" | "ask" | "forms";

const FEATURES: Array<{
  id: FeatureId;
  label: string;
  title: string;
  description: string;
  icon: typeof Microscope;
}> = [
  {
    id: "studies",
    label: "Studies",
    title: "Research overview",
    description: "Track study activity and response collection in one place.",
    icon: Microscope,
  },
  {
    id: "analysis",
    label: "Analysis",
    title: "Study analysis",
    description: "Clean response cohorts and explore descriptive summaries, tests, regression, charts, and exports.",
    icon: ChartNoAxesCombined,
  },
  {
    id: "projects",
    label: "Projects",
    title: "Team workspace",
    description: "Coordinate tasks, milestones, and collaborators.",
    icon: FolderKanban,
  },
  {
    id: "field",
    label: "Field work",
    title: "Field collection",
    description: "Monitor enumerator assignments and compensation.",
    icon: MapPin,
  },
  {
    id: "ask",
    label: "Tinat Ask",
    title: "Research Q&A",
    description: "Manage questions and share useful answers.",
    icon: MessageCircleQuestion,
  },
  {
    id: "forms",
    label: "Forms",
    title: "Form responses",
    description: "Review standalone form submissions at a glance.",
    icon: ClipboardList,
  },
];

const METRICS: Record<FeatureId, Array<{ label: string; value: string; detail: string }>> = {
  studies: [
    { label: "Active studies", value: "3", detail: "Currently collecting" },
    { label: "Responses", value: "248", detail: "Across your studies" },
    { label: "Research projects", value: "2", detail: "1 needs attention" },
  ],
  analysis: [
    { label: "Analysis cohort", value: "186", detail: "Complete-case responses" },
    { label: "Table 1 variables", value: "12", detail: "Descriptive summaries" },
    { label: "Supported outputs", value: "6+", detail: "Charts, tests & exports" },
  ],
  projects: [
    { label: "Team members", value: "6", detail: "Across 2 institutions" },
    { label: "Open tasks", value: "9", detail: "3 due this week" },
    { label: "Milestones", value: "4/6", detail: "2 completed" },
  ],
  field: [
    { label: "Assignments", value: "12", detail: "Across 4 locations" },
    { label: "Interviews", value: "73", detail: "This collection period" },
    { label: "Approved pay", value: "8,400 ETB", detail: "Ready for review" },
  ],
  ask: [
    { label: "Questions", value: "24", detail: "Across your sessions" },
    { label: "Answered", value: "18", detail: "75% response rate" },
    { label: "Public answers", value: "9", detail: "Visible on your profile" },
  ],
  forms: [
    { label: "Submissions", value: "132", detail: "Community feedback form" },
    { label: "Completion rate", value: "91%", detail: "Average across forms" },
    { label: "Active forms", value: "4", detail: "2 shared by link" },
  ],
};

const WORKSPACE_LINKS: Array<{ id: FeatureId; label: string; icon: typeof Microscope }> = [
  { id: "studies", label: "Studies", icon: Microscope },
  { id: "analysis", label: "Analysis", icon: ChartNoAxesCombined },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "field", label: "Field collection", icon: MapPin },
  { id: "ask", label: "Tinat Ask", icon: MessageCircleQuestion },
  { id: "forms", label: "Tinat Forms", icon: ClipboardList },
];

function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background p-3 sm:p-4">
      <p className="text-[10px] font-medium leading-tight text-muted-foreground sm:text-[11px]">{label}</p>
      <p className="mt-1 whitespace-nowrap text-lg font-semibold tracking-tight text-foreground sm:text-2xl">{value}</p>
      <p className="mt-1 text-[9px] leading-snug text-muted-foreground sm:text-[10px]">{detail}</p>
    </div>
  );
}

function StudiesPanel() {
  const studies = [
    { title: "Maternal health service utilization", category: "Maternal health", responses: "86", target: "120", progress: "72%" },
    { title: "Community knowledge of hypertension", category: "Public health", responses: "104", target: "150", progress: "69%" },
    { title: "Health worker training needs", category: "Medical education", responses: "58", target: "80", progress: "73%" },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h4 className="text-sm font-semibold text-foreground">Recent studies</h4>
          <p className="mt-0.5 text-[11px] text-muted-foreground">A quick view of your active research</p>
        </div>
        <button type="button" className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[11px] text-muted-foreground">
          <Search className="h-3.5 w-3.5" /> Search
        </button>
      </div>
      <div className="divide-y divide-border">
        {studies.map((study) => (
          <div key={study.title} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground sm:text-sm">{study.title}</p>
              <p className="mt-1 text-[10px] text-muted-foreground">{study.category} <span aria-hidden="true">·</span> Active</p>
              <div className="mt-2 h-1.5 w-full max-w-64 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-foreground/70" style={{ width: study.progress }} />
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-foreground">{study.responses}<span className="font-normal text-muted-foreground"> / {study.target}</span></p>
              <p className="mt-1 text-[10px] text-muted-foreground">responses</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnalysisPanel() {
  const bars = [
    { label: "May 12", height: "36%" },
    { label: "May 19", height: "56%" },
    { label: "May 26", height: "48%" },
    { label: "Jun 02", height: "76%" },
    { label: "Jun 09", height: "64%" },
    { label: "Jun 16", height: "92%" },
    { label: "Jun 23", height: "80%" },
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(190px,0.8fr)]">
      <div className="rounded-lg border border-border bg-background p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-foreground">Response trend</h4>
            <p className="mt-1 text-[11px] text-muted-foreground">Community health survey · last 7 weeks</p>
          </div>
          <span className="rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground">Weekly</span>
        </div>
        <div role="img" aria-label="Bar chart showing responses increasing over seven weeks" className="mt-5 flex h-32 items-end justify-between gap-2 border-b border-border px-1">
          {bars.map((bar, index) => (
            <div key={bar.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
              <div className={`w-full max-w-8 rounded-t-sm ${index === 5 ? "bg-foreground/80" : "bg-muted-foreground/25"}`} style={{ height: bar.height }} />
              <span className="whitespace-nowrap text-[9px] text-muted-foreground">{bar.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-lg border border-border bg-background p-4 sm:p-5">
        <h4 className="text-sm font-semibold text-foreground">Participant reach</h4>
        <p className="mt-1 text-[11px] text-muted-foreground">Responses by region</p>
        <div className="mt-4 space-y-3">
          {[
            ["Addis Ababa", "46%", "w-[46%]"],
            ["Oromia", "31%", "w-[31%]"],
            ["Amhara", "23%", "w-[23%]"],
          ].map(([label, value, width]) => (
            <div key={label}>
              <div className="mb-1 flex justify-between text-[10px]">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium text-foreground">{value}</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted">
                <div className={`h-1.5 rounded-full bg-foreground/70 ${width}`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProjectsPanel() {
  const columns = [
    { title: "To do", count: 3, tasks: ["Review ethics submission", "Prepare field protocol"] },
    { title: "In progress", count: 2, tasks: ["Clean survey responses", "Draft methods section"] },
    { title: "Completed", count: 4, tasks: ["Finalize questionnaire", "Confirm study team"] },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {columns.map((column) => (
        <div key={column.title} className="rounded-lg border border-border bg-background p-3">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-foreground">{column.title}</h4>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{column.count}</span>
          </div>
          <div className="space-y-2">
            {column.tasks.map((task) => (
              <div key={task} className="rounded-md border border-border bg-card p-3">
                <p className="text-[11px] font-medium leading-relaxed text-foreground">{task}</p>
                <div className="mt-3 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Jun 28</span>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted font-semibold">ML</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function FieldPanel() {
  const assignments = [
    { place: "Bole Sub-city", role: "Household health survey", collected: "24 / 35", rate: "120 ETB / interview" },
    { place: "Adama Town", role: "Maternal health follow-up", collected: "18 / 25", rate: "150 ETB / interview" },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="border-b border-border px-4 py-3">
        <h4 className="text-sm font-semibold text-foreground">Field assignments</h4>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Collection progress and approved compensation</p>
      </div>
      <div className="divide-y divide-border">
        {assignments.map((assignment) => (
          <div key={assignment.place} className="flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold text-foreground">{assignment.place}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{assignment.role}</p>
            </div>
            <div className="flex items-center gap-5">
              <div>
                <p className="text-[10px] text-muted-foreground">Interviews</p>
                <p className="mt-1 text-xs font-semibold text-foreground">{assignment.collected}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Compensation</p>
                <p className="mt-1 text-xs font-semibold text-foreground">{assignment.rate}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AskPanel() {
  const questions = [
    { question: "How did you choose the study population?", from: "Public health student", status: "Needs reply" },
    { question: "Could you share advice on planning a field survey?", from: "Research colleague", status: "Answered" },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h4 className="text-sm font-semibold text-foreground">Recent questions</h4>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Your public research Q&amp;A inbox</p>
        </div>
        <span className="rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground">2 new</span>
      </div>
      <div className="divide-y divide-border">
        {questions.map((item) => (
          <div key={item.question} className="flex items-start gap-3 px-4 py-4">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <MessageCircleQuestion className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium leading-relaxed text-foreground">{item.question}</p>
              <p className="mt-1.5 text-[10px] text-muted-foreground">From {item.from}</p>
            </div>
            <span className="hidden shrink-0 rounded-md bg-muted px-2 py-1 text-[10px] text-muted-foreground sm:block">{item.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FormsPanel() {
  const responses = [
    { label: "Form submission", time: "Today, 10:42 AM", status: "Complete" },
    { label: "Form submission", time: "Today, 9:18 AM", status: "Complete" },
    { label: "Form submission", time: "Yesterday, 4:06 PM", status: "Reviewed" },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h4 className="text-sm font-semibold text-foreground">Community feedback form</h4>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Standalone form · responses stay separate from studies</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground"><CircleDot className="h-3 w-3" /> Collecting</span>
      </div>
      <div className="divide-y divide-border">
        {responses.map((response, index) => (
          <div key={`${response.time}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">{response.label}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">{response.time}</p>
              </div>
            </div>
            <span className="shrink-0 text-[10px] text-muted-foreground">{response.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FeaturePanel({ feature }: { feature: FeatureId }) {
  switch (feature) {
    case "analysis":
      return <AnalysisPanel />;
    case "projects":
      return <ProjectsPanel />;
    case "field":
      return <FieldPanel />;
    case "ask":
      return <AskPanel />;
    case "forms":
      return <FormsPanel />;
    default:
      return <StudiesPanel />;
  }
}

export function LandingProductShowcase() {
  const [activeFeature, setActiveFeature] = useState<FeatureId>("studies");
  const currentFeature = FEATURES.find((feature) => feature.id === activeFeature) ?? FEATURES[0];
  const CurrentIcon = currentFeature.icon;

  return (
    <section
      aria-labelledby="product-showcase-heading"
      className="border-b border-border bg-card/30 py-14 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl space-y-7 px-4 sm:px-6 lg:px-8 sm:space-y-8">
        <div className="mx-auto max-w-3xl space-y-3 text-center">
          <span className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1 text-[11px] font-semibold text-muted-foreground">
            <Activity className="h-3.5 w-3.5" />
            A look inside Tinat
          </span>
          <h2 id="product-showcase-heading" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
            See Tinat in action
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Explore the tools researchers and participants use to organize studies, analyze data, and work together.
          </p>
        </div>

        <div className="flex justify-start overflow-x-auto pb-1 sm:justify-center">
          <div role="group" aria-label="Preview Tinat features" className="flex min-w-max gap-1.5 rounded-lg border border-border bg-muted/50 p-1">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              const selected = feature.id === activeFeature;
              return (
                <button
                  key={feature.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveFeature(feature.id)}
                  className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors sm:px-3.5 ${
                    selected
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-background/70 hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {feature.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          className="select-none overflow-hidden rounded-xl border border-border bg-background shadow-2xl shadow-black/10"
        >
          <div className="flex h-12 items-center justify-between gap-3 border-b border-border bg-card/60 px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <TinatLogo size={20} variant="color" />
              <span className="truncate text-xs font-semibold text-foreground">Research workspace</span>
            </div>
            <span className="shrink-0 rounded-md border border-border bg-background px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-[10px]">
              Sample workspace
            </span>
          </div>

          <div className="grid min-h-[470px] lg:grid-cols-[210px_minmax(0,1fr)]">
            <aside className="hidden border-r border-border bg-card/30 p-4 lg:flex lg:flex-col">
              <div className="mb-5 flex items-center gap-2 border-b border-border pb-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Users className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-foreground">Research workspace</p>
                  <p className="text-[10px] text-muted-foreground">Ethiopia · Demo</p>
                </div>
              </div>
              <p className="mb-2 px-2 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Workspace</p>
              <nav aria-label="Sample workspace features" className="space-y-1">
                {WORKSPACE_LINKS.map((item) => {
                  const Icon = item.icon;
                  const selected = item.id === activeFeature;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActiveFeature(item.id)}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-[11px] font-medium transition-colors ${
                        selected ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="mt-auto border-t border-border pt-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-[10px] font-semibold text-background">HB</div>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-foreground">Hana Bekele</p>
                    <p className="text-[10px] text-muted-foreground">Researcher · sample profile</p>
                  </div>
                </div>
              </div>
            </aside>

            <div className="min-w-0 p-4 sm:p-6 lg:p-7">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="mb-1 inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <CurrentIcon className="h-3 w-3" />
                    {currentFeature.label}
                  </p>
                  <h3 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">{currentFeature.title}</h3>
                  <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-muted-foreground sm:text-xs">{currentFeature.description}</p>
                </div>
                <div className="hidden shrink-0 items-center gap-2 sm:flex">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground text-[10px] font-semibold text-background">HB</span>
                  <span className="text-[11px] font-medium text-foreground">Hana Bekele</span>
                </div>
              </div>

              <div className="mb-4 grid grid-cols-3 gap-2.5 sm:gap-3">
                {METRICS[activeFeature].map((metric) => (
                  <MetricCard key={metric.label} {...metric} />
                ))}
              </div>

              <div
                role="group"
                aria-label={`${currentFeature.label} sample interface`}
                className="transition-opacity duration-200"
              >
                <FeaturePanel feature={activeFeature} />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <CheckCircle2 className="h-3 w-3" />
                  Illustrative sample data
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                  Preview feature <ChevronRight className="h-3 w-3" />
                </span>
              </div>
            </div>
          </div>
        </div>
        <p className="mx-auto max-w-3xl text-center text-[10px] leading-relaxed text-muted-foreground">
          This interactive preview uses sample information for Hana Bekele. It is not a live account or platform data.
        </p>
      </div>
    </section>
  );
}
