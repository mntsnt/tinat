import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink } from "./components/ui/Button";
import {
  ArrowRight,
  Stethoscope,
  Coins,
  Activity,
  HeartPulse,
  Brain,
  Baby,
  Apple,
  Dna,
  GraduationCap,
  MapPin,
  CheckCircle2,
  Users,
  BookOpen,
  FolderKanban,
  ClipboardList,
  MessageCircleQuestion,
  Wrench,
} from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HEALTH_CATEGORIES } from "@/lib/healthCategories";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { REGISTERED_USER_WHERE } from "@/lib/users/registeredUsers";
import { LandingFaq } from "./components/landing/LandingFaq";
import { ViewDemoButton } from "./components/landing/ViewDemoButton";
import { LandingProductShowcase } from "./components/landing/LandingProductShowcase";
import { StudyDescription } from "@/app/components/ui/StudyDescription";
import {
  FadeIn,
  StaggerContainer,
  StaggerItem,
  HoverScale,
  FloatingCard,
  AnimatedNumber,
  InteractiveTiltDeck,
} from "./components/landing/LandingMotion";

type FeaturedStudy = Prisma.StudyGetPayload<{
  include: { _count: { select: { responses: true; questions: true } } };
}>;

export const metadata: Metadata = {
  title: {
    absolute: "Tinat — Health Research & Data Collection in Ethiopia",
  },
  alternates: {
    canonical: "/",
    languages: {
      en: "/",
    },
  },
  openGraph: {
    url: "/",
  },
};

export default async function Home() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  let stats: { totalUsers: number; totalResponses: number } | null = null;
  let featuredStudy: FeaturedStudy | null = null;

  try {
    const [users, responses, study] = await Promise.all([
      prisma.user.count({ where: REGISTERED_USER_WHERE }),
      prisma.response.count({ where: { study: NON_FORM_STUDY_WHERE } }),
      prisma.study.findFirst({
        where: { status: "ACTIVE", isPrivate: false, ...NON_FORM_STUDY_WHERE },
        orderBy: { responses: { _count: "desc" } },
        include: {
          _count: { select: { responses: true, questions: true } },
        },
      }),
    ]);
    stats = {
      totalUsers: users,
      totalResponses: responses,
    };
    featuredStudy = study;
  } catch (err) {
    console.error("Could not load dynamic landing page stats:", err);
  }

  const healthDomains = [
    { category: "Public Health", icon: Activity },
    { category: "Clinical Research", icon: Stethoscope },
    { category: "Epidemiology & Biostatistics", icon: HeartPulse },
    { category: "Mental & Behavioral Health", icon: Brain },
    { category: "Nutrition & Dietetics", icon: Apple },
    { category: "Maternal & Child Health", icon: Baby },
    { category: "Infectious Diseases", icon: Dna },
    { category: "Medical Education & Training", icon: GraduationCap },
  ];

  return (
    <div className="flex flex-col flex-1 bg-background text-foreground overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative isolate overflow-hidden border-b border-border bg-gradient-to-b from-muted/40 via-background to-background pt-12 pb-14 sm:pt-16 sm:pb-18 lg:pt-20 lg:pb-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-40 h-[28rem] w-[28rem] rounded-full border border-border/50" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-[20rem] w-[20rem] rounded-full border border-border/50" />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
            {/* Left Column: Core Value Proposition */}
            <FadeIn direction="up" delay={0.05} distance={24} className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-sm border border-border bg-card/80 px-3 py-1 text-xs font-semibold text-muted-foreground shadow-xs">
                <Stethoscope className="h-3.5 w-3.5" />
                Tinat | Health Research &amp; Data Collection
              </div>

              <h1 className="max-w-xl text-3xl font-bold leading-[1.15] tracking-tight sm:text-4xl lg:text-5xl text-foreground">
                Publish health studies.
                <br />
                <span className="text-foreground">
                  Collect reliable data.
                </span>
              </h1>

              <p className="max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
                Run health surveys with verified participants across Ethiopia. Collect data online or in the field.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <ButtonLink
                  href="/researcher/studies/new"
                  size="lg"
                  className="group h-11 w-full rounded-sm bg-emerald-700 text-white hover:bg-emerald-800 px-6 text-sm font-semibold shadow-md shadow-emerald-900/10 sm:w-auto dark:bg-emerald-600 dark:hover:bg-emerald-700"
                >
                  Publish a Study
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </ButtonLink>
                <ButtonLink
                  href="/participant/studies"
                  variant="outline"
                  size="lg"
                  className="h-11 w-full rounded-sm border-border bg-card px-6 text-sm font-semibold hover:bg-muted sm:w-auto"
                >
                  Browse Studies
                </ButtonLink>
                <ViewDemoButton />
              </div>

              {/* Feature Chips */}
              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2">
                {[
                  "Ground Field Enumerators (ETB)",
                  "Collaborative Workspaces & Kanban",
                  "Independent Tinat Forms",
                  "Coded & Confidential Data",
                ].map((feature) => (
                  <span key={feature} className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60" />
                    {feature}
                  </span>
                ))}
              </div>
            </FadeIn>

            {/* Right Column: Active Study Snapshot Card */}
            <FloatingCard className="relative z-10" delay={0.12}>
              <div className="group rounded-md border border-border bg-card p-4 shadow-xl shadow-black/5 transition-all duration-300 hover:-translate-y-1 hover:border-border hover:shadow-2xl hover:shadow-black/10 sm:p-6">
                  <div className="mb-4 flex items-center gap-2 border-b border-border pb-3 sm:mb-5">
                    <div className="rounded-md bg-muted p-1.5 text-muted-foreground">
                      <Activity className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {featuredStudy ? "Featured Study on Tinat" : "Health Study Snapshot"}
                    </span>
                  </div>

                  {/* Visual Research Context Banner */}
                  <div className="relative h-36 sm:h-40 w-full overflow-hidden rounded-md mb-4 border border-border/80 shadow-2xs">
                    <Image
                      src="/researcher-hero.png"
                      alt="Clinical researcher reviewing epidemiological health data"
                      fill
                      priority
                      sizes="(max-width: 768px) 100vw, 550px"
                      className="object-cover object-top transition-transform duration-700 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white pointer-events-none">
                      <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-black/70 backdrop-blur-xs px-2.5 py-0.5 rounded shadow-2xs">
                        {featuredStudy?.category || "Medical Research"}
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-medium bg-black/50 backdrop-blur-xs px-2 py-0.5 rounded border border-white/10">
                        Verified Health Science
                      </span>
                    </div>
                  </div>

                  {featuredStudy ? (
                    <div className="space-y-4">
                      <div className="rounded-md border border-border bg-muted/40 p-4 sm:p-5">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                            {featuredStudy.category || "Public Health"}
                          </span>
                          <span className="text-xs font-semibold text-foreground">
                            {featuredStudy.rewardCredits > 0 ? `${featuredStudy.rewardCredits} Credits` : "Open Data"}
                          </span>
                        </div>
                        <p className="text-base font-semibold leading-snug text-foreground">
                          {featuredStudy.title}
                        </p>
                        <StudyDescription
                          content={featuredStudy.objective || featuredStudy.description || "Healthcare research study collecting participant responses on Tinat."}
                          className="mt-2 line-clamp-2 text-xs text-muted-foreground"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-lg bg-muted/50 border border-border p-3 text-center">
                          <p className="text-xl font-bold text-foreground">
                            {featuredStudy._count.responses}
                          </p>
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">
                            Responses
                          </p>
                        </div>
                        <div className="rounded-lg bg-muted/50 border border-border p-3 text-center">
                          <p className="text-xl font-bold text-foreground">
                            {featuredStudy._count.questions}
                          </p>
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">
                            Questions
                          </p>
                        </div>
                        <div className="rounded-lg bg-muted/50 border border-border p-3 text-center">
                          <p className="text-xl font-bold text-foreground">
                            ~{featuredStudy.estimatedMinutes || 5} min
                          </p>
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">
                            Est. Time
                          </p>
                        </div>
                        </div>

                      <ButtonLink
                        href={`/participant/studies/${featuredStudy.id}`}
                        variant="outline"
                        size="sm"
                        className="mt-1 w-full text-xs gap-1.5 hover:bg-muted hover:text-foreground hover:border-border"
                      >
                        View &amp; Answer Questionnaire <ArrowRight className="w-3.5 h-3.5" />
                      </ButtonLink>
                    </div>
                  ) : (
                    <div className="py-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-foreground">No active studies currently</p>
                      <p className="text-xs text-muted-foreground">Be the first to publish a health questionnaire.</p>
                      <ButtonLink href="/researcher/studies/new" size="sm">
                        Create Study
                      </ButtonLink>
                    </div>
                  )}
              </div>
            </FloatingCard>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="about-tinat"
        className="border-b border-border bg-card/40 py-10 sm:py-12"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2
            id="about-tinat"
            className="text-xl font-bold tracking-tight text-foreground sm:text-2xl"
          >
            One ecosystem for the research lifecycle
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Tinat brings study management, participant engagement, field operations,
            collaborative projects, literature discovery, learning resources,
            analysis, and research outputs into one platform. Researchers and
            institutions can organize work from study setup through collection
            and export, while participants and field teams have dedicated tools
            for engaging with research.
          </p>
          <div className="mt-6">
            <h3 className="text-base font-semibold text-foreground">
              AI-assisted research
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Tinat provides AI-assisted study and analysis workflows with Google
              Gemini or Groq where configured. Researchers should review AI output,
              follow study consent and ethics requirements, and avoid including
              participant identifiers in AI prompts.
            </p>
          </div>
        </div>
      </section>

      <LandingProductShowcase />

      <section className="border-b border-border bg-background py-14 lg:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              More than study collection
            </span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Explore the wider Tinat ecosystem
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Purpose-built tools support work before, during, and after data collection.
            </p>
          </div>

          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: FolderKanban,
                title: "Collaborative Projects",
                description: "Coordinate project work, tasks, milestones, literature, and team members.",
                href: "/projects",
              },
              {
                icon: BookOpen,
                title: "Literature Discovery",
                description: "Search research sources and save references for projects and studies.",
                href: "/researcher/literature",
              },
              {
                icon: GraduationCap,
                title: "Tinat Academy",
                description: "Learn research methods through open, practice-first modules and tools.",
                href: "/academy",
              },
              {
                icon: Wrench,
                title: "Research Tools",
                description: "Use statistical, sample-size, graph-building, and visualization tools.",
                href: "/research-tools",
              },
              {
                icon: ClipboardList,
                title: "Tinat Forms",
                description: "Create private link-based forms for collection outside the public study directory.",
                href: "/forms",
              },
              {
                icon: MessageCircleQuestion,
                title: "Tinat Ask",
                description: "Share a public or confidential research Q&A profile and respond to questions.",
                href: "/ask",
              },
            ].map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="group rounded-md border border-border bg-card p-5 shadow-xs transition-colors hover:bg-muted/40"
              >
                <item.icon className="h-5 w-5 text-muted-foreground" />
                <h3 className="mt-4 text-base font-bold text-foreground">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                  Explore <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-muted/20 py-14 lg:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Data analysis
            </span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              From responses to research findings
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Explore, clean, analyze, visualize, and export study data within the Tinat workflow.
            </p>
          </div>

          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: ClipboardList,
                title: "Clean the analysis cohort",
                description: "Review missing responses and temporary exclusions without deleting the underlying submissions.",
              },
              {
                icon: Activity,
                title: "Table 1 & descriptive summaries",
                description: "Generate manuscript-style cohort summaries and stratify variables for reporting.",
              },
              {
                icon: Dna,
                title: "Cross-tabs & group tests",
                description: "Explore cross-tabulations, chi-square and Fisher tests, odds ratios, and group comparisons.",
              },
              {
                icon: Brain,
                title: "Regression modeling",
                description: "Build supported logistic regression workflows and review crude and adjusted odds ratios.",
              },
              {
                icon: Wrench,
                title: "Charts & graph tools",
                description: "Create publication-oriented visuals and use dedicated graph-building and statistical tools.",
              },
              {
                icon: CheckCircle2,
                title: "Research-ready exports",
                description: "Export supported datasets for CSV, Excel, SPSS, R, Stata, and other research workflows.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-md border border-border bg-card p-5 shadow-xs"
              >
                <item.icon className="h-5 w-5 text-muted-foreground" />
                <h3 className="mt-4 text-base font-bold text-foreground">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </div>

          <p className="mx-auto mt-5 max-w-3xl text-center text-xs leading-relaxed text-muted-foreground">
            Analysis options depend on the study design and available responses. Researchers remain responsible for model appropriateness, interpretation, consent, and de-identification.
          </p>
        </div>
      </section>

      {/* Platform Activity Stats (shown once responses begin) */}
      {stats && stats.totalResponses > 0 && (
        <section className="relative z-10 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <FadeIn direction="up" delay={0.1} distance={20} className="rounded-md border border-border bg-card p-5 sm:p-6 shadow-xs">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-6">
              <div>
                <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  <AnimatedNumber value={stats.totalResponses} />
                </p>
                <p className="mt-1 text-xs font-semibold text-foreground">Responses Submitted</p>
                <p className="text-[11px] text-muted-foreground">Across all health questionnaires</p>
              </div>

              <div>
                <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  <AnimatedNumber value={stats.totalUsers} />
                </p>
                <p className="mt-1 text-xs font-semibold text-foreground">Members</p>
                <p className="text-[11px] text-muted-foreground">Researchers &amp; participants</p>
              </div>

              <div>
                <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  <AnimatedNumber value={HEALTH_CATEGORIES.length} />
                </p>
                <p className="mt-1 text-xs font-semibold text-foreground">Health Disciplines</p>
                <p className="text-[11px] text-muted-foreground">From epidemiology to clinical care</p>
              </div>
            </div>
          </FadeIn>
        </section>
      )}

      {/* How It Works for Researchers (3 Clean Steps) */}
      <section id="how-it-works" className="relative z-10 py-14 lg:py-18 bg-background border-b border-border scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <FadeIn direction="up" className="text-center space-y-2 max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              For Researchers
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              How it works
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base">
              Plan a study, gather responses, and move results into analysis in three steps.
            </p>
          </FadeIn>

          <StaggerContainer stagger={0.12} className="grid md:grid-cols-3 gap-6">
            {/* Step 1 */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="h-full rounded-md border border-border bg-card p-6 shadow-xs">
                  <div className="w-10 h-10 rounded-sm bg-muted text-muted-foreground flex items-center justify-center font-bold text-sm mb-4">
                    1
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-2">Set up your study</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Create questionnaires and protocols, add collaborators, and configure consent and collection workflows.
                  </p>
                </div>
              </HoverScale>
            </StaggerItem>

            {/* Step 2 */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="h-full rounded-md border border-border bg-card p-6 shadow-xs">
                  <div className="w-10 h-10 rounded-sm bg-muted text-muted-foreground flex items-center justify-center font-bold text-sm mb-4">
                    2
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-2">Collect responses</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Reach online participants who earn platform credits, or assign local enumerators to conduct in-person interviews with approved compensation.
                  </p>
                </div>
              </HoverScale>
            </StaggerItem>

            {/* Step 3 */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="h-full rounded-md border border-border bg-card p-6 shadow-xs">
                  <div className="w-10 h-10 rounded-sm bg-muted text-muted-foreground flex items-center justify-center font-bold text-sm mb-4">
                    3
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-2">Analyze &amp; export results</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Use study analysis and research tools, visualize findings, and export datasets for supported research formats.
                  </p>
                </div>
              </HoverScale>
            </StaggerItem>
          </StaggerContainer>
        </div>
      </section>

      {/* Two Study Pathways Section */}
      <section id="pathways" className="relative z-10 py-16 lg:py-20 bg-muted/20 border-b border-border scroll-mt-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <FadeIn direction="up" className="text-center space-y-2 max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Data Collection Modes
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Two ways to collect data
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base">
              Choose digital surveys for online participants or field collection for in-person interviews.
            </p>
          </FadeIn>

          <StaggerContainer stagger={0.15} className="grid md:grid-cols-2 gap-8">
            {/* Pathway 1: Digital Surveys */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="rounded-md border border-border bg-card p-6 sm:p-8 shadow-xs flex flex-col justify-between h-full">
                  <div>
                    <div className="relative h-48 w-full rounded-md overflow-hidden mb-6 border border-border/80 group">
                      <Image
                        src="/participant-study.png"
                        alt="Ethiopian participant answering health questionnaire on smartphone"
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white bg-black/70 backdrop-blur-xs px-2.5 py-1 rounded-sm shadow-2xs">
                          Online Participants
                        </span>
                        <span className="text-[11px] font-medium text-white/90 bg-black/40 backdrop-blur-xs px-2 py-0.5 rounded">
                          Self-Administered
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mb-5">
                      <div className="p-2.5 rounded-sm bg-muted text-muted-foreground">
                        <Coins className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-2.5 py-1 rounded-sm">
                        Online Participants
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-2">Digital Studies</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                      Best for surveys, academic theses, and clinical questionnaires answered on phones or computers.
                    </p>
                    <ul className="space-y-3 text-xs text-muted-foreground mb-8">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                        <span>Free to publish &mdash; no credit deposits or platform fees</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                        <span>Participants earn platform credits automatically for their time</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                        <span>Target by age, gender, or region to reach the participants you need</span>
                      </li>
                    </ul>
                  </div>
                  <ButtonLink
                    href="/researcher/studies/new"
                    className="w-full text-center justify-center"
                  >
                    Publish Online Study
                  </ButtonLink>
                </div>
              </HoverScale>
            </StaggerItem>

            {/* Pathway 2: Field Data Collection */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="rounded-md border border-border bg-card p-6 sm:p-8 shadow-xs flex flex-col justify-between h-full">
                  <div>
                    <div className="relative h-48 w-full rounded-md overflow-hidden mb-6 border border-border/80 group">
                      <Image
                        src="/field-collector.png"
                        alt="Field enumerator conducting health survey in community"
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white bg-black/70 backdrop-blur-xs px-2.5 py-1 rounded-sm shadow-2xs">
                          Field Enumerators
                        </span>
                        <span className="text-[11px] font-medium text-white/90 bg-black/40 backdrop-blur-xs px-2 py-0.5 rounded">
                          In-Person &bull; Community Field
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mb-5">
                      <div className="p-2.5 rounded-sm bg-muted text-muted-foreground">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-2.5 py-1 rounded-sm">
                        Field Enumerators &bull; Paid in ETB
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-2">Field Data Collection</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                      Best for clinics, health posts, and communities where participants don&apos;t have smartphones or internet.
                    </p>
                    <ul className="space-y-3 text-xs text-muted-foreground mb-8">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                        <span>Assign trained enumerators to interview people face-to-face in local languages</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                        <span>Enumerators earn approved compensation in Ethiopian Birr (ETB)</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                        <span>Supports verbal consent recording directly on mobile</span>
                      </li>
                    </ul>
                  </div>
                  <ButtonLink
                    href="/researcher/studies/new"
                    variant="outline"
                    className="w-full hover:bg-muted text-center justify-center"
                  >
                    Create Field Study
                  </ButtonLink>
                </div>
              </HoverScale>
            </StaggerItem>
          </StaggerContainer>
        </div>
      </section>

      {/* Health Categories */}
      <section id="disciplines" className="relative z-10 py-14 lg:py-18 bg-background border-b border-border scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <FadeIn direction="up" className="text-center space-y-2 max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Disciplines
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Health &amp; medical fields
            </h2>
            <p className="text-muted-foreground text-sm">
              Health and research fields supported by the Tinat study directory.
            </p>
          </FadeIn>

          <StaggerContainer stagger={0.06} className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {healthDomains.map((domain) => (
              <StaggerItem key={domain.category}>
                <HoverScale className="h-full">
                  <div className="flex items-center gap-3 rounded-md border border-border bg-card p-3.5 shadow-xs h-full">
                    <div className="p-2 rounded-lg bg-muted text-muted-foreground shrink-0">
                      <domain.icon className="w-4 h-4" />
                    </div>
                    <span className="font-semibold text-xs text-foreground">
                      {domain.category}
                    </span>
                  </div>
                </HoverScale>
              </StaggerItem>
            ))}
          </StaggerContainer>

          <FadeIn direction="up" delay={0.2} className="text-center pt-2">
            <Link
              href="/participant/studies"
              className="text-xs font-semibold text-foreground hover:underline inline-flex items-center gap-1"
            >
              Browse all {HEALTH_CATEGORIES.length} health categories <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </FadeIn>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      {/* Tinat Academy Feature Section */}
      <section className="relative z-10 py-16 lg:py-24 bg-gradient-to-b from-muted/30 via-background to-muted/20 border-y border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
            <span className="inline-flex items-center gap-2 rounded-sm border border-border bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
              <GraduationCap className="h-4 w-4 text-muted-foreground" />
              TINAT ACADEMY • OPEN HEALTH RESEARCH EDUCATION
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Learn to conduct world-class health research in Africa.
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
              A public, practice-first learning environment for medical, public health, and epidemiological research. Free and open to all students, clinicians, and researchers without mandatory sign-in.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-10">
            <div className="rounded-md border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="h-10 w-10 rounded-sm bg-muted flex items-center justify-center text-muted-foreground mb-4 font-bold text-sm">
                01
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">Practice-First Curriculum</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                From formulating PICO hypotheses to biostatistics, epidemiological design, and WHO ethical review standards.
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="h-10 w-10 rounded-sm bg-muted flex items-center justify-center text-muted-foreground mb-4 font-bold text-sm">
                02
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">Embedded Live Tools</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Live Sample Size &amp; Statistical Calculators built directly into lessons with real Ethiopian epidemiological scenarios.
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="h-10 w-10 rounded-sm bg-muted flex items-center justify-center text-muted-foreground mb-4 font-bold text-sm">
                03
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">Instant Mastery Feedback</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Pass interactive module quizzes to test your understanding, review mistakes, and celebrate milestone achievements.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <ButtonLink
              href="/academy"
              size="lg"
              className="h-11 rounded-sm px-7 font-semibold shadow-sm"
            >
              Start Learning Now
              <ArrowRight className="ml-2 h-4 w-4" />
            </ButtonLink>
            <ButtonLink
              href="/academy#curriculum"
              variant="outline"
              size="lg"
              className="h-11 rounded-sm border-border bg-card px-7 font-semibold hover:bg-muted"
            >
              Browse Syllabus (13 Modules)
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <FadeIn direction="up" distance={20}>
        <LandingFaq />
      </FadeIn>

      {/* Final Call to Action */}
      <section className="relative z-10 py-16 lg:py-20 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <FadeIn direction="up" distance={28}>
            <InteractiveTiltDeck className="relative overflow-hidden rounded-md border border-border bg-card">
              <div className="grid lg:grid-cols-12 items-center">
                <div className="p-8 sm:p-12 lg:col-span-7 space-y-6">
                  <span className="inline-flex items-center gap-2 rounded-sm border border-border bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                    <Users className="h-3.5 w-3.5" />
                    Ethiopian Medical &amp; Public Health Community
                  </span>
                  <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-foreground">
                    Ready to move your research forward?
                  </h2>
                  <p className="text-muted-foreground text-sm sm:text-base leading-relaxed max-w-xl">
                    Set up a study or project, engage participants or field teams, discover literature, and organize your next research step.
                  </p>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                    <ButtonLink
                      href="/researcher/studies/new"
                      size="lg"
                      className="h-11 rounded-sm px-6 font-semibold shadow-sm text-center justify-center"
                    >
                      Publish a Study
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </ButtonLink>
                    <ButtonLink
                      href="/participant/studies"
                      variant="outline"
                      size="lg"
                      className="h-11 rounded-sm border-border bg-card px-6 font-semibold hover:bg-muted text-center justify-center"
                    >
                      Browse Active Studies
                    </ButtonLink>
                  </div>
                </div>
                <div className="relative h-64 sm:h-80 lg:h-full lg:min-h-[380px] lg:col-span-5 overflow-hidden">
                  <Image
                    src="/collaborative-team.jpg"
                    alt="Ethiopian medical researchers and public health collaborators"
                    fill
                    className="object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-card via-card/30 to-transparent" />
                </div>
              </div>
            </InteractiveTiltDeck>
          </FadeIn>
        </div>
      </section>
    </div>
  );
}
