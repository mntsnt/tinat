import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Award } from "lucide-react";
import { ButtonLink } from "@/app/components/ui/Button";
import { academyModulesData, learningPaths } from "@/lib/academy/content";
import { getAcademyAccess } from "@/lib/academy/access";
import { prisma } from "@/lib/prisma";
import { AcademyCatalogClient } from "./components/AcademyCatalogClient";
import { AcademyPageFrame } from "./components/AcademyPageFrame";

export const metadata: Metadata = {
  title: "Tinat Academy | Health & Public-Health Research Education",
  description:
    "Open-access courses in health and public-health research methodology, biostatistics, epidemiology, and academic reporting.",
};

export default async function AcademyPage() {
  const { session } = await getAcademyAccess();
  const certificates = session?.userId
    ? await prisma.academyCertificate.findMany({
        where: { userId: session.userId },
        orderBy: { issueDate: "desc" },
      })
    : [];

  return (
    <AcademyPageFrame
      eyebrow="Tinat Academy · Free and open access"
      title="Learn health research, step by step."
      description="Practical courses in research methods, epidemiology, biostatistics, and academic reporting, with examples grounded in Ethiopia and Africa."
      actions={
        <ButtonLink href="/academy/capstone" variant="outline" className="gap-2">
          Research proposal capstone <ArrowRight className="h-4 w-4" />
        </ButtonLink>
      }
    >
      {certificates.length > 0 && (
        <section className="mb-8 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Award className="h-4 w-4 text-emerald-600" />
              Your Earned Certificates ({certificates.length})
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {certificates.map((cert) => (
              <Link
                key={cert.id}
                href={
                  cert.type === "MODULE"
                    ? `/academy/completed/${cert.targetSlug}`
                    : "/academy/capstone"
                }
                className="rounded-lg border border-border bg-card p-3 transition-colors hover:border-emerald-500/50"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {cert.type === "PATH" ? "Learning Path" : "Module"} · {cert.averageScore}%
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                  {cert.title}
                </p>
                <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                  ID: {cert.verificationCode}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section id="catalog" className="scroll-mt-6">
        <div className="mb-5">
          <h2 className="text-xl font-semibold tracking-tight">Courses</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a module to view its lessons and assessment.
          </p>
        </div>
        <AcademyCatalogClient paths={learningPaths} modules={academyModulesData} />
      </section>
      <p className="border-t border-border pt-5 text-sm text-muted-foreground">
        Ready to apply what you learn?{" "}
        <Link href="/academy/capstone" className="font-medium text-foreground underline underline-offset-4">
          Work through the research proposal capstone
        </Link>
        .
      </p>
    </AcademyPageFrame>
  );
}
