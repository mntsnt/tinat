import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import {
  Card, CardContent, CardFooter, CardHeader, CardTitle,
} from "../components/ui/Card";
import { ButtonLink } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { CheckCircle, BookOpen, ArrowRight, ClipboardList, MessageSquare } from "lucide-react";
import { StudyBanner } from "../components/studies/StudyBanner";
import { DashboardGreeting } from "../components/layout/DashboardGreeting";
import { checkIsUserCollector } from "@/lib/collector/status";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { getCompletedStudyLinksForUser } from "@/lib/identity/linkService";
import { StudyDescription } from "@/app/components/ui/StudyDescription";
import { PageShell } from "@/app/components/ui/PageShell";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { StudyCardActions } from "./components/StudyCardActions";
import { BecomeCollectorButton } from "../components/studies/BecomeCollectorButton";
import { CollectorOfflineBadge } from "./components/CollectorOfflineBadge";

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
        include: {
          study: {
            select: { id: true, title: true, rewardCredits: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 3,
      },
    },
  });

  if (!user || user.role !== "PARTICIPANT") redirect("/dashboard");

  const completedLinks = await getCompletedStudyLinksForUser(user.id);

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
      likes: { where: { userId: user.id }, select: { id: true } },
      _count: { select: { questions: true, responses: true, likes: true, comments: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const completedStudyIds = new Set(completedLinks.map((r) => r.studyId));
  const availableStudies = studies.filter(
    (s) =>
      !completedStudyIds.has(s.id) &&
      (s.participantTarget === 0 || s._count.responses < s.participantTarget) &&
      (s.fundingType !== "FUNDED" ||
        s.creditBudget - s.creditsSpent >= (s.creditPerResponse || s.rewardCredits))
  );

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [isCollector, assignedCollectorRecords, userApplications, allBookmarks, commentReplies] = await Promise.all([
    checkIsUserCollector(user.id),
    prisma.studyDataCollector.findMany({
      where: { userId: user.id },
      select: { studyId: true },
    }),
    prisma.collectorApplication.findMany({
      where: { applicantId: user.id },
      select: { studyId: true, status: true },
    }),
    prisma.studyBookmark.findMany({
      where: { userId: user.id, study: { is: NON_FORM_STUDY_WHERE } },
      select: { studyId: true },
    }),
    prisma.studyComment.findMany({
      where: {
        parent: { userId: user.id },
        userId: { not: user.id },
        createdAt: { gte: sevenDaysAgo },
        study: NON_FORM_STUDY_WHERE,
      },
      select: {
        id: true,
        text: true,
        studyId: true,
        createdAt: true,
        study: { select: { title: true } },
        user: { select: { name: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
  ]);
  const assignedStudyIds = new Set(assignedCollectorRecords.map((r) => r.studyId));
  const bookmarkedStudyIds = new Set(allBookmarks.map((b) => b.studyId));
  const userCollectorApplications = new Map(userApplications.map((a) => [a.studyId, a.status]));
  const resumeCollectorHref =
    assignedCollectorRecords.length === 1
      ? `/collector/studies/${assignedCollectorRecords[0].studyId}/collect`
      : "/collector/dashboard";

  return (
    <PageShell>
      {/* Page Header */}
      <div className="mb-8">
        <DashboardGreeting
          userId={user.id}
          firstName={user.name.split(" ")[0]}
          hasPriorActivity={completedLinks.length > 0}
          firstTimeSubtitle="Find a study that interests you."
          returningSubtitle="Your studies and activity, in one place."
        />
      </div>

      {/* Collector Banner */}
      {isCollector && (
        <div className="mb-6 rounded-lg border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-600 text-white shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-foreground">
                  Field data collector
                </p>
                <span className="rounded-sm bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {assignedCollectorRecords.length}{" "}
                  {assignedCollectorRecords.length === 1
                    ? "assigned study"
                    : "assigned studies"}
                </span>
                <CollectorOfflineBadge />
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Collect responses in person and keep offline entries synced.
              </p>
            </div>
          </div>
          <ButtonLink href={resumeCollectorHref} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs shrink-0">
            Resume collecting
          </ButtonLink>
        </div>
      )}

      {/* Comment Replies Notification */}
      {commentReplies.length > 0 && (
        <section
          aria-label="Recent comment replies"
          className="mb-6 rounded-md border border-border bg-card p-3.5"
        >
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {commentReplies.length}{" "}
              {commentReplies.length === 1
                ? "new reply on your comment"
                : "new replies on your comments"}
            </span>
          </div>
          <div className="divide-y divide-border/60">
            {commentReplies.map((reply) => (
              <div
                key={reply.id}
                className="flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-foreground">{reply.user.name}</span>
                    {reply.user.role === "RESEARCHER" && (
                      <span className="rounded-sm bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        Researcher
                      </span>
                    )}
                    <span className="text-muted-foreground truncate">
                      replied on {reply.study.title}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-muted-foreground">
                    &ldquo;{reply.text}&rdquo;
                  </p>
                </div>
                <ButtonLink
                  href={`/participant/studies/${reply.studyId}`}
                  variant="ghost"
                  size="sm"
                  className="h-7 w-fit shrink-0 gap-1 px-2 text-xs text-emerald-700 dark:text-emerald-400"
                >
                  View study <ArrowRight className="h-3 w-3" />
                </ButtonLink>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Available Studies */}
      <section id="available-studies" className="mb-8">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">Studies for you</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {availableStudies.length} {availableStudies.length === 1 ? "study" : "studies"} open
            </p>
          </div>
          {availableStudies.length > 0 && (
            <ButtonLink href="/participant/studies" variant="outline" size="sm">
              View all
            </ButtonLink>
          )}
        </div>
        {availableStudies.length > 0 ? (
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
                  <div className="mb-1 flex items-center justify-between gap-2">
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
                    <span className="mb-1 w-fit rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {study.category}
                    </span>
                  )}
                  <CardTitle className="text-sm leading-snug line-clamp-2">
                    {study.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pb-3">
                  <StudyDescription
                    content={study.description || "No description provided."}
                    className="line-clamp-2 text-xs text-muted-foreground"
                  />
                </CardContent>
                <CardFooter className="flex-col gap-3 pt-0">
                  <ButtonLink href={`/participant/studies/${study.id}`} variant="outline" size="sm" className="w-full">
                    View study
                  </ButtonLink>
                  <StudyCardActions
                    studyId={study.id}
                    studyTitle={study.title}
                    initialLiked={study.likes.length > 0}
                    initialLikeCount={study._count.likes}
                    initialCommentCount={study._count.comments}
                    initialSaved={bookmarkedStudyIds.has(study.id)}
                    showSaveButton
                    collectorAction={
                      <BecomeCollectorButton
                        studyId={study.id}
                        studyTitle={study.title}
                        researcherName={study.researcher?.name || "Researcher"}
                        category={study.category || undefined}
                        initialStatus={userCollectorApplications.get(study.id) || null}
                        isAssigned={assignedStudyIds.has(study.id)}
                        iconOnly
                      />
                    }
                  />
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No studies are open right now"
            description="Check back later or browse all available research opportunities."
            action={
              <ButtonLink href="/participant/studies" variant="outline" size="sm">
                Browse studies
              </ButtonLink>
            }
          />
        )}
      </section>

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
            {completedLinks.length === 0 ? (
              <EmptyState
                icon={CheckCircle}
                title="No submissions yet"
                description="Completed studies will appear here."
                className="min-h-48 border-0"
              />
            ) : (
              <div className="space-y-3">
                {completedLinks.slice(0, 5).map((response) => (
                  <div
                    key={response.id}
                    className="flex items-center justify-between py-2.5 border-b border-border last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {response.study.title}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {response.submittedAt.toLocaleDateString("en-US", {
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
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Saved Studies</CardTitle>
          </CardHeader>
          <CardContent>
            {user.bookmarks.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No saved studies"
                description="Studies you bookmark will appear here."
                className="min-h-48 border-0"
              />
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

    </PageShell>
  );
}
