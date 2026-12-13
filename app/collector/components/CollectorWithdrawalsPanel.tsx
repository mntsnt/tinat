"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Clock3,
  Edit3,
  Send,
  Smartphone,
  XCircle,
} from "lucide-react";
import { Badge } from "@/app/components/ui/Badge";
import { Button } from "@/app/components/ui/Button";

interface WithdrawalRequestItem {
  id: string;
  amountCents: number;
  telebirrNumber: string;
  status: "PENDING" | "APPROVED" | "PAID" | "REJECTED";
  paymentReference: string | null;
  adminNote: string | null;
  createdAt: string;
  paidAt: string | null;
}

interface CollectorSummary {
  totalEarnedCents: number;
  totalPaidCents: number;
  totalUnpaidCents: number;
  reservedPendingCents: number;
  availableToWithdrawCents: number;
}

export function CollectorWithdrawalsPanel({ onUpdated }: { onUpdated?: () => void }) {
  const [loading, setLoading] = useState(true);
  const [telebirrNumber, setTelebirrNumber] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(true);
  const [payoutsEnabled, setPayoutsEnabled] = useState(true);
  const [summary, setSummary] = useState<CollectorSummary | null>(null);
  const [requests, setRequests] = useState<WithdrawalRequestItem[]>([]);

  // Register/edit Telebirr state
  const [editingTelebirr, setEditingTelebirr] = useState(false);
  const [telebirrInput, setTelebirrInput] = useState("");
  const [savingTelebirr, setSavingTelebirr] = useState(false);

  // Request payout state
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/collector/withdrawals");
      if (res.ok) {
        const data = await res.json();
        setTelebirrNumber(data.telebirrNumber || null);
        setTelebirrInput(data.telebirrNumber || "");
        setIsVerified(Boolean(data.isVerified));
        setPayoutsEnabled(Boolean(data.payoutsEnabled));
        setSummary(data.summary || null);
        setRequests(data.requests || []);
        if (!data.telebirrNumber) setEditingTelebirr(true);
      }
    } catch (err) {
      console.error("Failed to load collector withdrawals:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveTelebirr(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSavingTelebirr(true);
    try {
      const res = await fetch("/api/collector/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telebirrNumber: telebirrInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save Telebirr number.");
      setTelebirrNumber(data.telebirrNumber);
      setTelebirrInput(data.telebirrNumber);
      setEditingTelebirr(false);
      setFeedback({ type: "success", text: `Telebirr number ${data.telebirrNumber} registered.` });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Failed to save Telebirr number." });
    } finally {
      setSavingTelebirr(false);
    }
  }

  async function handleRequestWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/collector/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountEtb: amountInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit withdrawal request.");
      setAmountInput("");
      setFeedback({
        type: "success",
        text: "Withdrawal request submitted for admin approval and Telebirr payout.",
      });
      await loadData();
      onUpdated?.();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Failed to submit withdrawal request." });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-md border border-border bg-card p-5 text-xs text-muted-foreground">
        Loading Telebirr payout summary...
      </div>
    );
  }

  if (!summary) return null;

  const availableEtb = (summary.availableToWithdrawCents / 100).toFixed(2);
  const reservedEtb = (summary.reservedPendingCents / 100).toFixed(2);

  return (
    <section
      id="withdrawals"
      className="rounded-md border border-border bg-card p-5 md:p-6 space-y-5 scroll-mt-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            <Banknote className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Telebirr Withdrawals</h2>
            <p className="text-xs text-muted-foreground">
              Request ETB payouts from your field collection earnings to your registered Telebirr account.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="text-right">
            <span className="text-muted-foreground block text-[11px]">Available to Withdraw</span>
            <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
              {availableEtb} ETB
            </span>
          </div>
          {summary.reservedPendingCents > 0 && (
            <div className="border-l border-border pl-3 text-right">
              <span className="text-muted-foreground block text-[11px]">Pending Approval</span>
              <span className="font-mono text-sm font-semibold text-amber-600 dark:text-amber-400">
                {reservedEtb} ETB
              </span>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-md border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {/* Registered Telebirr Account */}
        <div className="rounded-md border border-border bg-muted/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
              Registered Telebirr Number
            </span>
            {telebirrNumber && !editingTelebirr && (
              <button
                type="button"
                onClick={() => setEditingTelebirr(true)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                <Edit3 className="h-3 w-3" /> Change
              </button>
            )}
          </div>

          {editingTelebirr || !telebirrNumber ? (
            <form onSubmit={handleSaveTelebirr} className="space-y-2.5">
              <input
                type="tel"
                value={telebirrInput}
                onChange={(e) => setTelebirrInput(e.target.value)}
                placeholder="09XXXXXXXX or 07XXXXXXXX"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs sm:text-sm font-mono text-foreground"
                required
              />
              <div className="flex items-center gap-2">
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingTelebirr}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                >
                  {savingTelebirr ? "Saving..." : "Save Telebirr Number"}
                </Button>
                {telebirrNumber && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setTelebirrInput(telebirrNumber);
                      setEditingTelebirr(false);
                    }}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <div>
              <p className="font-mono text-lg font-bold text-foreground">{telebirrNumber}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Admin transfers approved ETB payouts directly to this registered number.
              </p>
            </div>
          )}
        </div>

        {/* Request Payout Form */}
        <form
          onSubmit={handleRequestWithdrawal}
          className="rounded-md border border-border bg-muted/20 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <label htmlFor="collector-withdraw-etb" className="text-xs font-semibold text-foreground">
              Request ETB Withdrawal
            </label>
            {summary.availableToWithdrawCents >= 100 && (
              <button
                type="button"
                onClick={() => setAmountInput(availableEtb)}
                className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Max ({availableEtb} ETB)
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                id="collector-withdraw-etb"
                type="number"
                step="0.01"
                min="1"
                max={availableEtb}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                disabled={
                  submitting ||
                  !telebirrNumber ||
                  !isVerified ||
                  !payoutsEnabled ||
                  summary.availableToWithdrawCents < 100
                }
                className="w-full rounded-md border border-input bg-background px-3 py-2 pr-12 text-xs sm:text-sm font-mono text-foreground disabled:opacity-50"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground">
                ETB
              </span>
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={
                submitting ||
                !telebirrNumber ||
                !isVerified ||
                !payoutsEnabled ||
                summary.availableToWithdrawCents < 100 ||
                !amountInput
              }
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Sending..." : "Request"}
            </Button>
          </div>

          {!isVerified ? (
            <p className="text-[11px] text-amber-600">Verify your email address before requesting payouts.</p>
          ) : !telebirrNumber ? (
            <p className="text-[11px] text-muted-foreground">Register your Telebirr number first.</p>
          ) : summary.availableToWithdrawCents < 100 ? (
            <p className="text-[11px] text-muted-foreground">
              Collect assigned paid surveys to accumulate withdrawable ETB (min 1.00 ETB).
            </p>
          ) : null}
        </form>
      </div>

      {/* Request History */}
      {requests.length > 0 && (
        <div className="space-y-2 pt-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Recent Withdrawal Requests
          </h3>
          <div className="divide-y divide-border rounded-md border border-border">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-foreground">
                      {(req.amountCents / 100).toFixed(2)} ETB
                    </span>
                    <span className="text-muted-foreground">&rarr;</span>
                    <span className="font-mono text-muted-foreground">{req.telebirrNumber}</span>
                    {req.status === "PAID" ? (
                      <Badge variant="success" className="gap-1 text-[10px]">
                        <CheckCircle2 className="h-3 w-3" /> Paid
                      </Badge>
                    ) : req.status === "REJECTED" ? (
                      <Badge variant="danger" className="gap-1 text-[10px]">
                        <XCircle className="h-3 w-3" /> Rejected
                      </Badge>
                    ) : (
                      <Badge variant="warning" className="gap-1 text-[10px]">
                        <Clock3 className="h-3 w-3" /> Pending Admin
                      </Badge>
                    )}
                  </div>
                  {req.paymentReference && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                      Telebirr Ref: {req.paymentReference}
                    </p>
                  )}
                  {req.adminNote && req.status === "REJECTED" && (
                    <p className="text-[11px] text-destructive">{req.adminNote}</p>
                  )}
                </div>

                <span className="text-[11px] text-muted-foreground shrink-0">
                  {new Date(req.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
