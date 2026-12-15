"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "./ui/Button";

type PublishUnfundedButtonProps = {
  studyId: string;
  label?: string;
};

export default function PublishUnfundedButton({
  studyId,
  label = "Publish Health Study Now",
}: PublishUnfundedButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [collectorFundingRequired, setCollectorFundingRequired] = useState(false);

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
        setError(data.error || "Failed to publish study.");
        setCollectorFundingRequired(
          data.code === "COLLECTOR_BUDGET_VERIFICATION_REQUIRED"
        );
        return;
      }

      window.location.reload();
    } catch (error) {
      console.error("Publishing error:", error);
      setError("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <Button
        type="button"
        variant="primary"
        className="bg-emerald-600 hover:bg-emerald-700 text-white"
        onClick={handlePublish}
        isLoading={loading}
      >
        {loading ? "Publishing..." : label}
      </Button>

      {error && (
        <div className="mt-2 text-sm font-medium text-red-600">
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
    </div>
  );
}
