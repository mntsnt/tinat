"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Copy, Loader2 } from "lucide-react";
import { Button } from "./ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/Card";
import { Input } from "./ui/Input";

type PaymentStatus = "PENDING" | "SUCCESS" | "FAILED";

type FundingInfo = {
  enabled: boolean;
  amount: number;
  recipient: { name: string; phone: string } | null;
  latestPayment: {
    paymentReference: string | null;
    status: PaymentStatus;
    failureReason: string | null;
  } | null;
};

type Props = {
  studyId: string;
  amount: number;
};

function getErrorMessage(value: unknown, fallback: string): string {
  if (
    value &&
    typeof value === "object" &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return fallback;
}

function isFundingInfo(value: unknown): value is FundingInfo {
  if (!value || typeof value !== "object") return false;
  const info = value as Record<string, unknown>;
  if (
    typeof info.enabled !== "boolean" ||
    typeof info.amount !== "number" ||
    !("recipient" in info) ||
    !("latestPayment" in info)
  ) {
    return false;
  }
  if (info.recipient !== null) {
    if (!info.recipient || typeof info.recipient !== "object") return false;
    const recipient = info.recipient as Record<string, unknown>;
    if (typeof recipient.name !== "string" || typeof recipient.phone !== "string") return false;
  }
  if (info.latestPayment !== null) {
    if (!info.latestPayment || typeof info.latestPayment !== "object") return false;
    const payment = info.latestPayment as Record<string, unknown>;
    if (
      typeof payment.status !== "string" ||
      !["PENDING", "SUCCESS", "FAILED"].includes(payment.status) ||
      !(payment.paymentReference === null || typeof payment.paymentReference === "string") ||
      !(payment.failureReason === null || typeof payment.failureReason === "string")
    ) {
      return false;
    }
  }
  return true;
}

export default function FundStudyButton({ studyId, amount }: Props) {
  const router = useRouter();
  const [fundingInfo, setFundingInfo] = useState<FundingInfo | null>(null);
  const [reference, setReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  const refreshFundingInfo = useCallback(async () => {
    const response = await fetch(`/api/studies/${studyId}/fund`, { cache: "no-store" });
    const data: unknown = await response.json();
    if (!response.ok) throw new Error(getErrorMessage(data, "Could not load Telebirr payment details."));
    if (!isFundingInfo(data)) throw new Error("The server returned invalid Telebirr payment details.");

    setFundingInfo(data);
    if (data.latestPayment?.status === "PENDING" && data.latestPayment.paymentReference) {
      setReference(data.latestPayment.paymentReference);
    }
    if (data.latestPayment?.status === "SUCCESS") {
      setMessage("Telebirr payment verified. Study funding is complete.");
      router.refresh();
    } else if (data.latestPayment?.status === "FAILED") {
      setMessage("");
      setError(data.latestPayment.failureReason || "This payment could not be verified. Submit a new reference.");
    }
  }, [router, studyId]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        await refreshFundingInfo();
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load payment details.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [refreshFundingInfo]);

  useEffect(() => {
    if (fundingInfo?.latestPayment?.status !== "PENDING") return;
    const interval = window.setInterval(() => {
      void refreshFundingInfo().catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Could not refresh payment status.");
      });
    }, 5000);
    return () => window.clearInterval(interval);
  }, [fundingInfo?.latestPayment?.status, refreshFundingInfo]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/studies/${studyId}/fund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: reference.trim() }),
      });
      const data: unknown = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(data, "Could not verify this Telebirr payment."));

      setMessage(
        data && typeof data === "object" && "message" in data && typeof data.message === "string"
          ? data.message
          : "Payment verification started."
      );
      await refreshFundingInfo();
    } catch (submitError) {
      let errorMessage = submitError instanceof Error
        ? submitError.message
        : "Could not verify this Telebirr payment.";
      try {
        await refreshFundingInfo();
      } catch (refreshError) {
        const refreshMessage = refreshError instanceof Error
          ? refreshError.message
          : "Could not refresh the payment status.";
        errorMessage = `${errorMessage} ${refreshMessage}`;
      }
      setError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyNumber() {
    const phone = fundingInfo?.recipient?.phone;
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Could not copy the Telebirr number. Select and copy it manually.");
    }
  }

  const pending = fundingInfo?.latestPayment?.status === "PENDING";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Fund study by Telebirr</CardTitle>
        <CardDescription>
          Transfer the exact remaining study budget, then submit its transaction reference for verification.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg bg-muted/50 p-4">
          <p className="text-sm text-muted-foreground">Amount due</p>
          <p className="text-xl font-semibold text-foreground">
            {(fundingInfo?.amount ?? amount).toLocaleString()} ETB
          </p>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading payment details...
          </div>
        ) : fundingInfo?.enabled && fundingInfo.recipient ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
              <div>
                <p className="font-medium text-foreground">{fundingInfo.recipient.name}</p>
                <p className="text-sm text-muted-foreground">
                  Telebirr · <span className="font-mono">{fundingInfo.recipient.phone}</span>
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={copyNumber}>
                <Copy className="mr-2 h-4 w-4" /> {copied ? "Copied" : "Copy number"}
              </Button>
            </div>

            {pending ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                <span>Verifying reference {fundingInfo.latestPayment?.paymentReference}...</span>
                <Button type="button" variant="outline" size="sm" onClick={() => void refreshFundingInfo()}>
                  Refresh status
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <Input
                  id="study-telebirr-reference"
                  label="Telebirr transaction reference"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  maxLength={255}
                  required
                  disabled={submitting || (fundingInfo?.amount ?? amount) <= 0}
                />
                <Button
                  type="submit"
                  isLoading={submitting}
                  disabled={!reference.trim() || (fundingInfo?.amount ?? amount) <= 0}
                >
                  Verify Telebirr payment
                </Button>
              </form>
            )}
          </>
        ) : (
          <p role="status" className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            Telebirr study funding is not enabled or configured on this server yet.
          </p>
        )}

        {message && (
          <p role="status" className="flex items-start gap-2 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {message}
          </p>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
