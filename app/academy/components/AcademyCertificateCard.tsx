"use client";

import { Award, Printer, ShieldCheck } from "lucide-react";
import { Button } from "@/app/components/ui/Button";

export interface AcademyCertificateView {
  id: string;
  verificationCode: string;
  learnerName: string;
  type: string;
  targetSlug: string;
  title: string;
  issueDate: string | Date;
  averageScore: number;
}

export function AcademyCertificateCard({
  certificate,
  subtitle,
}: {
  certificate: AcademyCertificateView;
  subtitle?: string;
}) {
  const issuedLabel = new Date(certificate.issueDate).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const isPath = certificate.type === "PATH";

  return (
    <div className="rounded-xl border-2 border-emerald-600/30 bg-gradient-to-br from-emerald-50/70 via-card to-teal-50/50 p-6 shadow-sm dark:from-emerald-950/30 dark:via-card dark:to-teal-950/20 print:border-emerald-700 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-600/20 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <Award className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
              {isPath ? "Tinat Academy · Learning Path Certificate" : "Tinat Academy · Module Certificate"}
            </p>
            <h3 className="text-lg font-bold text-foreground">{certificate.title}</h3>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => window.print()}
          className="gap-1.5 print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          Print certificate
        </Button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3 text-sm">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Awarded to</p>
          <p className="mt-0.5 font-semibold text-foreground">{certificate.learnerName}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Assessment score</p>
          <p className="mt-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
            {certificate.averageScore}%
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Issued on</p>
          <p className="mt-0.5 font-medium text-foreground">{issuedLabel}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/80 px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Verification ID:
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
            {certificate.verificationCode}
          </code>
        </span>
        <span>Tinat Health Research Platform (tinat.et)</span>
      </div>
    </div>
  );
}
