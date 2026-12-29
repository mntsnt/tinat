"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TinatLogo } from "../../components/ui/TinatLogo";
import {
  BookOpen,
  Search,
  ExternalLink,
  FileText,
  BookmarkCheck,
  Bookmark,
  Quote,
  Copy,
  Check,
  Plus,
  LoaderCircle,
  Filter,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Lightbulb,
  X,
  Compass,
  ListChecks,
  Globe,
  ArrowRight,
  Download,
  FlaskConical,
  MapPin,
} from "lucide-react";
import { ArtifactRenderer } from "@/app/ai/components/ArtifactRenderer";
import { AIRequestProgress } from "@/app/components/ui/AIRequestProgress";
import {
  type LiteratureSearchSource,
  type LiteratureSource,
  type ScholarXivPaper,
  SCHOLARXIV_CATEGORIES,
  SCHOLARXIV_EXPLORE_URL,
  getLiteratureIdentifier,
  generateBibtex,
  generateApaCitation,
  generateMlaCitation,
  generateChicagoCitation,
  generateStudyRationaleSnippet,
} from "@/lib/scholarxiv";
import {
  CLINICAL_TRIAL_STATUS_OPTIONS,
  exportClinicalTrialsToCsv,
  formatClinicalTrialPhases,
} from "@/lib/clinicalTrials";

interface SavedReferenceItem extends ScholarXivPaper {
  id: string;
  savedAt: string;
  project?: {
    id: string;
    title: string;
    status: string;
  };
}

interface UserProject {
  id: string;
  title: string;
  currentPhase?: string;
  status: string;
}

interface SourceStatusesMap {
  clinicaltrials?: { ok: boolean; count: number; error?: string };
  pubmed?: { ok: boolean; count: number; error?: string };
  scholarxiv?: { ok: boolean; count: number; error?: string };
}

interface SearchPaginationState {
  page: number;
  hasMore: boolean;
  nextPage: number | null;
  nextPageToken: string | null;
  cursors?: {
    clinicaltrials?: { nextPageToken: string | null; hasMore: boolean };
    pubmed?: { nextPage: number | null; hasMore: boolean };
    scholarxiv?: { nextPage: number | null; hasMore: boolean };
  };
}

const SOURCE_TABS: Array<{ id: LiteratureSearchSource; label: string }> = [
  { id: "all", label: "All" },
  { id: "clinicaltrials", label: "ClinicalTrials.gov" },
  { id: "pubmed", label: "PubMed" },
  { id: "scholarxiv", label: "ScholarXiv" },
];

function getSourceDisplayName(source: LiteratureSearchSource): string {
  switch (source) {
    case "all":
      return "All Sources";
    case "clinicaltrials":
      return "ClinicalTrials.gov";
    case "pubmed":
      return "PubMed";
    case "scholarxiv":
      return "ScholarXiv";
  }
}

function getIdentifierBadgeText(paper: ScholarXivPaper): string {
  const id = getLiteratureIdentifier(paper.arxivId);
  if (paper.source === "clinicaltrials") return id;
  if (paper.source === "pubmed") return `PMID:${id}`;
  return `arXiv:${id}`;
}

function getStatusBadgeClass(status: string | null | undefined): string {
  const upper = (status || "").toUpperCase();
  if (upper === "RECRUITING") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (upper === "COMPLETED") {
    return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
  }
  if (
    upper === "ACTIVE_NOT_RECRUITING" ||
    upper === "NOT_YET_RECRUITING" ||
    upper === "ENROLLING_BY_INVITATION"
  ) {
    return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  if (upper === "TERMINATED" || upper === "SUSPENDED" || upper === "WITHDRAWN") {
    return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";
  }
  return "border-border bg-muted text-muted-foreground";
}

const QUICK_TOPICS = [
  "Public health surveillance",
  "Health economics Ethiopia",
  "Clinical survey methodology",
  "Epidemiological data collection",
  "Mobile health low resource",
  "Machine learning clinical diagnosis",
  "Vaccine hesitancy survey",
  "Socioeconomic demographic indicators",
];

export default function ResearcherLiteraturePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"search" | "saved">("search");

  // Search state
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [condition, setCondition] = useState("");
  const [trialStatus, setTrialStatus] = useState("");
  const [location, setLocation] = useState("");
  const [source, setSource] = useState<LiteratureSearchSource>("all");
  const [sortBy, setSortBy] = useState<"relevance" | "submittedDate">("relevance");
  const [sortOrder, setSortOrder] = useState<"descending" | "ascending">("descending");
  const [currentPage, setCurrentPage] = useState(0);

  // Results state
  const [papers, setPapers] = useState<ScholarXivPaper[]>([]);
  const [selectedTrialIds, setSelectedTrialIds] = useState<string[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [pagination, setPagination] = useState<SearchPaginationState>({
    page: 0,
    hasMore: false,
    nextPage: null,
    nextPageToken: null,
  });
  const [sourceStatuses, setSourceStatuses] = useState<SourceStatusesMap>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Saved references state
  const [savedReferences, setSavedReferences] = useState<SavedReferenceItem[]>([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);

  // User projects for saving
  const [userProjects, setUserProjects] = useState<UserProject[]>([]);
  const [savingPaperId, setSavingPaperId] = useState<string | null>(null);
  const [saveSuccessArxivId, setSaveSuccessArxivId] = useState<string | null>(null);

  // Expanded abstracts
  const [expandedAbstracts, setExpandedAbstracts] = useState<Record<string, boolean>>({});

  // Citation modal state
  const [citeModalPaper, setCiteModalPaper] = useState<ScholarXivPaper | null>(null);
  const [citeFormat, setCiteFormat] = useState<"apa" | "bibtex" | "mla" | "chicago" | "rationale">("apa");
  const [copiedFormat, setCopiedFormat] = useState(false);

  // AI Insights modal state
  const [insightsPaper, setInsightsPaper] = useState<ScholarXivPaper | null>(null);
  const [insightsData, setInsightsData] = useState<any>(null);
  const [isLoadingInsights, setIsLoadingInsights] = useState(false);
  const [activeInsightsTab, setActiveInsightsTab] = useState<"overview" | "questions" | "rationale" | "field">("overview");
  const [copiedInsightsKey, setCopiedInsightsKey] = useState<string | null>(null);

  // Load user projects
  useEffect(() => {
    fetch("/api/literature/projects")
      .then((res) => (res.ok ? res.json() : { projects: [] }))
      .then((data) => setUserProjects(data.projects || []))
      .catch(() => {});
  }, []);

  const loadSavedReferences = useCallback(async () => {
    setIsLoadingSaved(true);
    try {
      const res = await fetch("/api/literature?saved=true");
      const data = await res.json();
      if (res.ok && Array.isArray(data.references)) {
        setSavedReferences(data.references);
      }
    } catch {
      // silently fallback
    } finally {
      setIsLoadingSaved(false);
    }
  }, []);

  const runSearchQuery = useCallback(async ({
    pageToFetch,
    q,
    cat,
    cond,
    statusFilter,
    locn,
    activeSource,
    activeSortBy,
    activeSortOrder,
    pageToken,
    pubmedPage,
    scholarxivPage,
    ctExhausted,
    append = false,
  }: {
    pageToFetch: number;
    q: string;
    cat: string;
    cond: string;
    statusFilter: string;
    locn: string;
    activeSource: LiteratureSearchSource;
    activeSortBy: "relevance" | "submittedDate";
    activeSortOrder: "descending" | "ascending";
    pageToken?: string | null;
    pubmedPage?: number | null;
    scholarxivPage?: number | null;
    ctExhausted?: boolean;
    append?: boolean;
  }) => {
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    if (!append) {
      setWarnings([]);
    }
    try {
      const params = new URLSearchParams({
        page: String(pageToFetch),
        sortBy: activeSortBy,
        sortOrder: activeSortOrder,
        source: activeSource,
      });
      if (q.trim()) params.set("q", q.trim());
      if (cat.trim()) params.set("cat", cat.trim());
      if (cond.trim()) params.set("cond", cond.trim());
      if (statusFilter.trim()) params.set("status", statusFilter.trim());
      if (locn.trim()) params.set("locn", locn.trim());
      if (pageToken) params.set("pageToken", pageToken);
      if (typeof pubmedPage === "number") params.set("pubmedPage", String(pubmedPage));
      if (typeof scholarxivPage === "number") params.set("scholarxivPage", String(scholarxivPage));
      if (ctExhausted) params.set("ctExhausted", "true");

      const res = await fetch(`/api/literature?${params.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Failed to search ${getSourceDisplayName(activeSource)}.`);
      }

      const incoming: ScholarXivPaper[] = Array.isArray(data.papers) ? data.papers : [];
      if (append) {
        setPapers((prev) => {
          const seen = new Set(prev.map((item) => item.arxivId));
          const merged = [...prev];
          for (const item of incoming) {
            if (!seen.has(item.arxivId)) {
              seen.add(item.arxivId);
              merged.push(item);
            }
          }
          return merged;
        });
      } else {
        setPapers(incoming);
        setSelectedTrialIds([]);
      }

      const nextPagination: SearchPaginationState = {
        page: data.pagination?.page ?? pageToFetch,
        hasMore: Boolean(data.pagination?.hasMore || data.nextPageToken),
        nextPage: data.pagination?.nextPage ?? null,
        nextPageToken: data.nextPageToken ?? data.pagination?.nextPageToken ?? null,
        cursors: data.pagination?.cursors,
      };
      setPagination(nextPagination);
      setSourceStatuses(data.sourceStatuses || {});
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setCurrentPage(pageToFetch);
      setHasSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed. Please try again.");
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  // Load initial saved literature or default search (respecting ?q= and ?source= query params)
  useEffect(() => {
    loadSavedReferences();
    const params = new URLSearchParams(window.location.search);
    const initialQuery = params.get("q")?.trim() || "health survey data";
    const paramSource = params.get("source")?.trim().toLowerCase();
    const initialSource: LiteratureSearchSource =
      paramSource === "pubmed" ||
      paramSource === "scholarxiv" ||
      paramSource === "clinicaltrials" ||
      paramSource === "all"
        ? paramSource
        : "all";

    if (params.get("q")?.trim()) {
      setQuery(initialQuery);
    }
    if (initialSource !== "all") {
      setSource(initialSource);
    }

    void runSearchQuery({
      pageToFetch: 0,
      q: initialQuery,
      cat: "",
      cond: "",
      statusFilter: "",
      locn: "",
      activeSource: initialSource,
      activeSortBy: "relevance",
      activeSortOrder: "descending",
    });
  }, [loadSavedReferences, runSearchQuery]);

  async function executeSearch(
    pageToFetch = 0,
    overrideQuery?: string,
    overrideCategory?: string,
    overrideSource?: LiteratureSearchSource,
    options?: {
      append?: boolean;
      pageToken?: string | null;
      pubmedPage?: number | null;
      scholarxivPage?: number | null;
      ctExhausted?: boolean;
      overrideCondition?: string;
      overrideStatus?: string;
      overrideLocation?: string;
    }
  ) {
    const q = overrideQuery !== undefined ? overrideQuery : query;
    const cat = overrideCategory !== undefined ? overrideCategory : category;
    const cond = options?.overrideCondition !== undefined ? options.overrideCondition : condition;
    const statusFilter = options?.overrideStatus !== undefined ? options.overrideStatus : trialStatus;
    const locn = options?.overrideLocation !== undefined ? options.overrideLocation : location;
    const activeSource = overrideSource !== undefined ? overrideSource : source;
    await runSearchQuery({
      pageToFetch,
      q,
      cat,
      cond,
      statusFilter,
      locn,
      activeSource,
      activeSortBy: sortBy,
      activeSortOrder: sortOrder,
      pageToken: options?.pageToken,
      pubmedPage: options?.pubmedPage,
      scholarxivPage: options?.scholarxivPage,
      ctExhausted: options?.ctExhausted,
      append: options?.append,
    });
  }

  function handleLoadMore() {
    if (source === "clinicaltrials") {
      if (!pagination.nextPageToken) return;
      void executeSearch(currentPage + 1, undefined, undefined, source, {
        append: true,
        pageToken: pagination.nextPageToken,
      });
      return;
    }

    if (source === "all") {
      const ctCursor = pagination.cursors?.clinicaltrials;
      const pmCursor = pagination.cursors?.pubmed;
      const sxCursor = pagination.cursors?.scholarxiv;
      void executeSearch(currentPage + 1, undefined, undefined, source, {
        append: true,
        pageToken: ctCursor?.nextPageToken ?? null,
        ctExhausted: ctCursor ? !ctCursor.hasMore : true,
        pubmedPage: pmCursor?.hasMore && pmCursor.nextPage !== null ? pmCursor.nextPage : -1,
        scholarxivPage: sxCursor?.hasMore && sxCursor.nextPage !== null ? sxCursor.nextPage : -1,
      });
    }
  }

  function toggleTrialSelection(arxivId: string) {
    setSelectedTrialIds((prev) =>
      prev.includes(arxivId) ? prev.filter((id) => id !== arxivId) : [...prev, arxivId]
    );
  }

  function getSelectedClinicalTrials(): ScholarXivPaper[] {
    const clinicalTrials = papers.filter((p) => p.source === "clinicaltrials");
    if (selectedTrialIds.length === 0) return [];
    const selectedSet = new Set(selectedTrialIds);
    return clinicalTrials.filter((trial) => selectedSet.has(trial.arxivId));
  }

  function handleExportSelectedTrialsCsv() {
    const selected = getSelectedClinicalTrials();
    if (selected.length === 0) return;
    const csv = exportClinicalTrialsToCsv(selected);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `tinat-clinical-trials-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  }

  function handleOpenTrialsInPythonSandbox() {
    const selected = getSelectedClinicalTrials();
    if (selected.length === 0) return;
    const csvText = exportClinicalTrialsToCsv(selected);
    try {
      window.sessionStorage.setItem(
        "tinat_python_sandbox_prefill",
        JSON.stringify({
          title: `ClinicalTrials.gov (${selected.length} ${selected.length === 1 ? "trial" : "trials"})`,
          csvText,
        })
      );
    } catch {
      // Ignore storage quota issues and still navigate
    }
    router.push("/research-tools/graph-builder?source=literature");
  }

  async function handleSaveToProject(paper: ScholarXivPaper, projectId: string) {
    if (!projectId) return;
    setSavingPaperId(paper.arxivId);
    setError(null);
    try {
      const res = await fetch("/api/literature", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, paper }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save literature reference.");

      setSaveSuccessArxivId(paper.arxivId);
      setTimeout(() => setSaveSuccessArxivId(null), 3500);
      void loadSavedReferences();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save to project.");
    } finally {
      setSavingPaperId(null);
    }
  }

  async function openInsights(paper: ScholarXivPaper) {
    setInsightsPaper(paper);
    setInsightsData(null);
    setActiveInsightsTab("overview");
    setCopiedInsightsKey(null);
    setIsLoadingInsights(true);
    try {
      const res = await fetch("/api/literature/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paper }),
      });
      const data = await res.json();
      if (res.ok) {
        setInsightsData(data.insights);
      }
    } catch {
      // handled in UI
    } finally {
      setIsLoadingInsights(false);
    }
  }

  function copyInsightItem(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedInsightsKey(key);
    setTimeout(() => {
      setCopiedInsightsKey((cur) => (cur === key ? null : cur));
    }, 2000);
  }

  function copyAllQuestions(questionList: any[]) {
    if (!questionList || !questionList.length) return;
    const text = questionList
      .map((q, idx) => {
        let qText = `${idx + 1}. ${q.text} [Format: ${q.type}]`;
        if (q.options?.length) {
          qText += `\nOptions:\n` + q.options.map((opt: string) => `  - ${opt}`).join("\n");
        }
        if (q.scaleMin && q.scaleMax) {
          qText += `\nScale: ${q.scaleMin} (${q.scaleMinLabel || "Min"}) to ${q.scaleMax} (${q.scaleMaxLabel || "Max"})`;
        }
        return qText;
      })
      .join("\n\n");
    copyInsightItem("all-questions", text);
  }

  function toggleAbstract(arxivId: string) {
    setExpandedAbstracts((prev) => ({ ...prev, [arxivId]: !prev[arxivId] }));
  }

  function copyCitationText(text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedFormat(true);
    setTimeout(() => setCopiedFormat(false), 2000);
  }

  function getActiveCitationText(paper: ScholarXivPaper) {
    switch (citeFormat) {
      case "bibtex":
        return generateBibtex(paper);
      case "apa":
        return generateApaCitation(paper);
      case "mla":
        return generateMlaCitation(paper);
      case "chicago":
        return generateChicagoCitation(paper);
      case "rationale":
        return generateStudyRationaleSnippet(paper);
    }
  }

  function handleStartStudyWithPaper(paper: ScholarXivPaper, recommendedQuestions?: unknown[]) {
    if (Array.isArray(recommendedQuestions) && recommendedQuestions.length > 0) {
      try {
        sessionStorage.setItem(
          "tinat_pending_ai_questions",
          JSON.stringify(recommendedQuestions)
        );
      } catch {
        // Ignore storage errors and still open study builder with literature context
      }
    }
    const params = new URLSearchParams({
      literatureTitle: paper.title,
      literatureArxiv: paper.arxivId,
      literatureAuthors: paper.authors.join(", "),
      literatureAbstract: paper.abstract.slice(0, 1000),
    });
    router.push(`/researcher/studies/new?${params.toString()}`);
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <BookOpen className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Literature
              </h1>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Search ClinicalTrials.gov, PubMed, and ScholarXiv, copy formatted citations, and export trial datasets.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/researcher/studies/new"
            className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 transition"
          >
            <Plus className="h-4 w-4" />
            <span>Create Study</span>
          </Link>
          <Link
            href="/projects"
            className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition"
          >
            <Compass className="h-4 w-4 text-muted-foreground" />
            <span>Projects</span>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab("search")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "search"
              ? "border-emerald-600 text-emerald-600 dark:text-emerald-400"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Search className="h-4 w-4" />
          <span>Search Literature</span>
          {papers.length > 0 && (
            <span className="ml-1.5 rounded-sm bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
              {papers.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("saved");
            void loadSavedReferences();
          }}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "saved"
              ? "border-emerald-600 text-emerald-600 dark:text-emerald-400"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <BookmarkCheck className="h-4 w-4" />
          <span>My Saved Literature</span>
          <span className="ml-1.5 rounded-sm bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
            {savedReferences.length}
          </span>
        </button>
      </div>

      {activeTab === "search" ? (
        <div className="space-y-5">
          {/* Search Box Card */}
          <div className="rounded-md border border-border bg-card p-4 sm:p-5 shadow-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeSearch(0);
              }}
              className="space-y-3"
            >
              {/* Source Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Literature sources">
                {SOURCE_TABS.map((tab) => {
                  const isActive = source === tab.id;
                  const statusInfo =
                    tab.id !== "all" ? sourceStatuses[tab.id as LiteratureSource] : undefined;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setSource(tab.id);
                        if (tab.id !== "scholarxiv" && tab.id !== "all") {
                          setCategory("");
                        }
                        void executeSearch(0, query, tab.id === "scholarxiv" || tab.id === "all" ? category : "", tab.id);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                          : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <span>{tab.label}</span>
                      {source === "all" && hasSearched && statusInfo && (
                        <span
                          className={`rounded-sm px-1.5 py-0.2 text-[10px] font-bold ${
                            isActive
                              ? "bg-white/20 text-white"
                              : statusInfo.ok
                                ? "bg-muted text-foreground"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {statusInfo.ok ? statusInfo.count : "!"}
                        </span>
                      )}
                    </button>
                  );
                })}
                {(source === "scholarxiv" || source === "all") && (
                  <a
                    href={SCHOLARXIV_EXPLORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300 sm:ml-auto"
                  >
                    <span>Explore more on ScholarXiv</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      source === "clinicaltrials"
                        ? "Search clinical trials by topic, drug, NCT ID, or keyword..."
                        : "Search by topic, paper title, author, keyword, or trial..."
                    }
                    className="w-full rounded-md border border-input bg-background pl-10 pr-9 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear query"
                      onClick={() => setQuery("")}
                      className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isLoading ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  <span>Search {getSourceDisplayName(source)}</span>
                </button>
              </div>

              {/* ClinicalTrials.gov Filters Row */}
              {(source === "clinicaltrials" || source === "all") && (
                <div className="grid grid-cols-1 gap-2 rounded-md border border-border/70 bg-muted/20 p-3 sm:grid-cols-3 text-xs">
                  <div>
                    <label
                      htmlFor="ct-condition"
                      className="mb-1 block text-[11px] font-semibold text-muted-foreground"
                    >
                      Condition / Disease (query.cond)
                    </label>
                    <input
                      id="ct-condition"
                      type="text"
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                      placeholder="e.g. Malaria, Diabetes, Anemia"
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ct-status"
                      className="mb-1 block text-[11px] font-semibold text-muted-foreground"
                    >
                      Recruitment Status
                    </label>
                    <select
                      id="ct-status"
                      value={trialStatus}
                      onChange={(e) => {
                        const nextStatus = e.target.value;
                        setTrialStatus(nextStatus);
                        void executeSearch(0, query, category, source, {
                          overrideStatus: nextStatus,
                        });
                      }}
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-emerald-600 focus:outline-none"
                    >
                      {CLINICAL_TRIAL_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value || "all-statuses"} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="ct-location"
                      className="mb-1 block text-[11px] font-semibold text-muted-foreground"
                    >
                      Trial Location (query.locn)
                    </label>
                    <input
                      id="ct-location"
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Ethiopia, Addis Ababa, Kenya"
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Filters Row */}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                {(source === "scholarxiv" || source === "all") && (
                  <>
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Filter className="h-3.5 w-3.5" />
                      <span className="font-medium">Discipline:</span>
                    </div>
                    <select
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        void executeSearch(0, query, e.target.value);
                      }}
                      className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-emerald-600 focus:outline-none"
                    >
                      {SCHOLARXIV_CATEGORIES.map((cat) => (
                        <option key={cat.code} value={cat.code}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <div className="flex items-center gap-1.5 text-muted-foreground ml-auto">
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span className="font-medium">Sort:</span>
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    const val = e.target.value as "relevance" | "submittedDate";
                    setSortBy(val);
                    void executeSearch(0, query, category);
                  }}
                  className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-emerald-600 focus:outline-none"
                >
                  <option value="relevance">Most Relevant</option>
                  <option value="submittedDate">{source === "pubmed" ? "Publication Date" : "Submission Date"}</option>
                </select>

                {(source === "scholarxiv" || source === "all") && (
                  <select
                    value={sortOrder}
                    onChange={(e) => {
                      const val = e.target.value as "descending" | "ascending";
                      setSortOrder(val);
                      void executeSearch(0, query, category);
                    }}
                    className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="descending">Newest First</option>
                    <option value="ascending">Oldest First</option>
                  </select>
                )}
              </div>

              {/* Quick Topic Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mr-1">
                  Topics:
                </span>
                {QUICK_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => {
                      setQuery(topic);
                      void executeSearch(0, topic, category);
                    }}
                    className="rounded-sm border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-foreground transition hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </form>
          </div>

          {error && (
            <div className="flex items-center gap-2.5 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>Partial results shown ({warnings.join("; ")})</span>
            </div>
          )}

          {/* Results List */}
          {isLoading ? (
            <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border p-8 text-center">
              <LoaderCircle className="h-8 w-8 animate-spin text-emerald-600" />
              <p className="text-sm font-medium text-foreground">
                Searching {getSourceDisplayName(source)}...
              </p>
              <p className="text-xs text-muted-foreground max-w-sm">
                Fetching study metadata, citations, clinical trial statuses, and abstracts.
              </p>
            </div>
          ) : papers.length > 0 ? (
            <div className="space-y-4">
              {(() => {
                const clinicalTrialsInResults = papers.filter((p) => p.source === "clinicaltrials");
                const selectedTrialCount = getSelectedClinicalTrials().length;
                const allTrialsSelected =
                  clinicalTrialsInResults.length > 0 &&
                  clinicalTrialsInResults.every((trial) => selectedTrialIds.includes(trial.arxivId));

                return (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Showing {papers.length} Results
                      </p>
                      <span className="text-xs text-muted-foreground">
                        Page {currentPage + 1}
                      </span>
                    </div>

                    {clinicalTrialsInResults.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (allTrialsSelected) {
                              setSelectedTrialIds([]);
                            } else {
                              setSelectedTrialIds(clinicalTrialsInResults.map((t) => t.arxivId));
                            }
                          }}
                          className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition"
                        >
                          {allTrialsSelected
                            ? "Clear trial selection"
                            : `Select all trials (${clinicalTrialsInResults.length})`}
                        </button>
                        <button
                          type="button"
                          disabled={selectedTrialCount === 0}
                          onClick={handleExportSelectedTrialsCsv}
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-45 disabled:cursor-not-allowed transition"
                        >
                          <Download className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Export Selected CSV ({selectedTrialCount})</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedTrialCount === 0}
                          onClick={handleOpenTrialsInPythonSandbox}
                          className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/15 disabled:opacity-45 disabled:cursor-not-allowed transition"
                        >
                          <FlaskConical className="h-3.5 w-3.5" />
                          <span>Analyze in Python Sandbox</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {papers.map((paper) => {
                const isExpanded = expandedAbstracts[paper.arxivId];
                const isSaved = savedReferences.some((ref) => ref.arxivId === paper.arxivId);
                const isTrial = paper.source === "clinicaltrials";
                const isSelectedForCsv = isTrial && selectedTrialIds.includes(paper.arxivId);
                const trialPhases = isTrial
                  ? formatClinicalTrialPhases(paper.metadata?.phase)
                  : [];

                return (
                  <article
                    key={paper.arxivId}
                    className={`group rounded-md border bg-card p-5 sm:p-6 transition hover:shadow-xs ${
                      isSelectedForCsv
                        ? "border-sky-500/50 ring-1 ring-sky-500/20"
                        : "border-border hover:border-emerald-500/30"
                    }`}
                  >
                    {/* Header meta */}
                    <div className="flex flex-wrap items-center gap-2 mb-2 text-xs text-muted-foreground">
                      {isTrial && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none mr-1">
                          <input
                            type="checkbox"
                            checked={isSelectedForCsv}
                            onChange={() => toggleTrialSelection(paper.arxivId)}
                            aria-label={`Select ${paper.title} for CSV export`}
                            className="h-3.5 w-3.5 rounded border-input accent-emerald-600"
                          />
                          <span className="sr-only">Select trial for CSV export</span>
                        </label>
                      )}
                      {isTrial && (
                        <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 font-bold text-sky-700 dark:text-sky-300 text-[11px]">
                          Clinical Trial
                        </span>
                      )}
                      <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-300 text-[11px]">
                        {getIdentifierBadgeText(paper)}
                      </span>
                      {isTrial && paper.metadata?.status && (
                        <span
                          className={`rounded-md border px-2 py-0.5 font-semibold text-[11px] ${getStatusBadgeClass(
                            paper.metadata.status
                          )}`}
                        >
                          {paper.metadata.status}
                        </span>
                      )}
                      {isTrial &&
                        trialPhases.map((phaseLabel) => (
                          <span
                            key={phaseLabel}
                            className="rounded-md bg-muted px-2 py-0.5 font-medium text-[11px] text-foreground"
                          >
                            {phaseLabel}
                          </span>
                        ))}
                      {!isTrial && paper.primaryCategory && (
                        <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-[11px]">
                          {paper.source === "pubmed" ? `Journal: ${paper.primaryCategory}` : paper.primaryCategory}
                        </span>
                      )}
                      {isTrial && (paper.year || paper.metadata?.startDate) && (
                        <span>
                          Started {paper.metadata?.startDate || paper.year}
                        </span>
                      )}
                      {!isTrial && paper.publishedAt && (
                        <span>
                          Published {new Date(paper.publishedAt).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      )}
                      {paper.doi && (
                        <span className="text-muted-foreground truncate max-w-xs">
                          DOI: {paper.doi}
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h2 className="text-base font-bold text-foreground leading-snug sm:text-lg mb-2">
                      {paper.title}
                    </h2>

                    {/* Authors / Sponsor */}
                    <p className="text-xs text-muted-foreground leading-relaxed mb-2.5 font-medium">
                      {isTrial
                        ? `Sponsor: ${paper.authorsOrSponsor || paper.authors[0] || "Not specified"}`
                        : paper.authors.length > 0
                          ? paper.authors.join(", ")
                          : "Authors not specified"}
                      {isTrial && paper.metadata?.locations && paper.metadata.locations.length > 0 && (
                        <span className="ml-2 inline-flex items-center gap-1 text-muted-foreground">
                          &bull; <MapPin className="h-3 w-3 inline" />{" "}
                          {paper.metadata.locations.slice(0, 4).join(", ")}
                          {paper.metadata.locations.length > 4
                            ? ` +${paper.metadata.locations.length - 4}`
                            : ""}
                        </span>
                      )}
                    </p>

                    {/* Conditions & Interventions pills for Clinical Trials */}
                    {isTrial &&
                      ((paper.metadata?.conditions?.length ?? 0) > 0 ||
                        (paper.metadata?.interventions?.length ?? 0) > 0) && (
                        <div className="mb-3 flex flex-wrap gap-1.5 text-[11px]">
                          {paper.metadata?.conditions?.slice(0, 4).map((cond) => (
                            <span
                              key={`cond-${cond}`}
                              className="rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-foreground/85"
                            >
                              {cond}
                            </span>
                          ))}
                          {paper.metadata?.interventions?.slice(0, 3).map((intervention) => (
                            <span
                              key={`int-${intervention}`}
                              className="rounded-sm border border-emerald-500/20 bg-emerald-500/5 px-2 py-0.5 text-emerald-700 dark:text-emerald-300"
                            >
                              {intervention}
                            </span>
                          ))}
                        </div>
                      )}

                    {/* Abstract */}
                    <div className="relative mb-4">
                      <p
                        className={`text-xs sm:text-sm text-foreground/80 leading-relaxed ${
                          isExpanded ? "" : "line-clamp-3"
                        }`}
                      >
                        {paper.abstract || "No summary provided."}
                      </p>
                      {paper.abstract.length > 200 && (
                        <button
                          type="button"
                          onClick={() => toggleAbstract(paper.arxivId)}
                          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                        >
                          {isExpanded ? (
                            <>
                              <span>Show less</span>
                              <ChevronUp className="h-3 w-3" />
                            </>
                          ) : (
                            <>
                              <span>Read full abstract</span>
                              <ChevronDown className="h-3 w-3" />
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                      {/* Left: External Links */}
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <a
                          href={paper.url || paper.paperUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 font-medium text-foreground hover:bg-muted transition"
                        >
                          <span>
                            {paper.source === "clinicaltrials"
                              ? "ClinicalTrials.gov Record"
                              : paper.source === "pubmed"
                                ? "PubMed Record"
                                : "arXiv Page"}
                          </span>
                          <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                        {paper.pdfUrl && (
                          <a
                            href={paper.pdfUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-1.5 font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 transition"
                          >
                            <FileText className="h-3 w-3" />
                            <span>{paper.source === "pubmed" ? "PMC Full Text" : "PDF Full Text"}</span>
                          </a>
                        )}
                      </div>

                      {/* Right: Study & Project Actions */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {/* Cite Button */}
                        <button
                          type="button"
                          onClick={() => {
                            setCiteModalPaper(paper);
                            setCiteFormat("apa");
                            setCopiedFormat(false);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 font-medium text-foreground hover:bg-muted transition"
                          title="Generate BibTeX, APA, MLA citation"
                        >
                          <Quote className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Cite</span>
                        </button>

                        {/* AI Study Design Insights */}
                        <button
                          type="button"
                          onClick={() => void openInsights(paper)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/30 bg-purple-500/5 px-3 py-1.5 font-medium text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 transition"
                          title="Generate methodology notes & suggested survey questions"
                        >
                          <TinatLogo size={16} variant="color" />
                          <span>Study Insights</span>
                        </button>

                        {/* Use in New Study */}
                        <button
                          type="button"
                          onClick={() => handleStartStudyWithPaper(paper)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 transition"
                          title="Pre-fill study objective and rationale with this paper"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Use in Study</span>
                        </button>

                        {/* Save to Project Dropdown */}
                        {userProjects.length > 0 && (
                          <div className="relative inline-block">
                            <select
                              defaultValue=""
                              disabled={savingPaperId === paper.arxivId}
                              onChange={(e) => {
                                const projectId = e.target.value;
                                if (projectId) {
                                  void handleSaveToProject(paper, projectId);
                                  e.target.value = "";
                                }
                              }}
                              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted focus:border-emerald-600 focus:outline-none"
                            >
                              <option value="" disabled>
                                {isSaved ? "Saved to Project (add another)" : "Save to Project..."}
                              </option>
                              {userProjects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  + {p.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {saveSuccessArxivId === paper.arxivId && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold animate-pulse">
                            <Check className="h-3.5 w-3.5" /> Saved!
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* Pagination */}
              {source === "clinicaltrials" || source === "all" ? (
                <div className="flex items-center justify-between border-t border-border pt-4">
                  <span className="text-xs font-medium text-muted-foreground">
                    Showing {papers.length} loaded {papers.length === 1 ? "result" : "results"}
                  </span>
                  {pagination.hasMore ? (
                    <button
                      type="button"
                      disabled={isLoading || isLoadingMore}
                      onClick={handleLoadMore}
                      className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 transition"
                    >
                      {isLoadingMore && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                      <span>{isLoadingMore ? "Loading more..." : "Load More Results"}</span>
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">End of results</span>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between border-t border-border pt-4">
                  <button
                    type="button"
                    disabled={isLoading || currentPage === 0}
                    onClick={() => void executeSearch(Math.max(0, currentPage - 1))}
                    className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 transition"
                  >
                    Previous Page
                  </button>
                  <span className="text-xs font-medium text-muted-foreground">
                    Page {currentPage + 1}
                  </span>
                  <button
                    type="button"
                    disabled={isLoading || !pagination.hasMore}
                    onClick={() => {
                      const next = pagination.nextPage !== null ? pagination.nextPage : currentPage + 1;
                      void executeSearch(next);
                    }}
                    className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 transition"
                  >
                    Next Page
                  </button>
                </div>
              )}
            </div>
          ) : hasSearched ? (
            <div className="flex h-56 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border p-8 text-center">
              <Search className="h-8 w-8 text-muted-foreground/50" />
              <h3 className="text-sm font-semibold text-foreground">No papers found</h3>
              <p className="text-xs text-muted-foreground max-w-sm">
                No papers matched your search. Try broadening your keywords.
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        /* Saved References Tab */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Your Saved Project Literature ({savedReferences.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Research papers saved across your Tinat research projects.
              </p>
            </div>
          </div>

          {isLoadingSaved ? (
            <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">
              <LoaderCircle className="mr-2 h-4 w-4 animate-spin text-emerald-600" />
              Loading saved references...
            </div>
          ) : savedReferences.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border p-8 text-center">
              <Bookmark className="h-8 w-8 text-muted-foreground/50" />
              <h3 className="text-sm font-semibold text-foreground">No saved references yet</h3>
              <p className="text-xs text-muted-foreground max-w-sm">
                Discover papers using the search tab and click &quot;Save to Project&quot; to keep references organized with your studies and research teams.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("search")}
                className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Search Literature</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {savedReferences.map((ref) => (
                <article
                  key={ref.id}
                  className="rounded-md border border-border bg-card p-5 sm:p-6 transition hover:shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {ref.source === "clinicaltrials" && (
                        <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 font-bold text-sky-700 dark:text-sky-300 text-[11px]">
                          Clinical Trial
                        </span>
                      )}
                      <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-bold text-emerald-700 dark:text-emerald-300 text-[11px]">
                        {getIdentifierBadgeText(ref)}
                      </span>
                      {ref.project && (
                        <Link
                          href={`/projects/${ref.project.id}`}
                          className="rounded-md bg-muted px-2.5 py-0.5 font-semibold text-[11px] text-primary hover:underline"
                        >
                          Project: {ref.project.title}
                        </Link>
                      )}
                      <span className="text-xs text-muted-foreground">
                        Saved on {new Date(ref.savedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCiteModalPaper(ref);
                          setCiteFormat("apa");
                          setCopiedFormat(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        <Quote className="h-3 w-3 text-muted-foreground" />
                        <span>Cite</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartStudyWithPaper(ref)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Use in Study</span>
                      </button>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-foreground mb-1.5">{ref.title}</h3>
                  <p className="text-xs text-muted-foreground mb-3 font-medium">
                    {ref.authors.join(", ") || "Authors not listed"}
                  </p>
                  <p className="text-xs sm:text-sm text-foreground/80 leading-relaxed mb-4">
                    {ref.abstract}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs border-t border-border pt-3">
                    <a
                      href={ref.paperUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-600 hover:underline"
                    >
                      View{" "}
                      {ref.source === "clinicaltrials"
                        ? "on ClinicalTrials.gov"
                        : ref.source === "pubmed"
                          ? "on PubMed"
                          : "on arXiv"}{" "}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {ref.pdfUrl && (
                      <a
                        href={ref.pdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-600 hover:underline"
                      >
                        {ref.source === "pubmed" ? "PMC Full Text" : "PDF Full Text"} <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {ref.doi && (
                      <a
                        href={`https://doi.org/${encodeURIComponent(ref.doi)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-muted-foreground hover:underline"
                      >
                        DOI <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Citation Modal */}
      {citeModalPaper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-md border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Quote className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-foreground">Cite Research Paper</h3>
              </div>
              <button
                type="button"
                onClick={() => setCiteModalPaper(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <p className="text-xs font-semibold text-foreground line-clamp-2">
                {citeModalPaper.title}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {getIdentifierBadgeText(citeModalPaper)} &bull;{" "}
                {(citeModalPaper.authorsOrSponsor ? [citeModalPaper.authorsOrSponsor] : citeModalPaper.authors)
                  .slice(0, 3)
                  .join(", ")}
              </p>
            </div>

            {/* Citation Formats */}
            <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
              {(
                [
                  { id: "apa", label: "APA 7th" },
                  { id: "bibtex", label: "BibTeX" },
                  { id: "mla", label: "MLA 9th" },
                  { id: "chicago", label: "Chicago" },
                  { id: "rationale", label: "Study Rationale Snippet" },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => {
                    setCiteFormat(fmt.id);
                    setCopiedFormat(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    citeFormat === fmt.id
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            {/* Output Box */}
            <div className="relative">
              <pre className="max-h-56 overflow-y-auto rounded-md border border-border bg-muted/30 p-4 text-xs font-mono text-foreground whitespace-pre-wrap leading-relaxed select-all">
                {getActiveCitationText(citeModalPaper)}
              </pre>
            </div>

            <div className="flex items-center justify-between pt-2">
              <p className="text-[11px] text-muted-foreground">
                Ready to paste into Overleaf, Word, or Tinat study description.
              </p>
              <button
                type="button"
                onClick={() => copyCitationText(getActiveCitationText(citeModalPaper))}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition shadow-xs"
              >
                {copiedFormat ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copy Citation</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Study Design Insights Modal */}
      {insightsPaper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-md border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-border bg-muted/20 space-y-3.5 shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <TinatLogo size={44} variant="color" />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg font-bold text-foreground">
                        AI Study Design Insights
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-sm bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-700 dark:text-purple-300 border border-purple-500/20">
                        Tinat AI
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Methodological suggestions & survey indicators tailored for Ethiopian field research
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={insightsPaper.paperUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hidden sm:inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition"
                    title={`Open on ${getSourceDisplayName(insightsPaper.source)}`}
                  >
                    <span>
                      {getIdentifierBadgeText(insightsPaper)}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setInsightsPaper(null)}
                    className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
                    aria-label="Close modal"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Paper Reference Banner */}
              <div className="rounded-md border border-border/80 bg-background/80 p-3 sm:p-3.5 space-y-1.5">
                <p className="text-xs sm:text-sm font-semibold text-foreground line-clamp-2">
                  {insightsPaper.title}
                </p>
                <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted-foreground">
                  <span>
                    {insightsPaper.authors.slice(0, 3).join(", ")}
                    {insightsPaper.authors.length > 3 ? " et al." : ""}
                  </span>
                  <span>&bull;</span>
                  <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 font-medium text-foreground">
                    {insightsPaper.primaryCategory}
                  </span>
                  {insightsPaper.publishedAt && (
                    <>
                      <span>&bull;</span>
                      <span>Published {new Date(insightsPaper.publishedAt).getFullYear()}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Segmented Navigation Tabs */}
            {!isLoadingInsights && insightsData && (
              <div className="flex items-center gap-1.5 px-5 sm:px-6 pt-3 pb-2 border-b border-border bg-card overflow-x-auto no-scrollbar shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveInsightsTab("overview")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition ${
                    activeInsightsTab === "overview"
                      ? "bg-purple-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <TinatLogo size={16} variant="color" />
                  <span>Methodology & Synthesis</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveInsightsTab("questions")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition ${
                    activeInsightsTab === "questions"
                      ? "bg-purple-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  <span>Survey Questions</span>
                  {insightsData.recommendedQuestions?.length > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-sm font-bold ${
                        activeInsightsTab === "questions"
                          ? "bg-white/20 text-white"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {insightsData.recommendedQuestions.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveInsightsTab("rationale")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition ${
                    activeInsightsTab === "rationale"
                      ? "bg-purple-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <Quote className="h-3.5 w-3.5" />
                  <span>Rationale & Citations</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveInsightsTab("field")}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition ${
                    activeInsightsTab === "field"
                      ? "bg-purple-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Field Guidance</span>
                </button>
              </div>
            )}

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {isLoadingInsights ? (
                <div className="mx-auto w-full max-w-xl py-10">
                  <AIRequestProgress
                    title="Preparing paper-based study-design insights"
                    steps={[
                      `Reading ${insightsPaper?.title || "the selected paper"}, its abstract, and citation details`,
                      "Generating methodology notes with AI when enabled, or using the built-in structured template",
                      "Preparing survey question suggestions and Ethiopian field guidance",
                    ]}
                  />
                </div>
              ) : insightsData ? (
                <div>
                  {/* Tab 1: Methodology & Synthesis */}
                  {activeInsightsTab === "overview" && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600">
                            <TinatLogo size={16} variant="color" />
                          </span>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            Scientific Synthesis & Study Design Notes
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyInsightItem(
                              "synthesis",
                              insightsData.aiContent ||
                                `${insightsData.studyRationale}\n\nContextual Note:\n${insightsData.contextualNote}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition"
                        >
                          {copiedInsightsKey === "synthesis" ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span className="text-emerald-600 font-semibold">Copied Synthesis!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>Copy Full Synthesis</span>
                            </>
                          )}
                        </button>
                      </div>

                      {insightsData.aiContent ? (
                        <div className="rounded-md border border-border/80 bg-muted/20 p-5 shadow-xs text-foreground">
                          <ArtifactRenderer content={insightsData.aiContent} />
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="rounded-md border border-border bg-card p-4 space-y-2">
                            <h5 className="text-xs font-bold text-foreground flex items-center gap-2">
                              <Lightbulb className="h-4 w-4 text-amber-500" />
                              Theoretical Framework & Empirical Findings
                            </h5>
                            <p className="text-xs text-foreground/90 leading-relaxed">
                              {insightsData.studyRationale}
                            </p>
                          </div>
                          <div className="rounded-md border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2 text-emerald-950 dark:text-emerald-100">
                            <h5 className="text-xs font-bold flex items-center gap-2">
                              <Globe className="h-4 w-4 text-emerald-600" />
                              Field Implementation Notes
                            </h5>
                            <p className="text-xs leading-relaxed">{insightsData.contextualNote}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 2: Survey Questions Preview */}
                  {activeInsightsTab === "questions" && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                            <ListChecks className="h-4 w-4 text-purple-600" />
                            Recommended Questionnaire Indicators
                          </h4>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Standardized for participant survey clarity & field enumerator ease.
                          </p>
                        </div>
                        {insightsData.recommendedQuestions?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => copyAllQuestions(insightsData.recommendedQuestions)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition"
                          >
                            {copiedInsightsKey === "all-questions" ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span className="text-emerald-600 font-semibold">All Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                                <span>Copy All Questions</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {insightsData.recommendedQuestions?.length > 0 ? (
                        <div className="space-y-3">
                          {insightsData.recommendedQuestions.map((q: any, i: number) => {
                            const isCopied = copiedInsightsKey === `q-${i}`;
                            return (
                              <div
                                key={i}
                                className="rounded-md border border-border bg-card p-4 space-y-3 hover:border-purple-500/30 transition shadow-xs"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="inline-flex items-center justify-center h-6 w-6 rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300 font-bold text-xs">
                                      {i + 1}
                                    </span>
                                    <span className="inline-flex items-center rounded-lg bg-muted px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                                      {q.type === "LINEAR_SCALE"
                                        ? "5-Point Likert Scale"
                                        : q.type === "MULTIPLE_CHOICE"
                                        ? "Multiple Choice"
                                        : "Open Text"}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyInsightItem(
                                        `q-${i}`,
                                        `${q.text}\n${
                                          q.options?.length
                                            ? q.options.map((o: string) => `- ${o}`).join("\n")
                                            : ""
                                        }`
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition"
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        <span className="text-emerald-600 font-semibold text-[11px]">
                                          Copied
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3.5 w-3.5" />
                                        <span className="text-[11px]">Copy</span>
                                      </>
                                    )}
                                  </button>
                                </div>

                                <p className="text-sm font-semibold text-foreground leading-snug">
                                  {q.text}
                                </p>

                                {/* Visual Preview of Question Controls */}
                                <div className="rounded-md border border-border/70 bg-muted/20 p-3 pt-2.5">
                                  <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground mb-2">
                                    Question Preview:
                                  </p>

                                  {q.type === "LINEAR_SCALE" ? (
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium">
                                        <span>{q.scaleMinLabel || "1 - Strongly Disagree"}</span>
                                        <span>{q.scaleMaxLabel || "5 - Strongly Agree"}</span>
                                      </div>
                                      <div className="grid grid-cols-5 gap-2">
                                        {[1, 2, 3, 4, 5].map((val) => (
                                          <div
                                            key={val}
                                            className="flex h-9 items-center justify-center rounded-md border border-border bg-card text-xs font-semibold text-foreground/80"
                                          >
                                            {val}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ) : q.type === "MULTIPLE_CHOICE" && q.options?.length ? (
                                    <div className="space-y-1.5">
                                      {q.options.map((opt: string, optIdx: number) => (
                                        <div
                                          key={optIdx}
                                          className="flex items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground/90"
                                        >
                                          <span className="h-3.5 w-3.5 rounded-full border-2 border-muted-foreground/40 shrink-0" />
                                          <span>{opt}</span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="rounded-md border border-dashed border-border bg-card px-3 py-3 text-xs text-muted-foreground italic">
                                      Participant provides descriptive local response here...
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="py-8 text-center text-xs text-muted-foreground">
                          No specific survey indicators generated for this paper.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Study Rationale & Citations */}
                  {activeInsightsTab === "rationale" && (
                    <div className="space-y-4">
                      {/* Study Rationale */}
                      <div className="rounded-md border border-border bg-card p-5 space-y-3 shadow-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600">
                              <Lightbulb className="h-4 w-4" />
                            </span>
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                                Background Rationale Paragraph
                              </h4>
                              <p className="text-[11px] text-muted-foreground">
                                Ready to insert into study description, ethical board submission, or methodology section.
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyInsightItem("rationale", insightsData.studyRationale)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition"
                          >
                            {copiedInsightsKey === "rationale" ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span className="text-emerald-600 font-semibold">Copied Rationale!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                                <span>Copy Rationale</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="rounded-md border-l-4 border-amber-500 bg-amber-500/5 p-4 text-xs leading-relaxed text-foreground italic">
                          "{insightsData.studyRationale}"
                        </div>
                      </div>

                      {/* Formatted Citations */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* APA Citation */}
                        <div className="rounded-md border border-border bg-card p-4 space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-foreground">APA Citation (7th Ed.)</span>
                            <button
                              type="button"
                              onClick={() =>
                                copyInsightItem(
                                  "apa",
                                  insightsData.apaCitation || generateApaCitation(insightsPaper)
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition"
                            >
                              {copiedInsightsKey === "apa" ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  <span className="text-emerald-600 font-semibold text-[11px]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span className="text-[11px]">Copy APA</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="rounded-md border border-border bg-muted/30 p-3 text-xs font-mono text-foreground whitespace-pre-wrap leading-relaxed select-all">
                            {insightsData.apaCitation || generateApaCitation(insightsPaper)}
                          </pre>
                        </div>

                        {/* BibTeX Citation */}
                        <div className="rounded-md border border-border bg-card p-4 space-y-2.5 shadow-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-foreground">BibTeX Citation</span>
                            <button
                              type="button"
                              onClick={() =>
                                copyInsightItem(
                                  "bibtex",
                                  insightsData.bibtexCitation || generateBibtex(insightsPaper)
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition"
                            >
                              {copiedInsightsKey === "bibtex" ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  <span className="text-emerald-600 font-semibold text-[11px]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span className="text-[11px]">Copy BibTeX</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="rounded-md border border-border bg-muted/30 p-3 text-xs font-mono text-foreground whitespace-pre-wrap leading-relaxed select-all max-h-36 overflow-y-auto">
                            {insightsData.bibtexCitation || generateBibtex(insightsPaper)}
                          </pre>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tab 4: Field Guidance */}
                  {activeInsightsTab === "field" && (
                    <div className="space-y-4">
                      {/* Contextual Note Card */}
                      <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-5 space-y-2 text-emerald-950 dark:text-emerald-100 shadow-xs">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/20 text-emerald-600">
                            <Globe className="h-4 w-4" />
                          </span>
                          <h4 className="text-xs font-bold uppercase tracking-wider">
                            Ethiopian Field Deployment Consideration
                          </h4>
                        </div>
                        <p className="text-xs leading-relaxed font-medium">
                          {insightsData.contextualNote}
                        </p>
                      </div>

                      {/* Structured Field Protocol Checklist */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="rounded-md border border-border bg-card p-4 space-y-2 shadow-xs">
                          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                              1
                            </span>
                            Language Localization
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            Ensure scale endpoints and options are translated into Amharic, Afaan Oromoo, or Tigrinya with culturally calibrated terminology.
                          </p>
                        </div>

                        <div className="rounded-md border border-border bg-card p-4 space-y-2 shadow-xs">
                          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600">
                              2
                            </span>
                            Offline Data Collection
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            For rural kebeles or clinics with intermittent connectivity, instruct enumerators to use Tinat's offline cache mode for instant local sync.
                          </p>
                        </div>

                        <div className="rounded-md border border-border bg-card p-4 space-y-2 shadow-xs">
                          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                              3
                            </span>
                            Community Consent & Trust
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            Pair formal written consent with brief verbal walkthroughs to maintain clarity and participant comfort across diverse literacy levels.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  Could not load insights. Please try again.
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 p-4 sm:p-5 border-t border-border bg-muted/20 shrink-0">
              <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
                <TinatLogo size={16} variant="color" />
                <span>Tinat AI Research Synthesis</span>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setInsightsPaper(null)}
                  className="rounded-md border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleStartStudyWithPaper(
                      insightsPaper,
                      insightsData?.recommendedQuestions
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-md bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-700 hover:to-teal-700 transition shadow-md shadow-emerald-500/15"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {insightsData?.recommendedQuestions?.length > 0
                      ? `Create Study With ${insightsData.recommendedQuestions.length} Questions`
                      : "Create Study With This Context"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
