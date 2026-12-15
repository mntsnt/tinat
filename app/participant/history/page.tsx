import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { RatingForm } from "./RatingForm";
import Link from "next/link";
import { ButtonLink } from "../../components/ui/Button";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

export default async function HistoryPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    include: {
      participantLinks: {
        where: {
          study: { is: NON_FORM_STUDY_WHERE },
        },
        include: {
          study: {
            include: {
              researcher: { select: { name: true } },
              ratings: { where: { userId: session.userId } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!user || user.role !== "PARTICIPANT") redirect("/dashboard");

  const totalEarned = user.participantLinks.reduce((sum, link) => sum + link.study.rewardCredits, 0);

  return (
    <div className="w-full px-4 py-6 md:px-7 md:py-8">
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Research History</h1>
          <p className="text-muted-foreground mt-1">Review the studies you've participated in and the credits you've earned.</p>
        </div>
        <div className="bg-primary/10 text-primary px-4 py-2 rounded-lg font-medium">
          Total Earned: {totalEarned} TC
        </div>
      </div>

      {user.participantLinks.length === 0 ? (
        <Card className="bg-muted/50 border-dashed text-center py-16">
          <CardContent>
            <h3 className="mb-2 text-xl font-semibold text-foreground">No history yet</h3>
            <p className="text-muted-foreground mb-4 max-w-sm mx-auto">You haven't participated in any studies yet. Discover new studies to start earning Tinat Credits.</p>
            <ButtonLink href="/participant/studies">Browse Studies</ButtonLink>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {user.participantLinks.map((link) => {
            const study = link.study;
            const rating = study.ratings[0];

            return (
              <Card key={link.id} className="flex flex-col">
                <CardHeader>
                  <div className="mb-2 flex justify-between items-start">
                    <Badge variant="outline" className="text-muted-foreground">
                      Completed on {link.createdAt.toLocaleDateString()}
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
    </div>
  );
}
