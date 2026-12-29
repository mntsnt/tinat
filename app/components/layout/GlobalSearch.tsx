"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Users } from "lucide-react";

type SearchStudy = { id: string; title: string; status: string; href: string };
type SearchUser = { id: string; name: string; email: string; role: string };

export function GlobalSearch({
  variant = "compact",
  collapsed = false,
}: {
  variant?: "compact" | "sidebar";
  collapsed?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [studies, setStudies] = useState<SearchStudy[]>([]);
  const [users, setUsers] = useState<SearchUser[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setStudies([]);
      setUsers([]);
      return;
    }
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        if (!response.ok) throw new Error("Search failed");
        const data = await response.json();
        setStudies(data.studies || []);
        setUsers(data.users || []);
      } catch {
        setStudies([]);
        setUsers([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [open, query]);

  function navigate(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <>
      {variant === "sidebar" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={collapsed ? "Search (Ctrl K)" : undefined}
          className={
            collapsed
              ? "flex h-9 w-9 mx-auto items-center justify-center rounded-xl border border-border/70 bg-background/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              : "flex h-9 w-full items-center gap-2 rounded-xl border border-border/70 bg-background/70 px-3 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          }
          aria-label="Search"
        >
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left truncate">Search…</span>
              <kbd className="rounded-md border border-border/80 bg-muted/70 px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground">
                Ctrl K
              </kbd>
            </>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-8 w-8 items-center justify-center gap-2 rounded-lg text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:w-auto sm:border sm:border-border/70 sm:bg-background/70 sm:px-2.5"
          aria-label="Search"
        >
          <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden rounded border border-border/80 bg-muted/70 px-1 py-0.5 font-mono text-[11px] leading-none sm:inline">
            Ctrl K
          </kbd>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 px-4 pt-[12vh]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Global search"
            className="w-full max-w-xl overflow-hidden rounded-md border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search studies or users..."
                className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
              <kbd className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">Esc</kbd>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {loading ? (
                <p className="px-3 py-8 text-center text-xs text-muted-foreground">Searching...</p>
              ) : query.trim().length < 2 ? (
                <p className="px-3 py-8 text-center text-xs text-muted-foreground">Enter at least 2 characters.</p>
              ) : studies.length === 0 && users.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-muted-foreground">No results found.</p>
              ) : (
                <>
                  {studies.map((study) => (
                    <button
                      key={study.id}
                      type="button"
                      onClick={() => navigate(study.href)}
                      className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-muted"
                    >
                      <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{study.title}</span>
                        <span className="text-[11px] text-muted-foreground">Study · {study.status}</span>
                      </span>
                    </button>
                  ))}
                  {users.map((result) => (
                    <button
                      key={result.id}
                      type="button"
                      onClick={() => navigate("/admin/users")}
                      className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-muted"
                    >
                      <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{result.name}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{result.email} · {result.role}</span>
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
