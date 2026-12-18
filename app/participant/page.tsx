import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import {
  Card, CardContent, CardFooter, CardHeader, CardTitle,
} from "../components/ui/Card";
import { ButtonLink } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { CheckCircle, BookOpen, ArrowRight, ClipboardList } from "lucide-react";
import { StudyBanner } from "../components/studies/StudyBanner";
import { DashboardGreeting } from "../components/layout/DashboardGreeting";
import { checkIsUserCollector } from "@/lib/collector/status";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { StudyDescription } from "@/app/components/ui/StudyDescription";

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
      participantLinks: {
        where: {
          study: { is: NON_FORM_STUDY_WHERE },
        },
        include: {
          study: {
            select: {
              title: true,
              rewardCredits: true,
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

  return (
    <div className="w-full px-4 py-5 md:px-6 md:py-6">
      {/* Page Header */}
      <div className="mb-8">
        <DashboardGreeting
          userId={user.id}
          firstName={user.name.split(" ")[0]}
          hasPriorActivity={user.participantLinks.length > 0}
          firstTimeSubtitle="Find a study that interests you."
          returningSubtitle="Your studies and activity, in one place."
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
                Field data collector
              </p>
              <p className="text-xs text-muted-foreground">
                Collect responses in person for researchers.
              </p>
            </div>
          </div>
          <ButtonLink href="/collector/dashboard" size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs">
            Open field workspace
          </ButtonLink>
        </div>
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
                    <span className="mb-1 w-fit rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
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
                    className="max-h-10 overflow-hidden text-xs text-muted-foreground"
                  />
                </CardContent>
                <CardFooter className="pt-0">
                  <ButtonLink href={`/participant/studies/${study.id}`} variant="outline" size="sm" className="w-full">
                    View study
                  </ButtonLink>
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex items-center justify-between gap-4 p-4">
              <p className="text-sm text-muted-foreground">No studies are open right now.</p>
              <ButtonLink href="/participant/studies" variant="outline" size="sm">
                Browse studies
              </ButtonLink>
            </CardContent>
          </Card>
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
            {user.participantLinks.length === 0 ? (
              <div className="text-center py-10">
                <CheckCircle className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-sm font-medium text-foreground">No submissions yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Completed studies will appear here.
                </p>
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
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Saved Studies</CardTitle>
          </CardHeader>
          <CardContent>
            {user.bookmarks.length === 0 ? (
              <div className="text-center py-10">
                <BookOpen className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-sm font-medium text-foreground">No saved studies</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Studies you bookmark will appear here.
                </p>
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

    </div>
  );
}
