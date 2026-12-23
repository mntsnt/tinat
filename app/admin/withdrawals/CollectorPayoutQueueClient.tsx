"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";
import { Badge } from "@/app/components/ui/Badge";
import { Button } from "@/app/components/ui/Button";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { WalletCards } from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/Card";

interface AdminCollectorRequest {
  id: string;
  amountCents: number;
  telebirrNumber: string;
  status: "PENDING" | "APPROVED" | "PAID" | "REJECTED";
  paymentReference: string | null;
  adminNote: string | null;
  createdAt: string;
  paidAt: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    telebirrNumber: string | null;
    faydaVerified: boolean;
  };
  reviewedBy: { id: string; name: string } | null;
  collectorSummary: {
    totalEarnedCents: number;
    totalPaidCents: number;
    totalUnpaidCents: number;
  } | null;
}

export function CollectorPayoutQueueClient() {
  const [requests, setRequests] = useState<AdminCollectorRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<"PENDING" | "PAID" | "REJECTED" | "ALL">("PENDING");
  const [loading, setLoading] = useState(true);
  const [refInputs, setRefInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadRequests = useCallback(async () => {
    try {
      setLoading(true);
      const q = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
      const res = await fetch(`/api/admin/collector-withdrawals${q}`);
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
      }
    } catch (err) {
      console.error("Failed to load withdrawal queue:", err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleAction(reqItem: AdminCollectorRequest, action: "APPROVE_AND_PAY" | "REJECT") {
    setFeedback(null);
    setProcessingId(reqItem.id);
    try {
      const res = await fetch("/api/admin/collector-withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: reqItem.id,
          action,
          paymentReference: refInputs[reqItem.id]?.trim() || undefined,
          adminNote: noteInputs[reqItem.id]?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed.");

      setFeedback({
        type: "success",
        text:
          action === "APPROVE_AND_PAY"
            ? `Approved and recorded Telebirr payout (${(reqItem.amountCents / 100).toFixed(2)} ETB to ${reqItem.telebirrNumber}).`
            : `Rejected withdrawal request from ${reqItem.user.name}.`,
      });
      await loadRequests();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Could not process request." });
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(["PENDING", "PAID", "REJECTED", "ALL"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab
                  ? "bg-emerald-600 text-white"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab === "ALL" ? "All Requests" : tab.charAt(0) + tab.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-md border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs text-muted-foreground">
          Loading collector withdrawal requests...
        </div>
      ) : requests.length === 0 ? (
        <EmptyState
          icon={WalletCards}
          title="No withdrawal requests"
          description={`No ${statusFilter === "ALL" ? "" : `${statusFilter.toLowerCase()} `}collector Telebirr withdrawal requests.`}
        />
      ) : (
        <div className="space-y-3">
          {requests.map((item) => {
            const isPending = item.status === "PENDING" || item.status === "APPROVED";
            const amountEtb = (item.amountCents / 100).toFixed(2);
            const unpaidEtb = item.collectorSummary
              ? (item.collectorSummary.totalUnpaidCents / 100).toFixed(2)
              : "—";

            return (
              <Card key={item.id} className="border-border">
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-foreground">{item.user.name}</span>
                        {item.user.faydaVerified && (
                          <Badge variant="success" className="gap-1 text-[10px]">
                            <ShieldCheck className="h-3 w-3" /> Fayda Verified
                          </Badge>
                        )}
                        {item.status === "PAID" ? (
                          <Badge variant="success" className="gap-1 text-[10px]">
                            <CheckCircle2 className="h-3 w-3" /> Paid
                          </Badge>
                        ) : item.status === "REJECTED" ? (
                          <Badge variant="danger" className="gap-1 text-[10px]">
                            <XCircle className="h-3 w-3" /> Rejected
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="gap-1 text-[10px]">
                            <Clock3 className="h-3 w-3" /> Pending Review
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{item.user.email}</p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-foreground">
                          <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
                          Telebirr: {item.telebirrNumber}
                        </span>
                        <span className="text-muted-foreground">
                          Unpaid Collector Accruals:{" "}
                          <strong className="font-mono text-foreground">{unpaidEtb} ETB</strong>
                        </span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="inline-flex items-center gap-1.5 text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                        <Banknote className="h-4 w-4" />
                        {amountEtb} ETB
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Requested {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {isPending ? (
                    <div className="grid gap-2.5 sm:grid-cols-12 pt-3 border-t border-border">
                      <input
                        type="text"
                        value={refInputs[item.id] || ""}
                        onChange={(e) =>
                          setRefInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Telebirr Tx Ref (required to approve & pay)"
                        className="sm:col-span-5 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={noteInputs[item.id] || ""}
                        onChange={(e) =>
                          setNoteInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Optional note / rejection reason"
                        className="sm:col-span-3 rounded-md border border-input bg-background px-3 py-1.5 text-xs"
                      />
                      <div className="sm:col-span-4 flex items-center gap-2 justify-end">
                        <Button
                          type="button"
                          size="sm"
                          disabled={processingId === item.id}
                          onClick={() => handleAction(item, "APPROVE_AND_PAY")}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs flex-1 sm:flex-initial"
                        >
                          Approve &amp; Pay
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={processingId === item.id}
                          onClick={() => handleAction(item, "REJECT")}
                          className="text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-border text-xs text-muted-foreground flex flex-wrap justify-between gap-2">
                      <span>
                        {item.paymentReference ? (
                          <span className="font-mono text-emerald-700 dark:text-emerald-400">
                            Telebirr Tx Ref: {item.paymentReference}
                          </span>
                        ) : item.adminNote ? (
                          <span>Note: {item.adminNote}</span>
                        ) : null}
                      </span>
                      {item.reviewedBy && (
                        <span>Processed by {item.reviewedBy.name}</span>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
