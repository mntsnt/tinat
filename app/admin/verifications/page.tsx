"use client";

import { useState, useEffect, useCallback } from "react";
import { ShieldCheck, ShieldAlert, CheckCircle, XCircle } from "lucide-react";
import { useConfirm } from "@/app/components/ui/ConfirmDialog";
import { Button } from "@/app/components/ui/Button";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";
import { EmptyState } from "@/app/components/ui/EmptyState";

type VerificationStatus = "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED";

interface Verification {
  id: string;
  verificationType: string;
  status: VerificationStatus;
  submittedAt: string;
  verificationReference?: string;
  user: { id: string; name: string; email: string; };
  reviewedBy?: { name: string; };
}

export default function AdminVerificationsPage() {
  const { confirm } = useConfirm();
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED">("PENDING");
  const [error, setError] = useState("");
  const [rejectTarget, setRejectTarget] = useState<Verification | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const fetchVerifications = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/verifications?status=${activeTab}`);
      const data = (await res.json().catch(() => ({}))) as {
        verifications?: Verification[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to fetch verifications.");
      setVerifications(data.verifications || []);
      setError("");
    } catch (error) {
      console.error("Failed to fetch verifications", error);
      setError(error instanceof Error ? error.message : "Failed to fetch verifications.");
    } finally {
      setIsLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchVerifications(), 0);
    return () => window.clearTimeout(timer);
  }, [fetchVerifications]);

  const handleUpdateStatus = async (id: string, status: string, reason?: string) => {
    setError("");
    try {
      const res = await fetch(`/api/admin/verifications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, rejectionReason: reason })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update verification status.");
      await fetchVerifications();
    } catch (error) {
      console.error("Failed to update status", error);
      setError(error instanceof Error ? error.message : "Failed to update verification status.");
    }
  };

  const tabs = ["PENDING", "VERIFIED", "REJECTED", "SUSPENDED"] as const;

  return (
    <PageShell className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Verifications
          </span>
        }
        description="Review identity verification requests for researchers and collectors."
      />

      <div className="flex border-b border-border gap-6">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-2.5 px-1 font-medium text-xs transition-colors cursor-pointer ${
              activeTab === tab ? "border-b-2 border-primary text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-muted-foreground">Loading requests...</div>
      ) : error ? (
        <div role="alert" className="py-12 text-center text-destructive">
          <p>{error}</p>
          <button type="button" onClick={() => void fetchVerifications()} className="mt-2 underline">
            Retry
          </button>
        </div>
      ) : verifications.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={`No ${activeTab.toLowerCase()} requests`}
          description="There are no verification requests in this status."
        />
      ) : (
        <div className="space-y-4">
          {verifications.map((v) => (
            <div key={v.id} className="bg-card border border-border rounded-md p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2 sm:gap-3">
                  <h3 className="min-w-0 break-words text-base font-bold text-foreground sm:text-lg">{v.user.name}</h3>
                  <span className="px-2 py-1 bg-muted text-muted-foreground text-xs font-semibold rounded-sm">
                    {v.verificationType}
                  </span>
                  <span className={`px-2 py-1 text-xs font-semibold rounded-sm ${
                    v.status === "VERIFIED" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" :
                    v.status === "PENDING" ? "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                  }`}>
                    {v.status}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-y-1 text-sm text-muted-foreground sm:grid-cols-2 sm:gap-x-8">
                  <p className="min-w-0 break-all sm:break-normal"><strong>Email:</strong> {v.user.email}</p>
                  <p className="min-w-0 break-all sm:break-normal"><strong>Ref (FAN):</strong> {v.verificationReference || "N/A"}</p>
                  <p><strong>Submitted:</strong> {new Date(v.submittedAt).toLocaleDateString()}</p>
                  {v.reviewedBy && <p><strong>Reviewed by:</strong> {v.reviewedBy.name}</p>}
                </div>
              </div>
              
              {activeTab === "PENDING" && (
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(v.id, "VERIFIED")}
                    className="flex items-center gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 px-3.5 py-2 rounded-sm hover:bg-emerald-500/20 transition text-xs font-semibold"
                  >
                    <CheckCircle className="w-4 h-4" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectTarget(v);
                      setRejectionReason("");
                    }}
                    className="flex items-center gap-1 bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 px-3.5 py-2 rounded-sm hover:bg-rose-500/20 transition text-xs font-semibold"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </div>
              )}
              {activeTab === "VERIFIED" && (
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: "Suspend Verification",
                        message: "Are you sure you want to suspend this user's verification?",
                        variant: "danger",
                        confirmText: "Suspend",
                      });
                      if (ok) handleUpdateStatus(v.id, "SUSPENDED");
                    }}
                    className="flex items-center gap-1 bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 px-3.5 py-2 rounded-sm hover:bg-rose-500/20 transition text-xs font-semibold"
                  >
                    <ShieldAlert className="w-4 h-4" /> Suspend
                  </button>
                </div>
              )}
              {activeTab === "SUSPENDED" && (
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(v.id, "VERIFIED")}
                    className="flex items-center gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 px-3.5 py-2 rounded-sm hover:bg-emerald-500/20 transition text-xs font-semibold"
                  >
                    <CheckCircle className="w-4 h-4" /> Restore
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-verification-title"
          onClick={() => !rejectSubmitting && setRejectTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md border border-border bg-card p-5 shadow-lg space-y-4"
          >
            <div>
              <h2 id="reject-verification-title" className="text-sm font-semibold text-foreground">
                Reject Verification Request
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Optionally explain why {rejectTarget.user.name}&apos;s request is being rejected.
              </p>
            </div>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter rejection reason (optional)..."
              className="w-full rounded-sm border border-input bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={rejectSubmitting}
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={rejectSubmitting}
                onClick={async () => {
                  setRejectSubmitting(true);
                  await handleUpdateStatus(rejectTarget.id, "REJECTED", rejectionReason.trim());
                  setRejectSubmitting(false);
                  setRejectTarget(null);
                }}
              >
                {rejectSubmitting ? "Rejecting…" : "Confirm Reject"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
