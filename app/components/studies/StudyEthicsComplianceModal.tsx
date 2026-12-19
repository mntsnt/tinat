"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck,
  Loader2,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { CURRENT_POLICY_VERSIONS } from "@/lib/governance/policies";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";

export type ResearcherPolicyKey = "charter" | "code-of-conduct" | "dpa";

interface PolicyItem {
  key: ResearcherPolicyKey;
  label: string;
  href: string;
  version: string;
  summary: string;
}

const RESEARCHER_POLICIES: PolicyItem[] = [
  {
    key: "charter",
    label: "Research Ethics Charter",
    href: "/charter",
    version: CURRENT_POLICY_VERSIONS.CHARTER,
    summary: "Mandatory IRB verification, informed consent, and zero-minor protection rules.",
  },
  {
    key: "code-of-conduct",
    label: "Researcher Code of Conduct",
    href: "/code-of-conduct",
    version: CURRENT_POLICY_VERSIONS.CODE_OF_CONDUCT,
    summary: "Scientific integrity, respectful recruitment, and non-coercive compensation.",
  },
  {
    key: "dpa",
    label: "Data Processing Agreement (DPA)",
    href: "/dpa",
    version: CURRENT_POLICY_VERSIONS.DPA,
    summary: "Proclamation 1321/2024 pseudonymization, retention, and lawful processing duties.",
  },
];

interface EthicsApprovalState {
  status: "PENDING" | "VERIFIED" | "REJECTED" | "EXPIRED";
  committeeName: string;
  approvalNumber: string;
  approvalDate: string;
  expiryDate: string;
  adminNotes?: string | null;
}

export interface StudyEthicsComplianceModalProps {
  open: boolean;
  onClose: () => void;
  studyId?: string;
  initialError?: string;
  missingPolicies?: ResearcherPolicyKey[];
  onEthicsSubmitted?: () => void;
  onAgreementsAccepted?: () => void;
  onRetryPublish?: () => void;
}

export function StudyEthicsComplianceModal({
  open,
  onClose,
  studyId,
  initialError,
  missingPolicies,
  onEthicsSubmitted,
  onAgreementsAccepted,
  onRetryPublish,
}: StudyEthicsComplianceModalProps) {
  const [loading, setLoading] = useState(false);
  const [acceptedMap, setAcceptedMap] = useState<Record<ResearcherPolicyKey, string | null>>({
    charter: null,
    "code-of-conduct": null,
    dpa: null,
  });
  const [acceptingPolicy, setAcceptingPolicy] = useState<string | null>(null);

  const [ethicsApproval, setEthicsApproval] = useState<EthicsApprovalState | null>(null);
  const [ethicsExempt, setEthicsExempt] = useState(false);
  const [exemptionReason, setExemptionReason] = useState<string | null>(null);
  const [editingSubmission, setEditingSubmission] = useState(false);

  const [committeeName, setCommitteeName] = useState("");
  const [approvalNumber, setApprovalNumber] = useState("");
  const [approvalDate, setApprovalDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [attestationChecked, setAttestationChecked] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;

    async function loadState() {
      setLoading(true);
      setFormError("");
      setFormSuccess("");
      try {
        const requests: [Promise<Response>, Promise<Response> | null] = [
          fetch("/api/user/policy-acceptance"),
          studyId ? fetch(`/api/studies/${encodeURIComponent(studyId)}/ethics`) : null,
        ];
        const [policyRes, ethicsRes] = await Promise.all([
          requests[0],
          requests[1] ?? Promise.resolve(null),
        ]);

        if (active && policyRes.ok) {
          const policyData = await policyRes.json();
          const acc = policyData?.acceptances;
          if (acc) {
            setAcceptedMap({
              charter: acc.charterAcceptedAt || null,
              "code-of-conduct": acc.codeOfConductAcceptedAt || null,
              dpa: acc.dpaAcceptedAt || null,
            });
          }
        }

        if (active && ethicsRes && ethicsRes.ok) {
          const ethicsData = await ethicsRes.json();
          const approval: EthicsApprovalState | null = ethicsData?.ethicsApproval ?? null;
          setEthicsApproval(approval);
          setEthicsExempt(Boolean(ethicsData?.ethicsExempt));
          setExemptionReason(ethicsData?.ethicsExemptionReason ?? null);

          if (approval) {
            setCommitteeName(approval.committeeName || "");
            setApprovalNumber(approval.approvalNumber || "");
            setApprovalDate(approval.approvalDate ? approval.approvalDate.slice(0, 10) : "");
            setExpiryDate(approval.expiryDate ? approval.expiryDate.slice(0, 10) : "");
          }
          setEditingSubmission(
            !approval || approval.status === "REJECTED" || approval.status === "EXPIRED"
          );
        }
      } catch {
        if (active) setFormError("Could not load compliance status. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadState();
    return () => {
      active = false;
    };
  }, [open, studyId]);

  async function acceptPolicies(keys: ResearcherPolicyKey[]) {
    for (const key of keys) {
      if (acceptedMap[key]) continue;
      const policy = RESEARCHER_POLICIES.find((p) => p.key === key);
      const res = await fetch("/api/user/policy-acceptance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policy: key, version: policy?.version }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `Failed to accept ${policy?.label || key}.`);
      }
      setAcceptedMap((prev) => ({ ...prev, [key]: new Date().toISOString() }));
    }
  }

  async function handleAcceptSingle(key: ResearcherPolicyKey) {
    setAcceptingPolicy(key);
    setFormError("");
    try {
      await acceptPolicies([key]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to record agreement acceptance.");
    } finally {
      setAcceptingPolicy(null);
    }
  }

  async function handleAcceptAllAndContinue() {
    setSubmitting(true);
    setFormError("");
    try {
      const targetKeys: ResearcherPolicyKey[] =
        missingPolicies && missingPolicies.length > 0
          ? Array.from(new Set<ResearcherPolicyKey>([...missingPolicies, "charter"]))
          : RESEARCHER_POLICIES.map((p) => p.key);
      await acceptPolicies(targetKeys);
      setFormSuccess("Agreements accepted.");
      onAgreementsAccepted?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to accept agreements.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitEthics(event: React.FormEvent) {
    event.preventDefault();
    if (!studyId) return;

    if (!attestationChecked) {
      setFormError(
        "Please check the confirmation box accepting the Research Ethics Charter."
      );
      return;
    }

    const hasAnyEthicsField = Boolean(
      committeeName.trim() || approvalNumber.trim() || approvalDate || expiryDate || documentFile
    );
    if (!hasAnyEthicsField) {
      setSubmitting(true);
      setFormError("");
      setFormSuccess("");
      try {
        await acceptPolicies(RESEARCHER_POLICIES.map((p) => p.key));
        setFormSuccess("Researcher agreements accepted.");
        onAgreementsAccepted?.();
        if (onRetryPublish) {
          onClose();
          onRetryPublish();
        }
      } catch (err) {
        setFormError(err instanceof Error ? err.message : "Failed to accept agreements.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!committeeName.trim() || !approvalNumber.trim() || !approvalDate || !expiryDate) {
      setFormError(
        "To attach Institutional Ethics Approval, fill in Committee Name, Approval Number, Approval Date, and Expiry Date — or leave all IRB fields blank to publish without one."
      );
      return;
    }

    setSubmitting(true);
    setFormError("");
    setFormSuccess("");

    try {
      // Ensure governance agreements are accepted alongside ethics submission
      await acceptPolicies(RESEARCHER_POLICIES.map((p) => p.key));

      const body = new FormData();
      body.append("committeeName", committeeName.trim());
      body.append("approvalNumber", approvalNumber.trim());
      body.append("approvalDate", approvalDate);
      body.append("expiryDate", expiryDate);
      if (documentFile) {
        body.append("document", documentFile);
      }

      const res = await fetch(`/api/studies/${encodeURIComponent(studyId)}/ethics`, {
        method: "POST",
        body,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit Institutional Ethics Approval.");
      }

      setEthicsApproval(data.ethicsApproval);
      setEditingSubmission(false);
      setFormSuccess(
        "Optional Institutional Ethics Approval submitted for administrative verification."
      );
      onEthicsSubmitted?.();
      if (onRetryPublish) {
        onClose();
        onRetryPublish();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open || typeof document === "undefined") return null;

  const isVerifiedOrExempt = ethicsExempt || ethicsApproval?.status === "VERIFIED";
  const allPoliciesAccepted = RESEARCHER_POLICIES.every((p) => Boolean(acceptedMap[p.key]));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tinat-ethics-compliance-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-md border border-border bg-card shadow-lg"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <h2
              id="tinat-ethics-compliance-modal-title"
              className="text-sm font-semibold text-foreground"
            >
              {studyId
                ? "Ethics Approval & Researcher Agreement"
                : "Researcher Governance Agreements"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close compliance dialog"
            className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Gate notice */}
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-200 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {initialError ||
                  (studyId
                    ? "Accept the required researcher governance agreements below to publish your study. Submitting Institutional Ethics Approval is optional."
                    : "Review and accept the required researcher governance agreements to continue.")}
              </span>
            </p>
            <p className="text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/80">
              Tinat ethics verification is an administrative review gate to confirm platform protocol
              compliance and does not replace independent Institutional Review Board (IRB) or
              national ethics committee approval.
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>Loading compliance status…</span>
            </div>
          ) : (
            <>
              {/* Step 1: Researcher Agreements */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    1. Researcher Governance Agreements
                  </h3>
                  {!allPoliciesAccepted && !studyId && (
                    <span className="text-[11px] text-muted-foreground">
                      Required before creating studies
                    </span>
                  )}
                </div>

                <div className="divide-y divide-border rounded-md border border-border bg-background">
                  {RESEARCHER_POLICIES.map((policy) => {
                    const acceptedAt = acceptedMap[policy.key];
                    const isAccepting = acceptingPolicy === policy.key;
                    return (
                      <div
                        key={policy.key}
                        className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-foreground">
                              {policy.label}
                            </span>
                            <Link
                              href={policy.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline dark:text-emerald-400"
                            >
                              Read
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </div>
                          <p className="text-[11px] text-muted-foreground">{policy.summary}</p>
                        </div>

                        <div className="shrink-0">
                          {acceptedAt ? (
                            <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Accepted
                            </span>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={Boolean(acceptingPolicy) || submitting}
                              onClick={() => void handleAcceptSingle(policy.key)}
                              className="h-7 text-[11px]"
                            >
                              {isAccepting ? "Accepting…" : "Accept"}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Pre-creation / Publish agreements action */}
              {(!studyId || (studyId && (!allPoliciesAccepted || (missingPolicies && missingPolicies.length > 0)))) && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {!studyId && (
                    <Button type="button" variant="outline" size="sm" onClick={onClose}>
                      Cancel
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={submitting}
                    onClick={() => void handleAcceptAllAndContinue()}
                    className="bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                  >
                    {submitting
                      ? "Recording…"
                      : studyId
                      ? "Accept Agreements & Publish Study"
                      : "Accept Agreements & Continue"}
                  </Button>
                </div>
              )}

              {/* Step 2: Study Institutional Ethics Approval */}
              {studyId && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      2. Study Institutional Ethics Approval (Optional)
                    </h3>
                    {ethicsExempt ? (
                      <span className="rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        EXEMPT (ADMIN APPROVED)
                      </span>
                    ) : ethicsApproval ? (
                      <span
                        className={`rounded-sm border px-2 py-0.5 text-[10px] font-semibold ${
                          ethicsApproval.status === "VERIFIED"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : ethicsApproval.status === "PENDING"
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-destructive/30 bg-destructive/10 text-destructive"
                        }`}
                      >
                        {ethicsApproval.status}
                      </span>
                    ) : (
                      <span className="rounded-sm border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        NOT SUBMITTED
                      </span>
                    )}
                  </div>

                  {isVerifiedOrExempt ? (
                    <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                      <div className="flex items-start gap-2.5 text-xs">
                        <FileCheck className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                        <div>
                          <p className="font-semibold text-foreground">
                            {ethicsExempt
                              ? "Administrative Ethics Exemption Granted"
                              : "Institutional Ethics Approval Verified"}
                          </p>
                          <p className="mt-0.5 text-muted-foreground">
                            {ethicsExempt
                              ? exemptionReason
                              : `${ethicsApproval?.committeeName} (${ethicsApproval?.approvalNumber})`}
                          </p>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={onClose}>
                          Close
                        </Button>
                        {onRetryPublish && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              onClose();
                              onRetryPublish();
                            }}
                            className="bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                          >
                            Publish Study Now
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : ethicsApproval?.status === "PENDING" && !editingSubmission ? (
                    <div className="rounded-md border border-border bg-background p-4 space-y-3 text-xs">
                      <div className="flex items-start gap-2.5">
                        <Clock className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-semibold text-foreground">
                            Submitted — Pending Administrative Review
                          </p>
                          <p className="text-muted-foreground">
                            Committee: <strong className="text-foreground">{ethicsApproval.committeeName}</strong>{" "}
                            · Ref: <strong className="text-foreground">{ethicsApproval.approvalNumber}</strong>
                          </p>
                          <p className="text-muted-foreground">
                            Valid {new Date(ethicsApproval.approvalDate).toLocaleDateString()} –{" "}
                            {new Date(ethicsApproval.expiryDate).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingSubmission(true)}
                        >
                          Update Details
                        </Button>
                        {onRetryPublish ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              onClose();
                              onRetryPublish();
                            }}
                            className="bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                          >
                            Publish Study Now
                          </Button>
                        ) : (
                          <Button type="button" size="sm" onClick={onClose}>
                            Done
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitEthics} className="space-y-3.5 rounded-md border border-border bg-background p-4">
                      {ethicsApproval?.adminNotes &&
                        (ethicsApproval.status === "REJECTED" ||
                          ethicsApproval.status === "EXPIRED") && (
                          <div className="rounded-sm border border-destructive/30 bg-destructive/5 p-2.5 text-xs text-destructive">
                            <strong>Reviewer note:</strong> {ethicsApproval.adminNotes}
                          </div>
                        )}

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-foreground">
                            Institutional Ethics Committee / IRB Name <span className="text-muted-foreground font-normal">(optional)</span>
                          </label>
                          <Input
                            value={committeeName}
                            onChange={(e) => setCommitteeName(e.target.value)}
                            placeholder="e.g. Addis Ababa University CHS Institutional Review Board"
                            className="text-xs"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-foreground">
                            Approval Reference Number <span className="text-muted-foreground font-normal">(optional)</span>
                          </label>
                          <Input
                            value={approvalNumber}
                            onChange={(e) => setApprovalNumber(e.target.value)}
                            placeholder="e.g. IRB/2026/041"
                            className="text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-foreground">
                            Approval Date <span className="text-muted-foreground font-normal">(optional)</span>
                          </label>
                          <Input
                            type="date"
                            value={approvalDate}
                            onChange={(e) => setApprovalDate(e.target.value)}
                            className="text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-foreground">
                            Expiry Date <span className="text-muted-foreground font-normal">(optional)</span>
                          </label>
                          <Input
                            type="date"
                            value={expiryDate}
                            onChange={(e) => setExpiryDate(e.target.value)}
                            className="text-xs"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-foreground">
                            Approval Letter (PDF, PNG, or JPG — optional)
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-sm border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground hover:bg-muted/40">
                            <span className="inline-flex items-center gap-2 truncate">
                              <Upload className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {documentFile ? documentFile.name : "Choose IRB approval document…"}
                              </span>
                            </span>
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                              className="sr-only"
                              onChange={(e) => setDocumentFile(e.target.files?.[0] ?? null)}
                            />
                          </label>
                        </div>
                      </div>

                      <label className="flex items-start gap-2.5 rounded-sm border border-border bg-muted/25 p-3 text-xs leading-relaxed cursor-pointer">
                        <input
                          type="checkbox"
                          checked={attestationChecked}
                          onChange={(e) => setAttestationChecked(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-input text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-foreground">
                          I accept the{" "}
                          <Link
                            href="/charter"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold underline underline-offset-2"
                          >
                            Research Ethics Charter
                          </Link>{" "}
                          and confirm that this study complies with Tinat ethical and participant
                          protection requirements.
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {ethicsApproval?.status === "PENDING" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingSubmission(false)}
                          >
                            Cancel
                          </Button>
                        )}
                        <Button type="button" variant="outline" size="sm" onClick={onClose}>
                          Close
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={submitting}
                          className="bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                        >
                          {submitting
                            ? "Submitting…"
                            : committeeName.trim() || approvalNumber.trim() || approvalDate || expiryDate || documentFile
                            ? onRetryPublish
                              ? "Submit Ethics & Publish"
                              : "Accept & Submit Ethics Approval"
                            : onRetryPublish
                            ? "Accept Agreements & Publish"
                            : "Accept Charter & Continue"}
                        </Button>
                      </div>
                    </form>
                  )}
                </section>
              )}

              {formError && (
                <p
                  role="alert"
                  className="rounded-sm border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  {formError}
                </p>
              )}
              {formSuccess && (
                <p className="rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  {formSuccess}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
