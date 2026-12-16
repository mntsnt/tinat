import { parseEtbCents } from "@/lib/payments/collectorCompensation";
import type { VerifyEtResult } from "@/lib/payments/verifyEt";

export type VerifyEtPaymentDecision = {
  status: "SUCCESS" | "FAILED";
  amountCents: number | null;
  currency: string;
  settlementMatched: boolean;
  failureReason: string | null;
};

export function evaluateVerifyEtPayment(
  result: VerifyEtResult | undefined,
  expectedAmountCents: number,
  amountDescription: string
): VerifyEtPaymentDecision {
  const amountCents = parseEtbCents(result?.amount);
  const currency = typeof result?.currency === "string" ? result.currency : "";
  const settlementMatched = result?.settlementAccountMatch?.matched === true;

  if (result?.processingStatus === "failed") {
    return {
      status: "FAILED",
      amountCents,
      currency,
      settlementMatched,
      failureReason: "Verify.et could not verify the transaction.",
    };
  }

  const success =
    result?.verified === true &&
    result.status === "success" &&
    currency === "ETB" &&
    amountCents === expectedAmountCents &&
    settlementMatched;
  const failureReason = success
    ? null
    : currency && currency !== "ETB"
      ? "The verified transaction currency was not ETB."
      : !currency
        ? "Verify.et did not confirm the transaction currency."
        : amountCents !== expectedAmountCents
          ? `The verified payment amount did not match the ${amountDescription}.`
          : !settlementMatched
            ? "The payment was not confirmed as received by Tinat's settlement account."
            : "The transaction was not verified as successful.";

  return {
    status: success ? "SUCCESS" : "FAILED",
    amountCents,
    currency,
    settlementMatched,
    failureReason,
  };
}
