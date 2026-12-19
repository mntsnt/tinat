import { redirect } from "next/navigation";
import Image from "next/image";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { ButtonLink } from "../../components/ui/Button";
import { BookOpen, FilePlus, ArrowRight } from "lucide-react";
import { StudyBanner } from "../../components/studies/StudyBanner";
import { StudyDeleteButton } from "../../components/StudyDeleteButton";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { StudyDescription } from "@/app/components/ui/StudyDescription";

export default async function ResearcherStudiesPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
  });

  if (!user || user.role !== "RESEARCHER") {
    redirect("/dashboard");
  }

  const studies = await prisma.study.findMany({
    where: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { questions: true, responses: true }
      }
    },
  });

  function statusVariant(status: string) {
    if (status === "ACTIVE") return "success";
    if (status === "COMPLETED") return "secondary";
    return "warning";
  }

  return (
    <div className="w-full px-4 py-5 md:px-6 md:py-6">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">My studies</h1>
          <p className="text-muted-foreground mt-1">Track response progress and open a study to manage it.</p>
        </div>
        {studies.length > 0 && (
          <ButtonLink href="/researcher/studies/new" className="gap-2">
            <FilePlus className="w-4 h-4" />
            Create study
          </ButtonLink>
        )}
      </div>

      {studies.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-11 h-11 rounded-lg bg-primary/5 dark:bg-emerald-950/20 flex items-center justify-center mb-4">
              <BookOpen className="w-7 h-7 text-primary" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-1">Create your first study</h3>
            <p className="text-sm text-muted-foreground mb-6 max-w-sm">
              Set up a questionnaire and choose how to collect responses from one workspace.
            </p>
            <ButtonLink href="/researcher/studies/new" className="gap-2">
              <FilePlus className="w-4 h-4" />
              Create study
            </ButtonLink>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {studies.map((study) => (
            <Card key={study.id} className="flex min-w-0 flex-col overflow-hidden transition-colors hover:border-primary/40">
              {study.coverImageUrl ? (
                <div className="relative h-16 w-full overflow-hidden bg-muted">
                  <Image
                    src={study.coverImageUrl}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover object-center"
                  />
                </div>
              ) : (
                <StudyBanner theme={study.bannerTheme} className="h-16" />
              )}
              <CardHeader className="pb-2">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Badge variant={statusVariant(study.status) as "success" | "secondary" | "warning"}>
                    {study.status}
                  </Badge>
                  {study.category && (
                    <span className="truncate rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                      {study.category}
                    </span>
                  )}
                </div>
                <CardTitle className="line-clamp-2 text-sm leading-snug">
                  {study.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 pb-3">
                <StudyDescription
                  content={study.description || "No description provided."}
                  className="mb-4 max-h-10 overflow-hidden text-xs text-muted-foreground"
                />
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-muted-foreground">{study._count.questions} questions</span>
                  <span className="font-medium text-foreground">
                    {study._count.responses}
                    {study.participantTarget > 0 && (
                      <span className="font-normal text-muted-foreground"> / {study.participantTarget}</span>
                    )}{" "}
                    <span className="text-muted-foreground">responses</span>
                  </span>
                </div>
              </CardContent>
              <CardFooter className="mt-auto border-t border-border pt-3 flex items-center gap-2">
                <ButtonLink
                  href={study.status === "DRAFT" ? `/researcher/studies/new?draftId=${study.id}` : `/researcher/studies/${study.id}`}
                  variant="ghost"
                  size="sm"
                  className="flex-1 justify-between"
                >
                  {study.status === "DRAFT" ? "Continue editing" : "Open study"} <ArrowRight className="w-3.5 h-3.5" />
                </ButtonLink>
                {study.status === "DRAFT" && (
                  <StudyDeleteButton
                    studyId={study.id}
                    studyTitle={study.title}
                    status={study.status}
                  />
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
