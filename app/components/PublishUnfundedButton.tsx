"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "./ui/Button";
import {
  StudyEthicsComplianceModal,
  type ResearcherPolicyKey,
} from "./studies/StudyEthicsComplianceModal";

type PublishUnfundedButtonProps = {
  studyId: string;
  label?: string;
  ethicsStatus?: string | null;
  ethicsExempt?: boolean;
};

export default function PublishUnfundedButton({
  studyId,
  label = "Publish Health Study Now",
  ethicsStatus,
  ethicsExempt = false,
}: PublishUnfundedButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [collectorFundingRequired, setCollectorFundingRequired] = useState(false);
  const [ethicsModalOpen, setEthicsModalOpen] = useState(false);
  const [missingPolicies, setMissingPolicies] = useState<ResearcherPolicyKey[] | undefined>(undefined);

  async function handlePublish() {
    setLoading(true);
    setError("");
    setCollectorFundingRequired(false);

    try {
      const response = await fetch(`/api/auth/studies/${studyId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "ACTIVE" }),
      });

      const data = await response.json();

      if (!response.ok) {
        const message = data.error || "Failed to publish study.";
        const needsCompliance =
          data.code === "ETHICS_APPROVAL_REQUIRED" ||
          data.code === "RESEARCHER_AGREEMENTS_REQUIRED" ||
          /ethics approval/i.test(message);

        if (needsCompliance) {
          setError(message);
          setMissingPolicies(Array.isArray(data.missingPolicies) ? data.missingPolicies : undefined);
          setEthicsModalOpen(true);
          return;
        }

        setError(message);
        setCollectorFundingRequired(
          data.code === "COLLECTOR_BUDGET_VERIFICATION_REQUIRED"
        );
        return;
      }

      window.location.reload();
    } catch (err) {
      console.error("Publishing error:", err);
      setError("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          className="bg-emerald-700 hover:bg-emerald-800 text-white dark:bg-emerald-600 dark:hover:bg-emerald-700"
          onClick={handlePublish}
          isLoading={loading}
        >
          {loading ? "Publishing..." : label}
        </Button>

        {!ethicsExempt && ethicsStatus !== "VERIFIED" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEthicsModalOpen(true)}
            className="text-xs"
          >
            {ethicsStatus === "PENDING" ? "Ethics: Pending Review" : "Ethics & Agreement"}
          </Button>
        )}
      </div>

      {error && (
        <div className="mt-2 text-xs font-medium text-destructive">
          <p>{error}</p>
          {collectorFundingRequired && (
            <Link
              href={`/researcher/studies/${studyId}?view=collectors`}
              className="mt-1 inline-block underline underline-offset-2"
            >
              Verify collector payment
            </Link>
          )}
        </div>
      )}

      <StudyEthicsComplianceModal
        open={ethicsModalOpen}
        onClose={() => setEthicsModalOpen(false)}
        studyId={studyId}
        initialError={error || undefined}
        missingPolicies={missingPolicies}
        onEthicsSubmitted={() => {
          setError("");
          router.refresh();
        }}
        onAgreementsAccepted={() => {
          setError("");
          setMissingPolicies(undefined);
          setEthicsModalOpen(false);
          void handlePublish();
        }}
        onRetryPublish={() => void handlePublish()}
      />
    </div>
  );
}
