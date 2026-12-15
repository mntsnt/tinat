import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { CREDITS_DISCLAIMER } from "@/lib/config/features";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import {
  ShieldCheck,
  Scale,
  Users,
  Coins,
  FileCheck,
  ArrowLeft,
  Building,
  Flag,
} from "lucide-react";
import { ButtonLink } from "../components/ui/Button";

export const revalidate = 60; // Revalidate every minute
export const metadata: Metadata = {
  title: "Transparency Report",
  description: "Review live public metrics for Tinat research studies, ethics oversight, and moderation governance.",
  alternates: { canonical: "/transparency" },
};

export default async function PublicTransparencyPage() {
  let metricsUnavailable = false;
  let totalStudies = 0;
  let fundedStudies = 0;
  let freeStudies = 0;
  let activeStudies = 0;
  let totalParticipants = 0;
  let totalResponses = 0;
  let creditSums: {
    _sum: { creditsSpent: number | null; creditBudget: number | null };
  } = { _sum: { creditsSpent: 0, creditBudget: 0 } };
  let verifiedEthics = 0;
  let ethicsExemptions = 0;
  let totalReports = 0;
  let resolvedReports = 0;
  let boardDecisions: Awaited<ReturnType<typeof prisma.ethicsBoardDecision.findMany>> = [];
  let boardMembers: Awaited<ReturnType<typeof prisma.ethicsBoardMember.findMany>> = [];

  try {
    [
      totalStudies,
      fundedStudies,
      freeStudies,
      activeStudies,
      totalParticipants,
      totalResponses,
      creditSums,
      verifiedEthics,
      ethicsExemptions,
      totalReports,
      resolvedReports,
      boardDecisions,
      boardMembers,
    ] = await Promise.all([
      prisma.study.count({ where: NON_FORM_STUDY_WHERE }),
      prisma.study.count({ where: { fundingType: "FUNDED", ...NON_FORM_STUDY_WHERE } }),
      prisma.study.count({ where: { fundingType: "FREE", ...NON_FORM_STUDY_WHERE } }),
      prisma.study.count({ where: { status: "ACTIVE", ...NON_FORM_STUDY_WHERE } }),
      prisma.user.count({ where: { role: "PARTICIPANT" } }),
      prisma.response.count({ where: { study: NON_FORM_STUDY_WHERE } }),
      prisma.study.aggregate({ where: NON_FORM_STUDY_WHERE, _sum: { creditsSpent: true, creditBudget: true } }),
      prisma.ethicsApproval.count({ where: { status: "VERIFIED" } }),
      prisma.study.count({ where: { ethicsExempt: true, ...NON_FORM_STUDY_WHERE } }),
      prisma.moderationReport.count(),
      prisma.moderationReport.count({ where: { status: "RESOLVED" } }),
      prisma.ethicsBoardDecision.findMany({ orderBy: { publishedAt: "desc" }, take: 5 }),
      prisma.ethicsBoardMember.findMany({ where: { isActive: true }, orderBy: { appointedAt: "asc" } }),
    ]);
  } catch {
    metricsUnavailable = true;
  }

  return (
    <div className="container mx-auto px-4 py-12 md:py-16 max-w-5xl space-y-12">
      <div>
        <ButtonLink href="/" variant="ghost" size="sm" className="gap-2 text-xs mb-6 -ml-3">
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </ButtonLink>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold mb-3">
          <Scale className="w-3.5 h-3.5" />
          Public Accountability & Governance
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-foreground">
          Tinat Transparency Report
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl leading-relaxed">
          Open operational metrics regarding health research studies, participant safety safeguards,
          ethics review gating, and platform token accounting under Ethiopian Proclamation No. 1321/2024.
        </p>
        {metricsUnavailable && (
          <p className="mt-4 max-w-2xl rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
            Live metrics are temporarily unavailable. The values shown on this page are not confirmed operational totals.
          </p>
        )}
      </div>

      {/* Main Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-6 rounded-md border border-border bg-card space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Research Studies</span>
            <FileCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-bold text-foreground">{totalStudies}</div>
          <div className="text-xs text-muted-foreground">
            {activeStudies} Active &bull; {fundedStudies} Funded &bull; {freeStudies} Free
          </div>
        </div>

        <div className="p-6 rounded-md border border-border bg-card space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Total Participants</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-bold text-foreground">{totalParticipants.toLocaleString()}</div>
          <div className="text-xs text-muted-foreground">
            {totalResponses.toLocaleString()} completed research answers
          </div>
        </div>

        <div className="p-6 rounded-md border border-border bg-card space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Ethics Approvals</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-bold text-foreground">{verifiedEthics}</div>
          <div className="text-xs text-muted-foreground">
            {ethicsExemptions} documented minimal-risk exemptions
          </div>
        </div>

        <div className="p-6 rounded-md border border-border bg-card space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Credits Issued</span>
            <Coins className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-bold text-foreground">
            {(creditSums._sum.creditsSpent || 0).toLocaleString()} TC
          </div>
          <div className="text-xs text-muted-foreground">
            0 ETB cash value (Internal tokens only)
          </div>
        </div>
      </div>

      {/* Regulatory & Safety Invariants */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-md border border-border bg-card space-y-3">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Data Protection Safeguards (Proclamation 1321/2024)
          </h3>
          <ul className="text-xs space-y-2 text-muted-foreground leading-relaxed">
            <li>
              <strong>Respondent Code Separation:</strong> Research answers are strictly decoupled from participant accounts and National ID (Fayda) hashes.
            </li>
            <li>
              <strong>Automated De-identification:</strong> Direct identifiers and IP hashes are purged from export datasets; rare categories (&lt;5 respondents) are suppressed.
            </li>
            <li>
              <strong>Participant Withdrawal:</strong> Participants can stop at any time; partial responses are automatically purged upon withdrawal.
            </li>
          </ul>
        </div>

        <div className="p-6 rounded-md border border-border bg-card space-y-3">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-600" />
            Financial Consumer Protection Policy
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {CREDITS_DISCLAIMER}
          </p>
          <div className="p-3 rounded-md border border-emerald-500/20 bg-emerald-500/5 text-xs text-emerald-800 dark:text-emerald-300">
            &#10003; <strong>Zero Real-Money Risk:</strong> External cash deposits and fiat payouts are currently unavailable. Tinat Credits have no cash value.
          </div>
        </div>
      </div>

      {/* Moderation & Governance SLAs */}
      <div className="p-6 rounded-md border border-border bg-card space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Flag className="w-5 h-5 text-amber-600" />
              Community Moderation & Reporting Queue
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Reports submitted by participants are triaged under our 7-day governance SLA.
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-sm bg-muted text-muted-foreground">
            7-Day SLA
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3 rounded-md border border-border bg-muted/20">
            <span className="text-muted-foreground block">Total Reports Received:</span>
            <span className="text-lg font-bold text-foreground">{totalReports}</span>
          </div>
          <div className="p-3 rounded-md border border-border bg-muted/20">
            <span className="text-muted-foreground block">Resolved & Documented:</span>
            <span className="text-lg font-bold text-emerald-600">{resolvedReports}</span>
          </div>
          <div className="p-3 rounded-md border border-border bg-muted/20">
            <span className="text-muted-foreground block">Resolution Compliance:</span>
            <span className="text-lg font-bold text-foreground">
            {totalReports > 0
              ? `${Math.round((resolvedReports / totalReports) * 100)}%`
              : "N/A"}
            </span>
            {totalReports === 0 && (
              <span className="block text-muted-foreground">
                No reports have been submitted yet.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Ethics Advisory Board Roster & Decisions */}
      {(boardMembers.length > 0 || boardDecisions.length > 0) && (
        <div className="space-y-6">
          {boardMembers.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-600" />
                Active Ethics Advisory Board Members
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {boardMembers.map((member) => (
                  <div key={member.id} className="p-4 rounded-md border border-border bg-card text-xs space-y-1">
                    <div className="font-semibold text-foreground text-sm">{member.name}</div>
                    <div className="text-emerald-700 dark:text-emerald-400 font-medium">{member.role}</div>
                    <div className="text-muted-foreground">{member.title} &middot; {member.institution}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {boardDecisions.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Building className="w-5 h-5 text-emerald-600" />
                Recent Ethics Advisory Board Resolutions
              </h3>

              <div className="space-y-3">
                {boardDecisions.map((decision) => (
                  <div key={decision.id} className="p-4 rounded-md border border-border bg-card text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h4 className="font-semibold text-foreground text-sm">{decision.title}</h4>
                      <span className="text-muted-foreground">
                        Meeting: {new Date(decision.meetingDate).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{decision.summary}</p>
                    <div className="pt-1 font-medium text-emerald-700 dark:text-emerald-400">
                      Resolution: {decision.resolution}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
