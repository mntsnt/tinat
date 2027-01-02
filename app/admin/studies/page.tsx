import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { Card, CardContent } from "../../components/ui/Card";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";
import { Badge } from "../../components/ui/Badge";
import { ButtonLink } from "../../components/ui/Button";
import { NON_FORM_STUDY_WHERE, TINAT_FORM_WHERE } from "@/lib/forms/classification";
import { canDeletePlatformData } from "@/lib/adminDeletionAccess";
import { AdminDeleteButton } from "../AdminDeleteButton";

export default async function AdminStudiesPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || user.role !== "ADMIN") redirect("/dashboard");

  const resolvedParams = await searchParams;
  const isFormsView = resolvedParams?.type === "forms";

  const [items, studyCount, formCount] = await Promise.all([
    prisma.study.findMany({
      where: isFormsView ? TINAT_FORM_WHERE : NON_FORM_STUDY_WHERE,
      orderBy: { createdAt: "desc" },
      include: {
        researcher: {
          select: { name: true, email: true },
        },
        ethicsApproval: {
          select: { status: true },
        },
        _count: {
          select: { responses: true, questions: true },
        },
      },
    }),
    prisma.study.count({ where: NON_FORM_STUDY_WHERE }),
    prisma.study.count({ where: TINAT_FORM_WHERE }),
  ]);

  const orderedItems = isFormsView
    ? items
    : [...items].sort(
        (a, b) =>
          Number(b.ethicsApproval?.status === "PENDING") -
          Number(a.ethicsApproval?.status === "PENDING")
      );

  return (
    <PageShell className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title={isFormsView ? "Tinat Forms" : "Studies"}
        description={
          isFormsView
            ? `${formCount} standalone ${formCount === 1 ? "form" : "forms"} created across the platform.`
            : `${studyCount} research ${studyCount === 1 ? "study" : "studies"} across the platform.`
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <Link
          href="/admin/studies"
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
            !isFormsView
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <span>Studies</span>
          <span className="font-mono opacity-80">{studyCount}</span>
        </Link>
        <Link
          href="/admin/studies?type=forms"
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
            isFormsView
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <span>Tinat Forms</span>
          <span className="font-mono opacity-80">{formCount}</span>
        </Link>
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-3 px-4 font-medium text-muted-foreground">Title &amp; Status</th>
                  <th className="py-3 px-4 font-medium text-muted-foreground">Owner</th>
                  <th className="py-3 px-4 font-medium text-muted-foreground">Progress</th>
                  <th className="py-3 px-4 font-medium text-muted-foreground text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orderedItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted-foreground">
                      {isFormsView ? "No standalone forms found." : "No studies found."}
                    </td>
                  </tr>
                ) : (
                  orderedItems.map((study) => {
                    const remaining = study.budgetCredits - study.creditsPaid;
                    const ethicsStatus = study.ethicsExempt
                      ? "EXEMPT"
                      : study.ethicsApproval?.status ?? "NOT SUBMITTED";
                    const ethicsVariant =
                      ethicsStatus === "PENDING"
                        ? "warning"
                        : ethicsStatus === "VERIFIED"
                          ? "success"
                          : ethicsStatus === "REJECTED" || ethicsStatus === "EXPIRED"
                            ? "danger"
                            : "outline";

                    return (
                      <tr key={study.id} className="hover:bg-muted/50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-medium text-foreground line-clamp-1">{study.title}</div>
                          <Badge
                            variant={
                              study.status === "ACTIVE"
                                ? "success"
                                : study.status === "COMPLETED"
                                  ? "secondary"
                                  : study.status === "PAUSED"
                                    ? "warning"
                                    : "outline"
                            }
                            className="mt-1"
                          >
                            {study.status}
                          </Badge>
                          {!isFormsView && (
                            <Badge variant={ethicsVariant} className="mt-1 ml-1">
                              Ethics: {ethicsStatus}
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">{study.researcher?.name || "Unknown User"}</div>
                          <div className="text-xs text-muted-foreground">{study.researcher?.email || "No email"}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                            <span>
                              Responses: <strong className="text-foreground">{study._count.responses}</strong>
                              {!isFormsView && <> / {study.participantTarget || "∞"}</>}
                            </span>
                            {isFormsView ? (
                              <span>
                                Questions: <strong className="text-foreground">{study._count.questions}</strong>
                              </span>
                            ) : (
                              <span>
                                Remaining TC: <strong className="text-foreground">{remaining}</strong>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1">
                          {isFormsView ? (
                            <ButtonLink href={`/f/${study.id}`} variant="outline" size="sm">
                              Open
                            </ButtonLink>
                          ) : (
                            <ButtonLink href={`/admin/studies/${study.id}`} variant="outline" size="sm">
                              View
                            </ButtonLink>
                          )}
                          {canDeletePlatformData(user) && (
                            <AdminDeleteButton
                              endpoint={isFormsView ? `/api/forms/${study.id}` : `/api/studies/${study.id}`}
                              resourceName={`${isFormsView ? "form" : "study"} "${study.title}"`}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </PageShell>
  );
}
