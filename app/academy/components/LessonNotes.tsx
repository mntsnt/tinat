"use client";

import React, { useState, useEffect } from "react";
import { X, Save, Check, LoaderCircle } from "lucide-react";
import { Button } from "@/app/components/ui/Button";

export function LessonNotes({
  lessonSlug,
  isOpen,
  onClose,
}: {
  lessonSlug: string;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/academy/notes?lessonSlug=${encodeURIComponent(lessonSlug)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "Failed to load note");
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        const serverNote = typeof data?.note?.content === "string" ? data.note.content : null;
        const localFallback = localStorage.getItem(`tinat_academy_note_${lessonSlug}`) || "";
        setContent(serverNote !== null ? serverNote : localFallback);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load saved notes.");
        setContent(localStorage.getItem(`tinat_academy_note_${lessonSlug}`) || "");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, lessonSlug]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/academy/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonSlug, content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Failed to save note");
      }
      localStorage.setItem(`tinat_academy_note_${lessonSlug}`, content);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save note");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <aside className="fixed inset-y-0 right-0 z-50 flex w-80 flex-col justify-between border-l border-border bg-background p-5 shadow-lg sm:w-96">
      <div>
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <div>
            <h4 className="text-sm font-bold text-foreground m-0">Personal Study Notes</h4>
            <span className="text-[10px] text-muted-foreground">Saved to your Tinat account</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex h-96 items-center justify-center rounded-md border border-border bg-muted/10 text-xs text-muted-foreground gap-2">
            <LoaderCircle className="h-4 w-4 animate-spin" />
            <span>Loading your notes...</span>
          </div>
        ) : (
          <textarea
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setSaved(false);
            }}
            placeholder="Jot down key takeaways, questions for your mentor, or research ideas..."
            className="h-96 w-full resize-none rounded-md border border-input bg-background p-3.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring"
          />
        )}

        {error && (
          <p className="mt-2 text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="pt-4 border-t border-border flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {saved ? (
            <span className="flex items-center gap-1 font-medium text-foreground">
              <Check className="h-3 w-3" /> Saved
            </span>
          ) : saving ? (
            "Saving..."
          ) : (
            "Ready to save"
          )}
        </span>
        <Button size="sm" onClick={handleSave} disabled={loading || saving} className="gap-1.5">
          {saving ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          {saving ? "Saving..." : "Save Note"}
        </Button>
      </div>
    </aside>
  );
}
