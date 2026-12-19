"use client";

import { useEffect, useState } from "react";
import {
  BookmarkCheck,
  ExternalLink,
  LoaderCircle,
  Search,
  Trash2,
  Quote,
  Check,
  Download,
} from "lucide-react";
import {
  type LiteratureSearchSource,
  type ScholarXivPaper,
  getLiteratureIdentifier,
  generateApaCitation,
} from "@/lib/scholarxiv";
import {
  exportClinicalTrialsToCsv,
  formatClinicalTrialPhases,
} from "@/lib/clinicalTrials";

interface SavedReference extends ScholarXivPaper {
  id: string;
  savedAt: string;
  addedBy?: { id: string; name: string | null } | null;
}

interface ZoteroReference {
  id: string;
  zoteroUserId: string;
  itemKey: string;
  itemType: string;
  title: string;
  creators: string[];
  publicationDate: string | null;
  publicationTitle: string | null;
  doi: string | null;
  url: string | null;
  importedAt: string;
  importedBy?: { id: string; name: string | null } | null;
}

interface ZoteroLibraryItem {
  key: string;
  itemType: string;
  title: string;
  creators: string[];
  date: string | null;
  publicationTitle: string | null;
  doi: string | null;
  url: string | null;
}

interface ProjectLiteratureTabProps {
  projectId: string;
  canEdit: boolean;
}

function PaperDetails({ paper }: { paper: ScholarXivPaper }) {
  const [copiedCite, setCopiedCite] = useState(false);
  const isTrial = paper.source === "clinicaltrials";
  const identifier = getLiteratureIdentifier(paper.arxivId);
  const phases = isTrial ? formatClinicalTrialPhases(paper.metadata?.phase) : [];

  function copyCitation() {
    const text = generateApaCitation(paper);
    void navigator.clipboard.writeText(text);
    setCopiedCite(true);
    setTimeout(() => setCopiedCite(false), 2000);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {isTrial && (
          <span className="rounded-sm bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
            Clinical Trial
          </span>
        )}
        {isTrial && paper.metadata?.status && (
          <span className="rounded-sm bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
            {paper.metadata.status}
          </span>
        )}
        {isTrial &&
          phases.map((phase) => (
            <span key={phase} className="rounded-sm bg-muted px-2 py-0.5">
              {phase}
            </span>
          ))}
        {paper.publishedAt && (
          <span>{new Date(paper.publishedAt).toLocaleDateString()}</span>
        )}
        {!isTrial && paper.primaryCategory && (
          <span className="rounded-sm bg-muted px-2 py-0.5">
            {paper.primaryCategory}
          </span>
        )}
        <span>
          {isTrial
            ? identifier
            : paper.source === "pubmed"
              ? `PMID:${identifier}`
              : `arXiv:${identifier}`}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {isTrial
          ? `Sponsor: ${paper.authorsOrSponsor || paper.authors[0] || "Sponsor not listed"}`
          : paper.authors.length
            ? paper.authors.join(", ")
            : "Authors not listed"}
      </p>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground/90">
        {paper.abstract}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <a
          href={paper.url || paper.paperUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          {isTrial ? "View trial" : "View paper"} <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {paper.pdfUrl && (
          <a
            href={paper.pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            {paper.source === "pubmed" ? "PMC full text" : "PDF"} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        {paper.doi && (
          <a
            href={`https://doi.org/${encodeURIComponent(paper.doi)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            DOI <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <button
          type="button"
          onClick={copyCitation}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition ml-auto"
          title="Copy APA Citation"
        >
          {copiedCite ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-emerald-600 font-semibold">Copied APA!</span>
            </>
          ) : (
            <>
              <Quote className="h-3.5 w-3.5" />
              <span>Copy APA Citation</span>
            </>
          )}
        </button>
      </div>
    </>
  );
}

export function ProjectLiteratureTab({
  projectId,
  canEdit,
}: ProjectLiteratureTabProps) {
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<LiteratureSearchSource>("all");
  const [papers, setPapers] = useState<ScholarXivPaper[]>([]);
  const [references, setReferences] = useState<SavedReference[]>([]);
  const [zoteroReferences, setZoteroReferences] = useState<ZoteroReference[]>([]);
  const [zoteroConnected, setZoteroConnected] = useState<boolean | null>(null);
  const [zoteroUserId, setZoteroUserId] = useState<string | null>(null);
  const [zoteroItems, setZoteroItems] = useState<ZoteroLibraryItem[]>([]);
  const [selectedZoteroKeys, setSelectedZoteroKeys] = useState<string[]>([]);
  const [showZoteroPicker, setShowZoteroPicker] = useState(false);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoadingReferences, setIsLoadingReferences] = useState(true);
  const [isLoadingZotero, setIsLoadingZotero] = useState(false);
  const [isImportingZotero, setIsImportingZotero] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/projects/${projectId}/literature`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load saved references.");
        if (active) {
          setReferences(data.references);
          setZoteroReferences(data.zoteroReferences || []);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load saved references.");
        }
      })
      .finally(() => {
        if (active) setIsLoadingReferences(false);
      });

    return () => {
      active = false;
    };
  }, [projectId]);

  useEffect(() => {
    let active = true;
    fetch("/api/integrations/zotero/status", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (response.ok && active) {
          setZoteroConnected(Boolean(data.connected));
          setZoteroUserId(data.zoteroUserId || null);
        }
      })
      .catch(() => {
        if (active) {
          setZoteroConnected(false);
          setZoteroUserId(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function searchPapers(page: number, pageTokenArg?: string | null, append = false) {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setError("Enter a title, topic, author, or keyword to search.");
      return;
    }

    setError(null);
    setIsSearching(true);
    try {
      const params = new URLSearchParams({
        q: trimmedQuery,
        page: String(page),
        source,
      });
      if (pageTokenArg) params.set("pageToken", pageTokenArg);

      const response = await fetch(`/api/projects/${projectId}/literature?${params}`);
      const data = await response.json();
      if (!response.ok) {
        const retryAfter = response.headers.get("retry-after");
        const message = data.error || "Literature search failed.";
        throw new Error(
          response.status === 429 && retryAfter
            ? `${message} Try again in ${retryAfter} seconds.`
            : message
        );
      }

      const incoming: ScholarXivPaper[] = Array.isArray(data.papers) ? data.papers : [];
      if (append) {
        setPapers((current) => {
          const seen = new Set(current.map((item) => item.arxivId));
          return [...current, ...incoming.filter((item) => !seen.has(item.arxivId))];
        });
      } else {
        setPapers(incoming);
      }
      setCurrentPage(data.pagination?.page ?? page);
      setNextPage(data.pagination?.nextPage ?? null);
      setNextPageToken(data.nextPageToken ?? data.pagination?.nextPageToken ?? null);
      setHasSearched(true);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Literature search failed.");
    } finally {
      setIsSearching(false);
    }
  }

  function exportProjectTrialsCsv(trialList: ScholarXivPaper[]) {
    const trials = trialList.filter((item) => item.source === "clinicaltrials");
    if (trials.length === 0) return;
    const csv = exportClinicalTrialsToCsv(trials);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `project-clinical-trials-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function savePaper(paper: ScholarXivPaper) {
    setError(null);
    setSavingId(paper.arxivId);
    try {
      const response = await fetch(`/api/projects/${projectId}/literature`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paper }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this reference.");
      setReferences((current) => [
        data.reference,
        ...current.filter((item) => item.arxivId !== data.reference.arxivId),
      ]);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this reference.");
    } finally {
      setSavingId(null);
    }
  }

  async function removeReference(reference: SavedReference) {
    setError(null);
    setDeletingId(reference.id);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/literature/${encodeURIComponent(reference.id)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not remove this reference.");
      setReferences((current) => current.filter((item) => item.id !== reference.id));
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove this reference.");
    } finally {
      setDeletingId(null);
    }
  }

  async function loadZoteroItems() {
    setError(null);
    setIsLoadingZotero(true);
    try {
      const response = await fetch("/api/integrations/zotero/items", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.code === "ZOTERO_RECONNECT_REQUIRED") {
          setZoteroConnected(false);
        }
        throw new Error(data.error || "Could not load Zotero references.");
      }
      setZoteroUserId(data.zoteroUserId);
      setZoteroConnected(true);
      setZoteroItems(data.items);
      setSelectedZoteroKeys([]);
      setShowZoteroPicker(true);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load Zotero references."
      );
    } finally {
      setIsLoadingZotero(false);
    }
  }

  async function importZoteroItems() {
    if (selectedZoteroKeys.length === 0) return;
    setError(null);
    setIsImportingZotero(true);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/literature/zotero`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemKeys: selectedZoteroKeys }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        if (data.code === "ZOTERO_RECONNECT_REQUIRED") {
          setZoteroConnected(false);
        }
        throw new Error(data.error || "Could not import Zotero references.");
      }
      setZoteroReferences((current) => {
        const byId = new Map(current.map((reference) => [reference.id, reference]));
        for (const reference of data.references as ZoteroReference[]) {
          byId.set(reference.id, reference);
        }
        return [...byId.values()].sort(
          (left, right) =>
            new Date(right.importedAt).getTime() -
            new Date(left.importedAt).getTime()
        );
      });
      setNotice(
        `Imported ${data.importedCount} reference${data.importedCount === 1 ? "" : "s"} from Zotero.`
      );
      setSelectedZoteroKeys([]);
      setShowZoteroPicker(false);
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "Could not import Zotero references."
      );
    } finally {
      setIsImportingZotero(false);
    }
  }

  async function removeZoteroReference(reference: ZoteroReference) {
    setError(null);
    setNotice(null);
    setDeletingId(reference.id);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/literature/zotero/${encodeURIComponent(reference.id)}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not remove this Zotero reference.");
      }
      setZoteroReferences((current) =>
        current.filter((item) => item.id !== reference.id)
      );
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "Could not remove this Zotero reference."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="font-semibold text-foreground">Literature discovery</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Search ClinicalTrials.gov, PubMed, or ScholarXiv and keep useful references with this project.
          </p>
        </div>
        {canEdit && (
          zoteroConnected === null ? (
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Checking Zotero
            </span>
          ) : zoteroConnected ? (
            <button
              type="button"
              onClick={() => void loadZoteroItems()}
              disabled={isLoadingZotero}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60"
            >
              {isLoadingZotero ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <BookmarkCheck className="h-4 w-4" />
              )}
              Import from Zotero
            </button>
          ) : (
            <a
              href="/api/integrations/zotero/connect"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Connect Zotero
            </a>
          )
        )}
      </div>

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void searchPapers(0);
        }}
      >
        <label className="sr-only" htmlFor="project-literature-source">
          Literature source
        </label>
        <select
          id="project-literature-source"
          value={source}
          onChange={(event) => {
            setSource(event.target.value as LiteratureSearchSource);
            setPapers([]);
            setNextPage(null);
            setNextPageToken(null);
            setHasSearched(false);
          }}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="all">All Sources</option>
          <option value="clinicaltrials">ClinicalTrials.gov</option>
          <option value="pubmed">PubMed</option>
          <option value="scholarxiv">ScholarXiv</option>
        </select>
        <label className="sr-only" htmlFor="project-literature-query">
          Search papers
        </label>
        <input
          id="project-literature-query"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          maxLength={300}
          placeholder="Search a topic, paper title, sponsor, trial, or keyword"
          className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="submit"
          disabled={isSearching}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSearching ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          Search{" "}
          {source === "all"
            ? "All"
            : source === "clinicaltrials"
              ? "ClinicalTrials.gov"
              : source === "pubmed"
                ? "PubMed"
                : "ScholarXiv"}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      {showZoteroPicker && (
        <div className="space-y-3 rounded-md border border-border bg-card p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h4 className="font-medium text-foreground">Choose Zotero references</h4>
              <p className="mt-1 text-xs text-muted-foreground">
                Showing up to 100 recent personal-library items. Only citation details are imported; notes and attachments are excluded.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowZoteroPicker(false)}
              className="self-start rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
            >
              Close
            </button>
          </div>
          {zoteroItems.length === 0 ? (
            <p className="rounded-md bg-muted/40 p-3 text-sm text-muted-foreground">
              No importable references were found in this Zotero library.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {zoteroItems.map((item) => {
                const alreadyImported = zoteroReferences.some(
                  (reference) =>
                    reference.zoteroUserId === zoteroUserId &&
                    reference.itemKey === item.key
                );
                const selected = selectedZoteroKeys.includes(item.key);
                return (
                  <label
                    key={item.key}
                    className="flex gap-3 rounded-md border border-border p-3 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={selected || alreadyImported}
                      disabled={
                        alreadyImported ||
                        (!selected && selectedZoteroKeys.length >= 50)
                      }
                      onChange={(event) => {
                        setSelectedZoteroKeys((current) =>
                          event.target.checked
                            ? [...current, item.key]
                            : current.filter((key) => key !== item.key)
                        );
                      }}
                      className="mt-1"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium text-foreground">{item.title}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {item.creators.length ? item.creators.join(", ") : "Authors not listed"}
                        {item.date ? ` · ${item.date}` : ""}
                        {item.publicationTitle ? ` · ${item.publicationTitle}` : ""}
                      </span>
                      {alreadyImported && (
                        <span className="mt-1 block text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          Already in this project
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-xs text-muted-foreground">
              {selectedZoteroKeys.length} selected · maximum 50 per import
            </span>
            <button
              type="button"
              onClick={() => void importZoteroItems()}
              disabled={selectedZoteroKeys.length === 0 || isImportingZotero}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isImportingZotero && <LoaderCircle className="h-4 w-4 animate-spin" />}
              Import selected
            </button>
          </div>
        </div>
      )}

      {papers.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-medium text-foreground">Search results</h4>
            {papers.some((item) => item.source === "clinicaltrials") && (
              <button
                type="button"
                onClick={() => exportProjectTrialsCsv(papers)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
              >
                <Download className="h-3.5 w-3.5" />
                Export Trials CSV
              </button>
            )}
          </div>
          {papers.map((paper) => {
            const isSaved = references.some((reference) => reference.arxivId === paper.arxivId);
            return (
              <article
                key={paper.arxivId}
                className="rounded-md border border-border bg-card p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <h5 className="font-semibold leading-6 text-foreground">
                    {paper.title}
                  </h5>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={isSaved || savingId === paper.arxivId}
                      onClick={() => void savePaper(paper)}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {savingId === paper.arxivId ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                      ) : (
                        <BookmarkCheck className="h-4 w-4" />
                      )}
                      {isSaved ? "Saved" : "Save reference"}
                    </button>
                  )}
                </div>
                <PaperDetails paper={paper} />
              </article>
            );
          })}
          {source === "clinicaltrials" || source === "all" ? (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Showing {papers.length} results
              </span>
              {nextPageToken ? (
                <button
                  type="button"
                  disabled={isSearching}
                  onClick={() => void searchPapers(currentPage + 1, nextPageToken, true)}
                  className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
                >
                  Load more results
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={isSearching || currentPage === 0}
                onClick={() => void searchPapers(Math.max(0, currentPage - 1))}
                className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-sm text-muted-foreground">Page {currentPage + 1}</span>
              <button
                type="button"
                disabled={isSearching || nextPage === null}
                onClick={() => nextPage !== null && void searchPapers(nextPage)}
                className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {references.length > 0 && (
        <div className="space-y-3 border-t border-border pt-5">
          <h4 className="font-medium text-foreground">
            Saved references <span className="text-sm text-muted-foreground">({references.length})</span>
          </h4>
          {references.map((reference) => (
            <article
              key={reference.id}
              className="rounded-md border border-border bg-card p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <h5 className="font-semibold leading-6 text-foreground">
                  {reference.title}
                </h5>
                {canEdit && (
                  <button
                    type="button"
                    disabled={deletingId === reference.id}
                    onClick={() => void removeReference(reference)}
                    aria-label={`Remove ${reference.title} from bibliography`}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
                  >
                    {deletingId === reference.id ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    Remove
                  </button>
                )}
              </div>
              <PaperDetails paper={reference} />
              <p className="mt-3 text-xs text-muted-foreground">
                Saved {new Date(reference.savedAt).toLocaleDateString()}
                {reference.addedBy?.name ? ` by ${reference.addedBy.name}` : ""}
              </p>
            </article>
          ))}
        </div>
      )}

      {zoteroReferences.length > 0 && (
        <div className="space-y-3 border-t border-border pt-5">
          <h4 className="font-medium text-foreground">
            Zotero references{" "}
            <span className="text-sm text-muted-foreground">
              ({zoteroReferences.length})
            </span>
          </h4>
          {zoteroReferences.map((reference) => (
            <article
              key={reference.id}
              className="rounded-md border border-border bg-card p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <h5 className="font-semibold leading-6 text-foreground">
                  {reference.title}
                </h5>
                {canEdit && (
                  <button
                    type="button"
                    disabled={deletingId === reference.id}
                    onClick={() => void removeZoteroReference(reference)}
                    aria-label={`Remove ${reference.title} from bibliography`}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
                  >
                    {deletingId === reference.id ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    Remove
                  </button>
                )}
              </div>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {reference.creators.length
                  ? reference.creators.join(", ")
                  : "Authors not listed"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {reference.publicationDate && <span>{reference.publicationDate}</span>}
                {reference.publicationTitle && (
                  <span>{reference.publicationTitle}</span>
                )}
                <span className="rounded-sm bg-muted px-2 py-0.5">
                  {reference.itemType}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                {reference.url && (
                  <a
                    href={reference.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    View source <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {reference.doi && (
                  <a
                    href={`https://doi.org/${encodeURIComponent(reference.doi)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    DOI <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Imported {new Date(reference.importedAt).toLocaleDateString()}
                {reference.importedBy?.name
                  ? ` by ${reference.importedBy.name}`
                  : ""}
              </p>
            </article>
          ))}
        </div>
      )}

      {isLoadingReferences && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Loading saved references...
        </p>
      )}

      {!isLoadingReferences && references.length === 0 && papers.length === 0 && (
        <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground ">
          {hasSearched
            ? "No papers matched your search."
            : canEdit
              ? "Search for papers, then save relevant references to this project."
              : "No references have been saved to this project yet."}
        </div>
      )}
    </section>
  );
}
