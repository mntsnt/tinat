"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2 } from "lucide-react";

interface StudyDuplicateButtonProps {
  studyId: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
}

export function StudyDuplicateButton({
  studyId,
  label = "Duplicate",
  iconOnly = false,
  className = "",
}: StudyDuplicateButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleDuplicate() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/studies/${studyId}/duplicate`, {
        method: "POST",
      });
      const data = (await res.json()) as { study?: { id: string }; error?: string };
      if (!res.ok || !data.study?.id) {
        throw new Error(data.error || "Could not duplicate study.");
      }
      router.push(`/researcher/studies/new?draftId=${data.study.id}`);
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not duplicate study.");
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={() => void handleDuplicate()}
      title="Duplicate this study into a new draft"
      aria-label={iconOnly ? label : undefined}
      className={
        className ||
        (iconOnly
          ? "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          : "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50")
      }
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {!iconOnly && <span>{loading ? "Duplicating…" : label}</span>}
    </button>
  );
}
