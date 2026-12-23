import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { RatingForm } from "./RatingForm";
import { ButtonLink } from "../../components/ui/Button";
import { getCompletedStudyLinksForUser } from "@/lib/identity/linkService";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { History } from "lucide-react";

export default async function HistoryPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, role: true },
  });

  if (!user || user.role !== "PARTICIPANT") redirect("/dashboard");

  const completedLinks = await getCompletedStudyLinksForUser(user.id);
  const totalEarned = completedLinks.reduce((sum, link) => sum + link.study.rewardCredits, 0);

  return (
    <PageShell>
      <PageHeader
        eyebrow="Participant activity"
        title="Research History"
        description="Review the studies you've participated in and the credits you've earned."
        actions={
          <div className="rounded-md border border-primary/20 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary">
            Total Earned: {totalEarned} TC
          </div>
        }
      />

      {completedLinks.length === 0 ? (
        <EmptyState
          icon={History}
          title="No history yet"
          description="You haven't participated in any studies yet. Discover new studies to start earning Tinat Credits."
          action={<ButtonLink href="/participant/studies">Browse Studies</ButtonLink>}
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {completedLinks.map((link) => {
            const study = link.study;
            const rating = study.ratings[0];

            return (
              <Card key={link.id} className="flex flex-col">
                <CardHeader>
                  <div className="mb-2 flex justify-between items-start">
                    <Badge variant="outline" className="text-muted-foreground">
                      Completed on {link.submittedAt.toLocaleDateString()}
                    </Badge>
                    <Badge variant="success">+{study.rewardCredits} TC</Badge>
                  </div>
                  <CardTitle className="line-clamp-2">{study.title}</CardTitle>
                  <CardDescription>By {study.researcher.name}</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col justify-end">
                  <RatingForm 
                    studyId={study.id} 
                    initialRating={rating?.rating} 
                    initialFeedback={rating?.feedback || ""} 
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
