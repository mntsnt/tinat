"use client";

import { useState, useEffect, useCallback } from "react";
import { ShieldCheck, ShieldAlert, CheckCircle, XCircle } from "lucide-react";
import { useConfirm } from "@/app/components/ui/ConfirmDialog";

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
    <div className="w-full space-y-5 px-4 py-5 md:px-6 md:py-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-primary" />
          Verifications
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Review identity verification requests for researchers and collectors.
        </p>
      </div>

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
        <div className="py-12 text-center text-muted-foreground bg-muted/50 rounded-lg border border-dashed border-border">
          No {activeTab.toLowerCase()} requests found.
        </div>
      ) : (
        <div className="space-y-4">
          {verifications.map((v) => (
            <div key={v.id} className="bg-card border border-border rounded-lg p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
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
                    onClick={() => handleUpdateStatus(v.id, "VERIFIED")}
                    className="flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-4 py-2 rounded-md hover:bg-emerald-100 transition text-sm font-medium"
                  >
                    <CheckCircle className="w-4 h-4" /> Approve
                  </button>
                  <button 
                    onClick={async () => {
                      const reason = prompt("Enter rejection reason (optional):");
                      if (reason !== null) handleUpdateStatus(v.id, "REJECTED", reason);
                    }}
                    className="flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200 px-4 py-2 rounded-md hover:bg-rose-100 transition text-sm font-medium"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </div>
              )}
              {activeTab === "VERIFIED" && (
                <div className="flex gap-2 shrink-0">
                   <button 
                    onClick={async () => {
                      const ok = await confirm({
                        title: "Suspend Verification",
                        message: "Are you sure you want to suspend this user's verification?",
                        variant: "danger",
                        confirmText: "Suspend",
                      });
                      if (ok) handleUpdateStatus(v.id, "SUSPENDED");
                    }}
                    className="flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200 px-4 py-2 rounded-md hover:bg-rose-100 transition text-sm font-medium"
                  >
                    <ShieldAlert className="w-4 h-4" /> Suspend
                  </button>
                </div>
              )}
              {activeTab === "SUSPENDED" && (
                <div className="flex gap-2 shrink-0">
                   <button 
                    onClick={() => handleUpdateStatus(v.id, "VERIFIED")}
                    className="flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-4 py-2 rounded-md hover:bg-emerald-100 transition text-sm font-medium"
                  >
                    <CheckCircle className="w-4 h-4" /> Restore
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
