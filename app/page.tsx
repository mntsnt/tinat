import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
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
  PlayCircle,
} from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { HEALTH_CATEGORIES } from "@/lib/healthCategories";
import { LandingFaq } from "./components/landing/LandingFaq";
import { PromoVideoPlayer } from "./components/landing/PromoVideoPlayer";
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
    absolute: "Tinat — Collect & Analyze Health Research Data",
  },
  description:
    "Tinat helps researchers collect reliable study data online or in the field and analyze it directly with Table 1, χ², t-tests, ANOVA, correlation, and logistic regression.",
  alternates: {
    canonical: "/",
    languages: {
      en: "/",
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Tinat",
    url: "/",
    title: "Tinat — Collect & Analyze Health Research Data",
    description:
      "Collect reliable study data online or in the field and analyze Table 1, hypothesis tests, and Odds Ratios directly on Tinat.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tinat — Collect & Analyze Health Research Data",
    description:
      "Collect reliable study data online or in the field and analyze Table 1, hypothesis tests, and Odds Ratios directly on Tinat.",
  },
};

export default async function Home() {
  let stats: { totalUsers: number; activeStudies: number; totalResponses: number } | null = null;
  let featuredStudy: FeaturedStudy | null = null;

  try {
    const [users, active, responses, study] = await Promise.all([
      prisma.user.count(),
      prisma.study.count({ where: { status: "ACTIVE", isPrivate: false } }),
      prisma.response.count(),
      prisma.study.findFirst({
        where: { status: "ACTIVE", isPrivate: false },
        orderBy: { responses: { _count: "desc" } },
        include: {
          _count: { select: { responses: true, questions: true } },
        },
      }),
    ]);
    stats = {
      totalUsers: users,
      activeStudies: active,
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
      <section className="relative isolate overflow-hidden border-b border-border bg-gradient-to-b from-emerald-50/60 via-background to-background pt-12 pb-14 dark:from-emerald-950/20 sm:pt-16 sm:pb-18 lg:pt-20 lg:pb-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-40 h-[28rem] w-[28rem] rounded-full border border-emerald-900/[0.06] dark:border-emerald-100/[0.06]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-[20rem] w-[20rem] rounded-full border border-emerald-900/[0.06] dark:border-emerald-100/[0.06]" />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
            {/* Left Column: Core Value Proposition */}
            <FadeIn direction="up" delay={0.05} distance={24} className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-sm border border-emerald-700/15 bg-white/80 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-xs dark:border-emerald-300/20 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Stethoscope className="h-3.5 w-3.5" />
                Tinat | Collect &amp; Analyze Health Research
              </div>

              <h1 className="max-w-xl text-3xl font-bold leading-[1.15] tracking-tight sm:text-4xl lg:text-5xl text-foreground">
                Collect study data.
                <br />
                <span className="text-emerald-700 dark:text-emerald-400">
                  Analyze every result.
                </span>
              </h1>

              <p className="max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
                Run health surveys online or in the field across Ethiopia, clean cohorts, and analyze Table 1, χ², t-tests, ANOVA, and Odds Ratios directly on Tinat.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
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
              </div>

              <div>
                <a
                  href="#platform-video"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
                >
                  <PlayCircle className="h-4 w-4" />
                  Watch platform walkthrough
                </a>
              </div>

              {/* Feature Chips */}
              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2">
                {[
                  "Built-in Biostatistics (t-test, ANOVA, Regression)",
                  "Table 1 & Cohort Data Cleaning",
                  "Ground Field Enumerators & QR Sharing",
                  "Coded & Confidential Data",
                ].map((feature) => (
                  <span key={feature} className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                    {feature}
                  </span>
                ))}
              </div>
            </FadeIn>

            {/* Right Column: Active Study Snapshot Card */}
            <FloatingCard className="relative z-10" delay={0.12}>
              <div className="group rounded-md border border-emerald-900/10 bg-card p-4 shadow-xl shadow-emerald-950/[0.05] transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/30 hover:shadow-2xl hover:shadow-emerald-950/[0.08] sm:p-6 dark:border-emerald-100/10">
                  <div className="mb-4 flex flex-col gap-2 border-b border-border pb-3 sm:mb-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <div className="rounded-md bg-emerald-500/10 p-1.5 text-emerald-700 dark:text-emerald-400">
                        <Activity className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Live Study on Tinat
                      </span>
                    </div>
                    <span className="inline-flex self-start items-center gap-1.5 rounded-sm bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 sm:self-auto dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse" />
                      Active &bull; Accepting Responses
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
                      <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-emerald-700/90 backdrop-blur-xs px-2.5 py-0.5 rounded shadow-2xs">
                        {featuredStudy?.category || "Medical Research"}
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-medium bg-black/50 backdrop-blur-xs px-2 py-0.5 rounded border border-white/10">
                        Verified Health Science
                      </span>
                    </div>
                  </div>

                  {featuredStudy ? (
                    <div className="space-y-4">
                      <div className="rounded-md border border-emerald-700/15 bg-emerald-50/50 p-4 dark:bg-emerald-950/20 sm:p-5">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                            {featuredStudy.category || "Public Health"}
                          </span>
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {featuredStudy.rewardCredits > 0 ? `${featuredStudy.rewardCredits} Credits` : "Open Data"}
                          </span>
                        </div>
                        <p className="text-base font-semibold leading-snug text-foreground">
                          {featuredStudy.title}
                        </p>
                        <p className="text-xs text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                          {featuredStudy.objective || featuredStudy.description || "Healthcare research study collecting participant responses on Tinat."}
                        </p>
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
                          <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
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
                        className="mt-1 w-full text-xs gap-1.5 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 dark:hover:bg-emerald-950/30"
                      >
                        View &amp; Answer Questionnaire <ArrowRight className="w-3.5 h-3.5" />
                      </ButtonLink>
                    </div>
                  ) : (
                    <div className="py-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-foreground">No active studies currently</p>
                      <p className="text-xs text-muted-foreground">Be the first to publish a health questionnaire.</p>
                      <ButtonLink href="/researcher/studies/new" size="sm" className="bg-emerald-700 text-white">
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
            What Tinat does
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Tinat is an end-to-end health research platform for Ethiopia where
            researchers collect study data and analyze it in one place.
            Publish studies, gather responses online, via QR codes, or through
            field enumerators, clean cohorts, generate Table 1 summaries, and run
            cross-tabs, group comparisons, and logistic regression directly in
            your study workspace—or export coded datasets anytime.
          </p>
          <div className="mt-6">
            <h3 className="text-base font-semibold text-foreground">
              AI use and safety
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              When enabled, Tinat uses Google Gemini for text-based health
              research assistance, such as summarizing findings and analyzing
              survey data. Tinat does not provide AI image-generation features
              and does not use Google APIs to create or distribute AI-generated
              intimate imagery, including non-consensual intimate imagery
              (NCII). Tinat’s AI features must not be used to create or
              facilitate NCII.
            </p>
          </div>
        </div>
      </section>

      {/* Platform Activity Stats */}
      <section className="relative z-10 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <FadeIn direction="up" delay={0.1} distance={20} className="rounded-md border border-border bg-card p-5 sm:p-6 shadow-xs">
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4 sm:gap-6">
            <div>
              <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                <AnimatedNumber value={stats?.activeStudies ?? 0} />
              </p>
              <p className="mt-1 text-xs font-semibold text-foreground">Active Studies</p>
              <p className="text-[11px] text-muted-foreground">Collecting responses right now</p>
            </div>

            <div>
              <p className="text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400 sm:text-3xl">
                <AnimatedNumber value={stats?.totalResponses ?? 0} />
              </p>
              <p className="mt-1 text-xs font-semibold text-foreground">Responses Submitted</p>
              <p className="text-[11px] text-muted-foreground">Across all health questionnaires</p>
            </div>

            <div>
              <p className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                <AnimatedNumber value={stats?.totalUsers ?? 0} />
              </p>
              <p className="mt-1 text-xs font-semibold text-foreground">Members</p>
              <p className="text-[11px] text-muted-foreground">Researchers &amp; participants</p>
            </div>

            <div>
              <p className="text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400 sm:text-3xl">
                <AnimatedNumber value={HEALTH_CATEGORIES.length} />
              </p>
              <p className="mt-1 text-xs font-semibold text-foreground">Health Disciplines</p>
              <p className="text-[11px] text-muted-foreground">From epidemiology to clinical care</p>
            </div>
          </div>
        </FadeIn>
      </section>

      {/* Platform Walkthrough Video */}
      <section
        id="platform-video"
        aria-labelledby="platform-video-heading"
        className="relative z-10 border-b border-border bg-muted/20 py-12 sm:py-16 scroll-mt-16"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-8">
          <FadeIn direction="up" className="text-center space-y-2 max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Platform Walkthrough
            </span>
            <h2
              id="platform-video-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground"
            >
              See Tinat in action
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base">
              Publish studies, reach participants and field enumerators, and run statistical analysis in one workflow.
            </p>
          </FadeIn>

          <FadeIn direction="up" delay={0.08} distance={20}>
            <PromoVideoPlayer src="/tinat-promo.mp4" poster="/og-image.jpg" />
          </FadeIn>
        </div>
      </section>

      {/* How It Works for Researchers (3 Clean Steps) */}
      <section id="how-it-works" className="relative z-10 py-14 lg:py-18 bg-background border-b border-border scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <FadeIn direction="up" className="text-center space-y-2 max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              For Researchers
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              How it works
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base">
              Publish a study, gather clean responses, and run your statistical analysis in three steps.
            </p>
          </FadeIn>

          <StaggerContainer stagger={0.12} className="grid md:grid-cols-3 gap-6">
            {/* Step 1 */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="h-full rounded-md border border-border bg-card p-6 shadow-xs">
                  <div className="w-10 h-10 rounded-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold text-sm mb-4">
                    1
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-2">Build &amp; share your study</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Create questionnaires in English, Amharic, Afaan Oromo, Tigrinya, or Somali and share via study link or printable QR code.
                  </p>
                </div>
              </HoverScale>
            </StaggerItem>

            {/* Step 2 */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="h-full rounded-md border border-border bg-card p-6 shadow-xs">
                  <div className="w-10 h-10 rounded-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold text-sm mb-4">
                    2
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-2">Collect reliable responses</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Reach online participants or assign local enumerators for in-person interviews with verified consent and data quality checks.
                  </p>
                </div>
              </HoverScale>
            </StaggerItem>

            {/* Step 3 */}
            <StaggerItem>
              <HoverScale className="h-full">
                <div className="h-full rounded-md border border-border bg-card p-6 shadow-xs">
                  <div className="w-10 h-10 rounded-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold text-sm mb-4">
                    3
                  </div>
                  <h3 className="text-base font-bold text-foreground mb-2">Analyze inside Tinat</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Clean cohorts, recode variables, build Table 1, and compute χ², t-tests, ANOVA, correlation, and Crude/Adjusted Odds Ratios—plus CSV/Excel export anytime.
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
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Data Collection Modes
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Two ways to collect data
            </h2>
            <p className="text-muted-foreground text-sm sm:text-base">
              Choose digital surveys for online participants or field collection for community interviews.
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
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white bg-emerald-700/90 backdrop-blur-xs px-2.5 py-1 rounded-sm shadow-2xs">
                          Online Participants
                        </span>
                        <span className="text-[11px] font-medium text-white/90 bg-black/40 backdrop-blur-xs px-2 py-0.5 rounded">
                          Self-Administered
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mb-5">
                      <div className="p-2.5 rounded-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                        <Coins className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-sm">
                        Online Participants
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-2">Digital Surveys</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                      Best for surveys, academic theses, and clinical questionnaires answered on phones or computers.
                    </p>
                    <ul className="space-y-3 text-xs text-muted-foreground mb-8">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Free to publish &mdash; no credit deposits or platform fees</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Participants earn platform credits automatically for their time</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Target by age, gender, or region to reach the participants you need</span>
                      </li>
                    </ul>
                  </div>
                  <ButtonLink
                    href="/researcher/studies/new"
                    className="w-full bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-center justify-center"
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
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white bg-emerald-700/90 backdrop-blur-xs px-2.5 py-1 rounded-sm shadow-2xs">
                          Field Enumerators
                        </span>
                        <span className="text-[11px] font-medium text-white/90 bg-black/40 backdrop-blur-xs px-2 py-0.5 rounded">
                          In-Person &bull; Community Field
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mb-5">
                      <div className="p-2.5 rounded-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-sm">
                        Field Enumerators &bull; Paid in ETB
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-2">Field Data Collection</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                      Best for clinics, health posts, and communities where participants don&apos;t have smartphones or internet.
                    </p>
                    <ul className="space-y-3 text-xs text-muted-foreground mb-8">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Assign trained enumerators to interview people face-to-face in local languages</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Enumerators earn approved compensation in Ethiopian Birr (ETB)</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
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
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Disciplines
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Health &amp; medical fields
            </h2>
            <p className="text-muted-foreground text-sm">
              Studies organized by standard health categories.
            </p>
          </FadeIn>

          <StaggerContainer stagger={0.06} className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {healthDomains.map((domain) => (
              <StaggerItem key={domain.category}>
                <HoverScale className="h-full">
                  <div className="flex items-center gap-3 rounded-md border border-border bg-card p-3.5 shadow-xs h-full">
                    <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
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
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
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
            <span className="inline-flex items-center gap-2 rounded-sm border border-emerald-700/20 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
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
              <div className="h-10 w-10 rounded-sm bg-emerald-500/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 mb-4 font-bold text-sm">
                01
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">Practice-First Curriculum</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                From formulating PICO hypotheses to biostatistics, epidemiological design, and WHO ethical review standards.
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="h-10 w-10 rounded-sm bg-emerald-500/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 mb-4 font-bold text-sm">
                02
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">Embedded Live Tools</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Live Sample Size &amp; Statistical Calculators built directly into lessons with real Ethiopian epidemiological scenarios.
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="h-10 w-10 rounded-sm bg-emerald-500/10 flex items-center justify-center text-emerald-700 dark:text-emerald-400 mb-4 font-bold text-sm">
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
              className="h-11 rounded-sm bg-emerald-700 text-white hover:bg-emerald-800 px-7 font-semibold dark:bg-emerald-600 dark:hover:bg-emerald-700 shadow-md shadow-emerald-900/10"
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
                  <span className="inline-flex items-center gap-2 rounded-sm border border-emerald-700/15 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    <Users className="h-3.5 w-3.5" />
                    Ethiopian Medical &amp; Public Health Community
                  </span>
                  <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-foreground">
                    Ready to publish your study?
                  </h2>
                  <p className="text-muted-foreground text-sm sm:text-base leading-relaxed max-w-xl">
                    Create questionnaires with skip logic and rosters, gather responses from verified participants across Ethiopia, or deploy field enumerators with direct Birr (ETB) compensation.
                  </p>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                    <ButtonLink
                      href="/researcher/studies/new"
                      size="lg"
                      className="h-11 rounded-sm bg-emerald-700 text-white hover:bg-emerald-800 px-6 font-semibold dark:bg-emerald-600 dark:hover:bg-emerald-700 shadow-md shadow-emerald-900/10 text-center justify-center"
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
