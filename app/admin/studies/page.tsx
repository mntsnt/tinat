import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { Card, CardContent } from "../../components/ui/Card";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";
import { Badge } from "../../components/ui/Badge";
import { ButtonLink } from "../../components/ui/Button";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { canDeletePlatformData } from "@/lib/adminDeletionAccess";
import { AdminDeleteButton } from "../AdminDeleteButton";

export default async function AdminStudiesPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
  });

  if (!user || user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const studies = await prisma.study.findMany({
    where: NON_FORM_STUDY_WHERE,
    orderBy: { createdAt: "desc" },
    include: {
      researcher: {
        select: {
          name: true,
          email: true,
        },
      },
      ethicsApproval: {
        select: { status: true },
      },
      _count: {
        select: { responses: true }
      }
    },
  });
  const orderedStudies = [...studies].sort(
    (a, b) => Number(b.ethicsApproval?.status === "PENDING") - Number(a.ethicsApproval?.status === "PENDING")
  );

  return (
    <PageShell className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Studies"
        description={`${studies.length} ${studies.length === 1 ? "study" : "studies"} across the platform.`}
      />

      <Card>
        <CardContent className="pt-4">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-3 px-4 font-medium text-muted-foreground">Title & Status</th>
                  <th className="py-3 px-4 font-medium text-muted-foreground">Researcher</th>
                  <th className="py-3 px-4 font-medium text-muted-foreground">Progress</th>
                  <th className="py-3 px-4 font-medium text-muted-foreground text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {studies.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted-foreground">
                      No studies found.
                    </td>
                  </tr>
                ) : (
                  orderedStudies.map((study) => {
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
                              study.status === "ACTIVE" ? "success" 
                              : study.status === "COMPLETED" ? "secondary" 
                              : study.status === "PAUSED" ? "warning"
                              : "outline"
                            } 
                            className="mt-1"
                          >
                            {study.status}
                          </Badge>
                          <Badge variant={ethicsVariant} className="mt-1 ml-1">
                            Ethics: {ethicsStatus}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">{study.researcher?.name || "Unknown Researcher"}</div>
                          <div className="text-xs text-muted-foreground">{study.researcher?.email || "No email"}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                            <span>Participants: <strong className="text-foreground">{study._count.responses}</strong> / {study.participantTarget || '∞'}</span>
                            <span>Remaining TC: <strong className="text-foreground">{remaining}</strong></span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <ButtonLink href={`/admin/studies/${study.id}`} variant="outline" size="sm">
                            View
                          </ButtonLink>
                          {canDeletePlatformData(user) && (
                            <AdminDeleteButton
                              endpoint={`/api/studies/${study.id}`}
                              resourceName={`study "${study.title}"`}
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
