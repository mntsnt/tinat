import { evaluateVerifyEtPayment } from "@/lib/payments/verifyEtPayment";
import type { VerifyEtResult } from "@/lib/payments/verifyEt";

export function evaluateCollectorFundingResult(
  result: VerifyEtResult | undefined,
  expectedAmountCents: number
): {
  status: "VERIFIED" | "FAILED";
  verifiedAmountCents: number | null;
  currency: string;
  settlementMatched: boolean;
  failureReason: string | null;
} {
  const decision = evaluateVerifyEtPayment(
    result,
    expectedAmountCents,
    "required collector budget"
  );

  return {
    status: decision.status === "SUCCESS" ? "VERIFIED" : "FAILED",
    verifiedAmountCents: decision.amountCents,
    currency: decision.currency,
    settlementMatched: decision.settlementMatched,
    failureReason: decision.failureReason,
  };
}
