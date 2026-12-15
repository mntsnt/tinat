import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import {
  Card, CardContent, CardFooter, CardHeader, CardTitle,
} from "../components/ui/Card";
import { Button, ButtonLink } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { CheckCircle, BookOpen, Compass, ArrowRight, ClipboardList, GraduationCap } from "lucide-react";
import { StudyBanner } from "../components/studies/StudyBanner";
import { DashboardGreeting } from "../components/layout/DashboardGreeting";
import { checkIsUserCollector } from "@/lib/collector/status";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

export default async function ParticipantDashboard() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    include: {
      bookmarks: {
        where: {
          study: { is: NON_FORM_STUDY_WHERE },
        },
        include: { study: true },
        orderBy: { createdAt: "desc" },
        take: 3,
      },
      participantLinks: {
        where: {
          study: { is: NON_FORM_STUDY_WHERE },
        },
        include: {
          study: {
            select: {
              id: true,
              title: true,
              rewardCredits: true,
              researcher: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!user || user.role !== "PARTICIPANT") redirect("/dashboard");

  const studies = await prisma.study.findMany({
    where: {
      status: "ACTIVE",
      AND: [
        NON_FORM_STUDY_WHERE,
        {
          OR: [
            { isPrivate: false },
            { assignedParticipants: { some: { userId: user.id } } },
            { dataCollectors: { some: { userId: user.id } } },
          ],
        },
      ],
    },
    include: {
      researcher: { select: { name: true } },
      _count: { select: { questions: true, responses: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const completedStudyIds = new Set(user.participantLinks.map((r) => r.studyId));
  const availableStudies = studies.filter(
    (s) =>
      !completedStudyIds.has(s.id) &&
      (s.participantTarget === 0 || s._count.responses < s.participantTarget) &&
      (s.rewardCredits <= 0 || s.budgetCredits - s.creditsPaid >= s.rewardCredits)
  );

  const isCollector = await checkIsUserCollector(user.id);

  const statsCards = [
    {
      label: "Studies Completed",
      value: user.participantLinks.length,
      sub: "All time submissions",
      icon: <CheckCircle className="w-5 h-5" />,
      color: "text-primary bg-primary/5 dark:bg-primary/15",
      href: "/participant/history",
    },
    {
      label: "Available Studies",
      value: availableStudies.length,
      sub: "Open for participation",
      icon: <Compass className="w-5 h-5" />,
      color: "text-cyan-800 bg-cyan-50 dark:bg-cyan-950/40 dark:text-cyan-300",
      href: "/participant/studies",
    },
    {
      label: "Saved Studies",
      value: user.bookmarks.length,
      sub: "Bookmarked by you",
      icon: <BookOpen className="w-5 h-5" />,
      color: "text-amber-600 bg-amber-50 dark:bg-amber-900/20 dark:text-amber-400",
      href: "/participant/studies",
    },
  ];

  return (
    <div className="w-full px-4 py-5 md:px-6 md:py-6">
      {/* Page Header */}
      <div className="mb-8">
        <DashboardGreeting
          userId={user.id}
          firstName={user.name.split(" ")[0]}
          hasPriorActivity={user.participantLinks.length > 0}
          firstTimeSubtitle="Explore available health research studies to get started."
          returningSubtitle="Here's what's happening with your account today."
        />
      </div>

      {/* Collector Banner */}
      {isCollector && (
        <div className="mb-8 rounded-lg border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-600 text-white">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">
                Active Field Data Collector
              </p>
              <p className="text-xs text-muted-foreground">
                Conduct in-person surveys on behalf of researchers.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ButtonLink href="/collector/dashboard" size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs">
              Field Collection Portal
            </ButtonLink>
          </div>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid gap-3 sm:grid-cols-3 mb-6">
        {statsCards.map((card) => (
          <Link key={card.label} href={card.href}>
            <Card className="hover:border-primary/40 transition-colors cursor-pointer h-full">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                      {card.label}
                    </p>
                    <p className="text-2xl font-bold text-foreground leading-none">{card.value}</p>
                    <p className="text-xs text-muted-foreground mt-1.5">{card.sub}</p>
                  </div>
                  <div className={`flex-shrink-0 rounded-md p-2 ${card.color}`}>
                    {card.icon}
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Tinat Academy Feature for Participants */}
      <div className="mb-8">
        <Link href="/academy" className="group block">
          <Card className="border-border hover:border-primary/40 transition-colors p-1">
            <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="rounded-md bg-emerald-600/15 p-2.5 text-emerald-700 dark:text-emerald-300 shrink-0">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] uppercase font-bold">
                      Open Health Education
                    </Badge>
                    <span className="text-xs text-muted-foreground">13 Interactive Modules &bull; Free &amp; Self-Paced</span>
                  </div>
                  <h3 className="font-bold text-base text-foreground mt-1 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                    Tinat Academy: Learn Health &amp; Clinical Research
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                    Explore healthcare research methodology, ethical participant rights, epidemiology, and health data literacy with real Ethiopian case studies.
                  </p>
                </div>
              </div>
              <Button size="sm" className="shrink-0 gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold">
                Explore Academy <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
              </Button>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Activity */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Recent Submissions</CardTitle>
            <ButtonLink href="/participant/history" variant="ghost" size="sm" className="gap-1 text-xs">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </ButtonLink>
          </CardHeader>
          <CardContent>
            {user.participantLinks.length === 0 ? (
              <div className="text-center py-10">
                <CheckCircle className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-sm font-medium text-foreground">No submissions yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Complete a study to see your history here.
                </p>
                <ButtonLink href="/participant/studies" size="sm" className="mt-4">
                  Browse Studies
                </ButtonLink>
              </div>
            ) : (
              <div className="space-y-3">
                {user.participantLinks.slice(0, 5).map((response) => (
                  <div
                    key={response.id}
                    className="flex items-center justify-between py-2.5 border-b border-border last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {response.study.title}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {response.createdAt.toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <Badge variant={response.study.rewardCredits > 0 ? "success" : "secondary"} className="ml-3 flex-shrink-0">
                      {response.study.rewardCredits > 0 ? `+${response.study.rewardCredits} TC` : "Volunteer"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Saved / Bookmarked Studies */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Saved Studies</CardTitle>
            <ButtonLink href="/participant/studies" variant="ghost" size="sm" className="gap-1 text-xs">
              Browse more <ArrowRight className="w-3.5 h-3.5" />
            </ButtonLink>
          </CardHeader>
          <CardContent>
            {user.bookmarks.length === 0 ? (
              <div className="text-center py-10">
                <BookOpen className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-sm font-medium text-foreground">No saved studies</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Bookmark studies you want to come back to.
                </p>
                <ButtonLink href="/participant/studies" size="sm" className="mt-4">
                  Discover Studies
                </ButtonLink>
              </div>
            ) : (
              <div className="space-y-3">
                {user.bookmarks.map((bookmark) => (
                  <div
                    key={bookmark.study.id}
                    className="flex items-center justify-between py-2.5 border-b border-border last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {bookmark.study.title}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {bookmark.study.rewardCredits > 0 ? `${bookmark.study.rewardCredits} TC reward` : "Open Data Collection"}
                      </p>
                    </div>
                    <ButtonLink href={`/participant/studies/${bookmark.study.id}`} variant="outline" size="sm" className="ml-3 flex-shrink-0">
                      View
                    </ButtonLink>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Available Studies Preview */}
      {availableStudies.length > 0 && (
        <div className="mt-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-foreground">New Studies Available</h2>
              <p className="text-xs text-muted-foreground mt-0.5">{availableStudies.length} studies open for you</p>
            </div>
            <ButtonLink href="/participant/studies" variant="outline" size="sm">View All</ButtonLink>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {availableStudies.slice(0, 3).map((study) => (
              <Card key={study.id} className="overflow-hidden hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors">
                {study.coverImageUrl ? (
                  <div className="relative h-20 w-full overflow-hidden bg-muted">
                    <Image
                      src={study.coverImageUrl}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover object-center"
                    />
                  </div>
                ) : (
                  <StudyBanner theme={study.bannerTheme} className="h-20" />
                )}
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    {study.rewardCredits > 0 ? (
                      <Badge variant="success">{study.rewardCredits} TC</Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300">Open Data</Badge>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {study._count.questions} questions
                    </span>
                  </div>
                  {study.category && (
                    <div className="mb-1">
                      <span className="text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                        {study.category}
                      </span>
                    </div>
                  )}
                  <CardTitle className="text-sm leading-snug line-clamp-2">
                    {study.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pb-3">
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {study.description || "No description provided."}
                  </p>
                </CardContent>
                <CardFooter className="pt-0">
                  <ButtonLink href={`/participant/studies/${study.id}`} variant="outline" size="sm" className="w-full">
                    Start Study
                  </ButtonLink>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
