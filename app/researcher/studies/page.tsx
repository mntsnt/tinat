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
import { StudyDuplicateButton } from "../../components/studies/StudyDuplicateButton";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { StudyDescription } from "@/app/components/ui/StudyDescription";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";
import { EmptyState } from "@/app/components/ui/EmptyState";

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
    <PageShell>
      <PageHeader
        eyebrow="Research workspace"
        title="My studies"
        description="Track response progress and open a study to manage it."
        actions={studies.length > 0 ? (
          <ButtonLink href="/researcher/studies/new" className="gap-2">
            <FilePlus className="w-4 h-4" />
            Create study
          </ButtonLink>
        ) : undefined}
      />

      {studies.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Create your first study"
          description="Set up a questionnaire and choose how to collect responses from one workspace."
          action={
            <ButtonLink href="/researcher/studies/new" className="gap-2">
              <FilePlus className="w-4 h-4" />
              Create study
            </ButtonLink>
          }
        />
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
                    <span className="truncate rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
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
                  className="mb-4 line-clamp-2 text-xs text-muted-foreground"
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
                <StudyDuplicateButton studyId={study.id} iconOnly />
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
    </PageShell>
  );
}
