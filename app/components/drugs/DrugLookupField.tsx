"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, LoaderCircle, Search, X } from "lucide-react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";

type Drug = {
  rxcui: string;
  normalizedName: string;
  searchAliases: string[];
  brandNames: string[];
  genericNames: string[];
  route: string[];
  indications: string | null;
  dosage: string | null;
  warnings: string | null;
  contraindications: string | null;
  adverseReactions: string | null;
  drugInteractions: string | null;
};

type LookupResponse = {
  source?: "cache" | "live";
  drug?: Drug;
  error?: string;
};

export function DrugLookupField({
  onSelect,
  initialQuery = "",
}: {
  onSelect?: (drug: { rxcui: string; name: string; rawInput: string }) => void;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [drug, setDrug] = useState<Drug | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState("");

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => window.clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setDrug(null);
      setError("");
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(`/api/drugs/lookup?q=${encodeURIComponent(debouncedQuery)}`, { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as LookupResponse;
        if (!response.ok) throw new Error(data.error || "No drug reference found.");
        setDrug(data.drug ?? null);
        setSource(data.source ?? "");
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setDrug(null);
        setError(reason instanceof Error ? reason.message : "Drug lookup failed.");
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [debouncedQuery]);

  const sections = useMemo(
    () =>
      drug
        ? [
            ["Indications", drug.indications],
            ["Dosage", drug.dosage],
            ["Warnings", drug.warnings],
            ["Contraindications", drug.contraindications],
            ["Drug interactions", drug.drugInteractions],
            ["Adverse reactions", drug.adverseReactions],
          ].filter(([, value]) => Boolean(value)) as [string, string][]
        : [],
    [drug],
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search Paracetamol, Frusemide..."
          className="pl-9 pr-10"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted"
            aria-label="Clear drug search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 rounded-lg border border-border p-4 text-sm text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Looking up drug identity...
        </div>
      )}

      {!loading && debouncedQuery.length >= 2 && error && (
        <div className="rounded-lg border border-border p-4 text-sm text-muted-foreground">{error}</div>
      )}

      {drug && !loading && (
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Normalized name</div>
              <h2 className="text-xl font-semibold">{drug.normalizedName}</h2>
            </div>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              RxCUI {drug.rxcui}
            </span>
          </div>

          {(drug.route.length > 0 || drug.genericNames.length > 0 || drug.brandNames.length > 0) && (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {drug.route.length > 0 && (
                <div>
                  <dt className="font-medium">Route</dt>
                  <dd className="text-muted-foreground">{drug.route.join(", ")}</dd>
                </div>
              )}
              {drug.genericNames.length > 0 && (
                <div>
                  <dt className="font-medium">Generic aliases</dt>
                  <dd className="text-muted-foreground">{drug.genericNames.join(", ")}</dd>
                </div>
              )}
              {drug.brandNames.length > 0 && (
                <div className="sm:col-span-2">
                  <dt className="font-medium">Brand aliases</dt>
                  <dd className="text-muted-foreground">{drug.brandNames.join(", ")}</dd>
                </div>
              )}
            </dl>
          )}

          {onSelect && (
            <Button
              type="button"
              onClick={() =>
                onSelect({ rxcui: drug.rxcui, name: drug.normalizedName, rawInput: debouncedQuery })
              }
              className="gap-2"
            >
              <Check className="h-4 w-4" />
              Select for form
            </Button>
          )}

          {sections.length > 0 ? (
            <div className="space-y-2">
              {sections.map(([title, content]) => (
                <details key={title} className="group rounded-lg border border-border">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-3 font-medium">
                    {title}
                    <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="whitespace-pre-wrap border-t border-border px-3 py-3 text-sm leading-relaxed text-muted-foreground">
                    {content}
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No openFDA label sections were returned for this identity.</p>
          )}

          {source && <p className="text-xs text-muted-foreground">Source: {source}</p>}
          <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
            RxNorm/openFDA data is provided for research reference only. It is not a prescribing, dispensing,
            diagnosis, or clinical safety decision aid. Confirm against current local formularies and professional guidance.
          </p>
        </Card>
      )}
    </div>
  );
}
