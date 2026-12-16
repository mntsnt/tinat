"use client";

import { useState, useEffect, useMemo } from "react";
import type { DragEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  FolderKanban,
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertCircle,
  Users,
  FileText,
  Activity,
  MessageSquare,
  Scale,
  Plus,
  Search,
  Filter,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  Lock,
  Globe2,
  MoreVertical,
  Download,
  Copy,
  Trash2,
  Send,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Layers,
  FileCode,
  Tag,
  Paperclip,
  Check,
  CheckSquare,
  Heart,
  Info,
  MessagesSquare,
  Menu,
  X,
  Settings,
  Maximize2,
  Minimize2,
  RotateCcw,
} from "lucide-react";
import { Upload } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArtifactRenderer } from "@/app/ai/components/ArtifactRenderer";
import { ProjectTeamChat } from "./ProjectTeamChat";
import { ProjectLiteratureTab } from "./ProjectLiteratureTab";
import { ProjectSettingsTab } from "./ProjectSettingsTab";
import { useConfirm } from "@/app/components/ui/ConfirmDialog";
import { TinatLogo } from "@/app/components/ui/TinatLogo";
import { AVAILABLE_MODELS, getAIModel, type AIModelId } from "@/lib/ai/models";

interface ProjectWorkspaceClientProps {
  projectId: string;
  currentUserId: string;
}

const PROJECT_AI_ACTIONS = [
  {
    id: "SUMMARIZE_STATUS",
    label: "Executive Summary",
    desc: "Current progress & blockers",
    requestText: "Generate a structured executive summary of this project's status, progress, milestones, and blockers.",
  },
  {
    id: "CHECK_ETHICS_GAPS",
    label: "Ethics & Compliance Audit",
    desc: "IRB & STROBE/CONSORT checks",
    requestText: "Audit this project's ethical, regulatory, and methodological readiness (IRB, sensitive data, STROBE/CONSORT).",
  },
  {
    id: "GENERATE_MANUSCRIPT_OUTLINE",
    label: "IMRAD Manuscript Outline",
    desc: "Publication draft scaffolding",
    requestText: "Generate a publication-grade IMRAD manuscript outline and drafting scaffold for this project.",
  },
  {
    id: "DRAFT_TASK_BREAKDOWN",
    label: "Suggest Next Phase Tasks",
    desc: "Concrete actionable tasks",
    requestText: "Propose actionable, prioritized research tasks and next steps to advance this project.",
  },
] as const;

function formatProjectAiUserPrompt(content: string): { title?: string; text: string } {
  if (typeof content !== "string") return { text: "" };
  const trimmed = content.trim();
  const match = trimmed.match(/^Execute:\s*([A-Z0-9_]+)/i);
  if (match) {
    const actionKey = match[1].toUpperCase();
    const actionObj = PROJECT_AI_ACTIONS.find((a) => a.id === actionKey);
    if (actionObj) {
      return { title: actionObj.label, text: actionObj.requestText };
    }
    return {
      title: actionKey.replace(/_/g, " "),
      text: `Review and analyze ${actionKey.replace(/_/g, " ").toLowerCase()} for this project.`,
    };
  }
  return { text: trimmed };
}

interface ProjectMilestoneView {
  id: string;
  title: string;
  description: string | null;
  deadline: string | null;
  phase: string;
  isCompleted: boolean;
  tasks?: { id: string }[];
}

interface ProjectNoteView {
  id: string;
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  updatedAt: string;
  author?: { name: string | null } | null;
}

interface ProjectDiscussionReplyView {
  id: string;
  content: string;
  createdAt: string;
  author?: { name: string | null } | null;
  reactions?: { id: string }[];
  _count?: { reactions: number };
}

interface ProjectDiscussionView {
  id: string;
  title: string;
  content: string;
  category: string;
  isResolved: boolean;
  createdAt: string;
  author?: { id: string; name: string | null } | null;
  replies?: ProjectDiscussionReplyView[];
  reactions?: { id: string }[];
  _count?: { reactions: number };
}

interface ProjectDecisionView {
  id: string;
  decisionNumber: number;
  decision: string;
  reason: string | null;
  relatedDoc: string | null;
  status: string;
  date: string;
  madeBy?: { name: string | null } | null;
}

interface ProjectOutputView {
  id: string;
  title: string;
  type: string;
  status: string;
  targetJournal: string | null;
  submissionDeadline: string | null;
  linkUrl: string | null;
  fileUrl: string | null;
}

const LIFECYCLE_PHASES = [
  "IDEA",
  "PLANNING",
  "LITERATURE_REVIEW",
  "PROTOCOL",
  "ETHICS_APPROVAL",
  "DATA_COLLECTION",
  "DATA_CLEANING",
  "ANALYSIS",
  "MANUSCRIPT",
  "SUBMISSION",
  "PUBLICATION",
  "COMPLETED",
];

const FILE_FOLDERS = [
  { id: "ALL", label: "All Files" },
  { id: "PROTOCOL", label: "Protocols & SOPs" },
  { id: "ETHICS", label: "Ethics & IRB Documents" },
  { id: "LITERATURE", label: "Literature & References" },
  { id: "DATA", label: "Raw Data (Sensitive)" },
  { id: "ANALYSIS", label: "Statistical Analysis" },
  { id: "MANUSCRIPT", label: "Manuscript Drafts" },
];

const PROJECT_MARKDOWN_CLASS =
  "prose prose-sm dark:prose-invert max-w-none break-words text-foreground [&>h1]:mb-3 [&>h1]:text-lg [&>h1]:font-semibold [&>h2]:mb-2 [&>h2]:mt-5 [&>h2]:text-base [&>h2]:font-semibold [&>h3]:mb-2 [&>h3]:mt-4 [&>h3]:text-sm [&>h3]:font-semibold [&>p]:my-3 [&>p]:leading-7 [&>ul]:my-3 [&>ul]:list-disc [&>ul]:pl-5 [&>ol]:my-3 [&>ol]:list-decimal [&>ol]:pl-5 [&>blockquote]:border-l-2 [&>blockquote]:border-primary/40 [&>blockquote]:pl-4 [&>blockquote]:text-muted-foreground [&>pre]:overflow-x-auto [&>pre]:rounded-lg [&>pre]:bg-muted [&>pre]:p-3 [&>table]:w-full [&>table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:bg-muted/50 [&_th]:p-2 [&_th]:text-left [&_td]:border [&_td]:border-border [&_td]:p-2";

export function ProjectWorkspaceClient({ projectId, currentUserId }: ProjectWorkspaceClientProps) {
  const { confirm } = useConfirm();
  const router = useRouter();
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [project, setProject] = useState<any>(null);
  const [auth, setAuth] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [googleDriveConnected, setGoogleDriveConnected] = useState<
    "checking" | "connected" | "disconnected" | "error"
  >("checking");
  const [isExportingSheets, setIsExportingSheets] = useState(false);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string | null>(null);
  const [sheetsExportError, setSheetsExportError] = useState<string | null>(null);
  const [isExportingStata, setIsExportingStata] = useState(false);
  const [stataExportError, setStataExportError] = useState<string | null>(null);
  const [stataDirectCommand, setStataDirectCommand] = useState<string | null>(null);
  const [stataCommandCopied, setStataCommandCopied] = useState(false);
  const [isExportingR, setIsExportingR] = useState(false);
  const [rExportError, setRExportError] = useState<string | null>(null);

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    | "overview"
    | "tasks"
    | "team"
    | "files"
    | "studies"
    | "records"
    | "chat"
    | "ai"
    | "settings"
  >("overview");
  const [recordTab, setRecordTab] = useState<"milestones" | "notes" | "discussions" | "decisions" | "outputs" | "bibliography">("milestones");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const handleDesktopChange = (event: MediaQueryListEvent) => {
      if (event.matches) setSidebarOpen(false);
    };
    if (desktopQuery.matches) setSidebarOpen(false);
    desktopQuery.addEventListener("change", handleDesktopChange);
    return () => desktopQuery.removeEventListener("change", handleDesktopChange);
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [sidebarOpen]);

  // Tab sub-states
  const [taskView, setTaskView] = useState<"kanban" | "list">("kanban");
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<string | null>(null);
  const [fileFolderFilter, setFileFolderFilter] = useState("ALL");
  const [notesCategoryFilter, setNotesCategoryFilter] = useState("ALL");

  // Modals state
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showMilestoneModal, setShowMilestoneModal] = useState(false);
  const [showDecisionModal, setShowDecisionModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [showDiscussionModal, setShowDiscussionModal] = useState(false);
  const [showStudyModal, setShowStudyModal] = useState(false);
  const [showOutputModal, setShowOutputModal] = useState(false);
  const [showFileModal, setShowFileModal] = useState(false);
  const [uploadFileName, setUploadFileName] = useState("");
  const [uploadFileFolder, setUploadFileFolder] = useState("PROTOCOL");
  const [uploadFileUrl, setUploadFileUrl] = useState("");
  const [uploadFileSize, setUploadFileSize] = useState(0);
  const [uploadFileSensitive, setUploadFileSensitive] = useState(false);
  const [uploadFileNotes, setUploadFileNotes] = useState("");
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [isChatHeaderExpanded, setIsChatHeaderExpanded] = useState(false);
  const [isAiMaximized, setIsAiMaximized] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isAiMaximized) {
        setIsAiMaximized(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAiMaximized]);

  // Form states
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskStatus, setTaskStatus] = useState("TODO");
  const [taskPriority, setTaskPriority] = useState("MEDIUM");
  const [taskPhase, setTaskPhase] = useState("PLANNING");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");

  const canEditTasks = Boolean(
    auth?.canEditTasks ||
    auth?.isLead ||
    auth?.userRole === "RESEARCHER" ||
    auth?.userRole === "ADMIN" ||
    project?.projectLeadId === currentUserId
  );

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("RESEARCHER");
  const [inviteMessage, setInviteMessage] = useState("");

  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDesc, setMilestoneDesc] = useState("");
  const [milestoneDeadline, setMilestoneDeadline] = useState("");
  const [milestonePhase, setMilestonePhase] = useState("PLANNING");

  const [decisionText, setDecisionText] = useState("");
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionRelatedDoc, setDecisionRelatedDoc] = useState("");

  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteCategory, setNoteCategory] = useState("Protocol Decisions");

  const [discTitle, setDiscTitle] = useState("");
  const [discContent, setDiscContent] = useState("");
  const [discCategory, setDiscCategory] = useState("General");
  const [activeDiscussion, setActiveDiscussion] = useState<any>(null);
  const [replyContent, setReplyContent] = useState("");

  // Studies state
  const [availableStudies, setAvailableStudies] = useState<any[]>([]);
  const [selectedStudyToLink, setSelectedStudyToLink] = useState("");
  const [studyLinkNotes, setStudyLinkNotes] = useState("");

  // Outputs state
  const [outputTitle, setOutputTitle] = useState("");
  const [outputType, setOutputType] = useState("RESEARCH_PAPER");
  const [outputJournal, setOutputJournal] = useState("");
  const [outputDeadline, setOutputDeadline] = useState("");

  // AI state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiHistory, setAiHistory] = useState<Array<{ role: string; content: string }>>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(`tinat_project_ai_history_${projectId}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            return parsed.map((item: any) => {
              if (item?.role === "user" && typeof item?.content === "string") {
                const formatted = formatProjectAiUserPrompt(item.content);
                return { ...item, content: formatted.text };
              }
              return item;
            });
          }
        }
      } catch {}
    }
    return [];
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiModel, setAiModel] = useState<AIModelId>("gemini");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    message: string;
    inviteLink?: string;
  } | null>(null);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && projectId && aiHistory.length > 0) {
      try {
        localStorage.setItem(`tinat_project_ai_history_${projectId}`, JSON.stringify(aiHistory));
      } catch {}
    }
  }, [aiHistory, projectId]);

  useEffect(() => {
    fetchProject();
  }, [projectId]);

  useEffect(() => {
    if (!auth?.canAccessHealthData) return;

    let active = true;
    setGoogleDriveConnected("checking");
    fetch("/api/integrations/google/status")
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not check Google connection.");
        if (active) {
          setGoogleDriveConnected(data.connected ? "connected" : "disconnected");
        }
      })
      .catch(() => {
        if (active) {
          setGoogleDriveConnected("error");
          setSheetsExportError("Google connection status could not be checked. Try again.");
        }
      });

    return () => {
      active = false;
    };
  }, [auth?.canAccessHealthData]);

  useEffect(() => {
    const failedInvitations = Number(
      new URLSearchParams(window.location.search).get("inviteEmailsFailed")
    );
    if (failedInvitations > 0) {
      setActionNotice(
        {
          message: `${failedInvitations} project invitation${failedInvitations === 1 ? "" : "s"} could not be emailed. The invitations are saved; try inviting those collaborators again when email delivery is available.`,
        }
      );
    }

    const googleStatus = new URLSearchParams(window.location.search).get("googleIntegration");
    if (googleStatus === "connected") {
      setSheetsExportError(null);
    } else if (googleStatus && googleStatus !== "cancelled") {
      setSheetsExportError(
        googleStatus === "configuration-error"
          ? "Google Drive export is not configured on the server."
          : googleStatus === "permission-denied"
            ? "You need project data clearance to connect Google Drive for this export."
            : "Google Drive could not be connected. Please try again."
      );
    }
  }, []);

  async function copyInvitationLink(inviteLink: string) {
    try {
      await navigator.clipboard.writeText(
        new URL(inviteLink, window.location.origin).toString()
      );
      setCopiedInviteLink(true);
    } catch {
      setActionError("We couldn’t copy the invitation link. Please select and copy it instead.");
    }
  }

  async function fetchProject(showLoading = true) {
    if (showLoading) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to load project workspace");
      }
      const data = await res.json();
      setProject(data.project);
      setAuth(data.auth);
      setTaskPhase(data.project.currentPhase || "PLANNING");
      setMilestonePhase(data.project.currentPhase || "PLANNING");
    } catch (err: any) {
      if (showLoading) {
        setError(err.message || "An error occurred");
      } else {
        setActionError("Your change was saved, but the project could not refresh. Reload to see the latest data.");
      }
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  async function mutateProjectResource(
    path: string,
    method: "POST" | "PUT" | "PATCH" | "DELETE",
    body?: Record<string, unknown>,
    fallbackMessage = "The project could not be updated."
  ) {
    setActionError(null);
    setActionNotice(null);
    setCopiedInviteLink(false);
    try {
      const response = await fetch(path, {
        method,
        ...(body ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        } : {}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || fallbackMessage);
      if (result.emailSent === false) {
        setActionNotice(
          {
            message:
              result.emailMessage ||
              "The invitation was saved, but its email could not be sent.",
            ...(typeof result.inviteLink === "string"
              ? { inviteLink: result.inviteLink }
              : {}),
          }
        );
      }
      await fetchProject(false);
      return true;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallbackMessage);
      return false;
    }
  }

  

  // Load available studies when opening studies modal
  useEffect(() => {
    if (showStudyModal) {
      fetchStudies();
    }
  }, [showStudyModal]);

  async function fetchStudies() {
    try {
      const res = await fetch(`/api/projects/${projectId}/studies`);
      if (res.ok) {
        const data = await res.json();
        setAvailableStudies(data.availableStudies || []);
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function exportDatasetToSheets() {
    setIsExportingSheets(true);
    setSheetsExportError(null);
    setSpreadsheetUrl(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/export/sheets`, {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data.code === "GOOGLE_RECONNECT_REQUIRED") {
          setGoogleDriveConnected("disconnected");
        }
        throw new Error(data.error || "Could not export the dataset to Google Sheets.");
      }
      setSpreadsheetUrl(data.spreadsheetUrl);
    } catch (exportError) {
      setSheetsExportError(
        exportError instanceof Error
          ? exportError.message
          : "Could not export the dataset to Google Sheets."
      );
    } finally {
      setIsExportingSheets(false);
    }
  }

  async function exportDatasetForStata() {
    setIsExportingStata(true);
    setStataExportError(null);
    setStataDirectCommand(null);
    setStataCommandCopied(false);
    try {
      const response = await fetch(`/api/projects/${projectId}/export/stata`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: "zip",
          includeDirectLoadCommand: true,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not export the dataset for Stata.");
      }

      const directCommand = response.headers.get(
        "X-Stata-Direct-Load-Command"
      );
      if (!directCommand) {
        throw new Error("The direct-load command could not be generated.");
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");
      const disposition = response.headers.get("Content-Disposition") || "";
      const fileName = disposition.match(/filename="([^"]+)"/i)?.[1];
      downloadLink.href = downloadUrl;
      downloadLink.download = fileName || "tinat-stata.zip";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 1000);
      setStataDirectCommand(directCommand);
    } catch (exportError) {
      setStataExportError(
        exportError instanceof Error
          ? exportError.message
          : "Could not export the dataset for Stata."
      );
    } finally {
      setIsExportingStata(false);
    }
  }

  async function copyStataDirectCommand() {
    if (!stataDirectCommand) return;
    setStataExportError(null);
    try {
      await navigator.clipboard.writeText(stataDirectCommand);
      setStataCommandCopied(true);
    } catch {
      setStataExportError(
        "Could not copy the Stata command. Select and copy it instead."
      );
    }
  }

  async function exportDatasetForR() {
    setIsExportingR(true);
    setRExportError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/export/r`, {
        method: "POST",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not export the dataset for R.");
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");
      const disposition = response.headers.get("Content-Disposition") || "";
      const fileName = disposition.match(/filename="([^"]+)"/i)?.[1];
      downloadLink.href = downloadUrl;
      downloadLink.download = fileName || "tinat-r.zip";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 1000);
    } catch (exportError) {
      setRExportError(
        exportError instanceof Error
          ? exportError.message
          : "Could not export the dataset for R."
      );
    } finally {
      setIsExportingR(false);
    }
  }

  // Phase advance / update
  async function handlePhaseChange(newPhase: string) {
    if (!auth?.canManageProject) return;
    const previousPhase = project?.currentPhase;
    setProject((prev: any) => (prev ? { ...prev, currentPhase: newPhase } : prev));
    const success = await mutateProjectResource(
      `/api/projects/${projectId}`,
      "PATCH",
      { currentPhase: newPhase },
      "Project phase could not be updated."
    );
    if (!success) {
      setProject((prev: any) => (prev ? { ...prev, currentPhase: previousPhase } : prev));
    }
  }

  // Task creation
  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/tasks`,
      "POST",
      {
          title: taskTitle.trim(),
          description: taskDesc.trim() || null,
          status: taskStatus || "TODO",
          priority: taskPriority,
          phase: taskPhase,
          assigneeId: taskAssignee || null,
          dueDate: taskDueDate || null,
      },
      "Task could not be created."
    );
    if (saved) {
      setShowTaskModal(false);
      setTaskTitle("");
      setTaskDesc("");
      setTaskStatus("TODO");
    }
  }

  // Task status toggle
  async function handleTaskStatusChange(taskId: string, newStatus: string) {
    return mutateProjectResource(`/api/projects/${projectId}/tasks/${taskId}`, "PATCH", { status: newStatus }, "Task status could not be updated.");
  }

  async function handleTaskDrop(event: DragEvent<HTMLDivElement>, newStatus: string) {
    event.preventDefault();
    const taskId = event.dataTransfer.getData("text/plain") || draggedTaskId;
    setDragOverStatus(null);
    setDraggedTaskId(null);
    if (!taskId) return;
    const task = project.tasks?.find((item: { id: string; status: string }) => item.id === taskId);
    if (task && task.status !== newStatus) {
      await handleTaskStatusChange(taskId, newStatus);
    }
  }

  // Milestone toggle
  async function handleToggleMilestone(milestoneId: string, currentVal: boolean) {
    await mutateProjectResource(
      `/api/projects/${projectId}/milestones/${milestoneId}`,
      "PATCH",
      { isCompleted: !currentVal },
      "Milestone status could not be changed."
    );
  }

  // Add Milestone
  async function handleCreateMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!milestoneTitle.trim()) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/milestones`,
      "POST",
      {
        title: milestoneTitle.trim(),
        description: milestoneDesc.trim() || null,
        phase: milestonePhase,
        deadline: milestoneDeadline || null,
      },
      "Milestone could not be created."
    );
    if (saved) {
      setShowMilestoneModal(false);
      setMilestoneTitle("");
      setMilestoneDesc("");
      setMilestoneDeadline("");
    }
  }

  async function handleDeleteMilestone(milestoneId: string, title: string) {
    const ok = await confirm({
      title: "Delete Milestone",
      message: `Delete milestone "${title}"?`,
      variant: "danger",
      confirmText: "Delete",
    });
    if (!ok) return;
    await mutateProjectResource(
      `/api/projects/${projectId}/milestones/${milestoneId}`,
      "DELETE",
      undefined,
      "Milestone could not be deleted."
    );
  }

  // Delete Project
  async function handleDeleteProject() {
    const ok = await confirm({
      title: "Delete Research Project",
      message: `Are you sure you want to permanently delete "${project?.title}" and all its tasks, files, milestones, discussions, and activity logs? This action cannot be undone.`,
      variant: "danger",
      confirmText: "Delete Project",
    });
    if (!ok) return;

    setIsDeletingProject(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete project");
      }
      router.push("/projects");
    } catch (err: any) {
      setActionError(err.message || "Failed to delete project");
      setIsDeletingProject(false);
    }
  }

  // Send Invitation
  async function handleInviteMember(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/members`,
      "POST",
      {
          email: inviteEmail.trim(),
          role: inviteRole,
          message: inviteMessage.trim() || null,
      },
      "Invitation could not be sent."
    );
    if (saved) {
      setShowInviteModal(false);
      setInviteEmail("");
      setInviteMessage("");
    }
  }

  // Log Methodological Decision
  async function handleCreateDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decisionText.trim()) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/decisions`,
      "POST",
      {
        decision: decisionText.trim(),
        reason: decisionReason.trim() || null,
        relatedDoc: decisionRelatedDoc.trim() || null,
      },
      "Decision could not be recorded."
    );
    if (saved) {
      setShowDecisionModal(false);
      setDecisionText("");
      setDecisionReason("");
      setDecisionRelatedDoc("");
    }
  }

  // Create Note
  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/notes`,
      "POST",
      { title: noteTitle.trim(), content: noteContent.trim(), category: noteCategory },
      "Research note could not be saved."
    );
    if (saved) {
      setShowNoteModal(false);
      setNoteTitle("");
      setNoteContent("");
    }
  }

  async function handleToggleNotePinned(noteId: string, isPinned: boolean) {
    await mutateProjectResource(
      `/api/projects/${projectId}/notes/${noteId}`,
      "PATCH",
      { isPinned: !isPinned },
      "Note pin status could not be changed."
    );
  }

  async function handleDeleteNote(noteId: string, title: string) {
    const ok = await confirm({
      title: "Delete Research Note",
      message: `Delete note "${title}"?`,
      variant: "danger",
      confirmText: "Delete",
    });
    if (!ok) return;
    await mutateProjectResource(
      `/api/projects/${projectId}/notes/${noteId}`,
      "DELETE",
      undefined,
      "Research note could not be deleted."
    );
  }

  // Create Discussion Thread
  async function handleCreateDiscussion(e: React.FormEvent) {
    e.preventDefault();
    if (!discTitle.trim() || !discContent.trim()) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/discussions`,
      "POST",
      { title: discTitle.trim(), content: discContent.trim(), category: discCategory },
      "Discussion could not be posted."
    );
    if (saved) {
      setShowDiscussionModal(false);
      setDiscTitle("");
      setDiscContent("");
    }
  }

  async function handleToggleDiscussionResolved(discussionId: string, isResolved: boolean) {
    await mutateProjectResource(
      `/api/projects/${projectId}/discussions/${discussionId}`,
      "PATCH",
      { isResolved: !isResolved },
      "Discussion status could not be changed."
    );
  }

  async function handleDeleteDiscussion(discussionId: string, title: string) {
    const ok = await confirm({
      title: "Delete Discussion",
      message: `Delete discussion "${title}"?`,
      variant: "danger",
      confirmText: "Delete",
    });
    if (!ok) return;
    await mutateProjectResource(
      `/api/projects/${projectId}/discussions/${discussionId}`,
      "DELETE",
      undefined,
      "Discussion could not be deleted."
    );
  }

  // Reply to Discussion
  async function handleReplyDiscussion(discussionId: string) {
    if (!replyContent.trim()) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/discussions/${discussionId}/reply`,
      "POST",
      { content: replyContent.trim() },
      "Reply could not be posted."
    );
    if (saved) setReplyContent("");
  }

  async function handleDiscussionReaction(discussionId: string, reacted: boolean) {
    await mutateProjectResource(
      `/api/projects/${projectId}/discussions/${discussionId}/reaction`,
      reacted ? "DELETE" : "PUT",
      undefined,
      "Discussion reaction could not be updated."
    );
  }

  async function handleReplyReaction(discussionId: string, replyId: string, reacted: boolean) {
    await mutateProjectResource(
      `/api/projects/${projectId}/discussions/${discussionId}/replies/${replyId}/reaction`,
      reacted ? "DELETE" : "PUT",
      undefined,
      "Reply reaction could not be updated."
    );
  }

  async function handleUpdateOutputStatus(outputId: string, status: string) {
    await mutateProjectResource(
      `/api/projects/${projectId}/outputs/${outputId}`,
      "PATCH",
      { status },
      "Deliverable status could not be changed."
    );
  }

  // Link Study
  async function handleLinkStudy(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudyToLink) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/studies`,
      "POST",
      {
          studyId: selectedStudyToLink,
          notes: studyLinkNotes.trim() || null,
      },
      "Study could not be linked."
    );
    if (saved) {
      setShowStudyModal(false);
      setSelectedStudyToLink("");
      setStudyLinkNotes("");
    }
  }

  // Add Output
  async function handleCreateOutput(e: React.FormEvent) {
    e.preventDefault();
    if (!outputTitle.trim()) return;
    const saved = await mutateProjectResource(
      `/api/projects/${projectId}/outputs`,
      "POST",
      {
        title: outputTitle.trim(),
        type: outputType,
        targetJournal: outputJournal.trim() || null,
        submissionDeadline: outputDeadline || null,
      },
      "Deliverable could not be created."
    );
    if (saved) {
      setShowOutputModal(false);
      setOutputTitle("");
      setOutputJournal("");
      setOutputDeadline("");
    }
  }

  const handleLocalFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadFileName(file.name);
    setUploadFileSize(file.size);
    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === "string") {
        setUploadFileUrl(e.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  async function handleUploadFileSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFileName.trim()) return;
    if (!uploadFileUrl) {
      setActionError("Please choose a file to upload.");
      return;
    }

    setIsUploadingFile(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: uploadFileName.trim(),
          fileUrl: uploadFileUrl,
          fileSize: uploadFileSize,
          folder: uploadFileFolder,
          isSensitiveHealthData: uploadFileSensitive,
          notes: uploadFileNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to upload file");

      setShowFileModal(false);
      setUploadFileName("");
      setUploadFileUrl("");
      setUploadFileSize(0);
      setUploadFileNotes("");
      setUploadFileSensitive(false);
      await fetchProject(false);
    } catch (err: any) {
      setActionError(err.message || "Failed to upload file");
    } finally {
      setIsUploadingFile(false);
    }
  }

  const handleDeleteFile = async (fileId: string, fileName: string) => {
    const ok = await confirm({
      title: "Delete Research File",
      message: `Are you sure you want to delete "${fileName}"? This action cannot be undone.`,
      variant: "danger",
      confirmText: "Delete File",
    });
    if (!ok) {
      return;
    }
    setDeletingFileId(fileId);
    try {
      await mutateProjectResource(
        `/api/projects/${projectId}/files/${fileId}`,
        "DELETE",
        undefined,
        "Research file could not be deleted."
      );
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleDownloadFile = async (file: { name: string; fileUrl: string }) => {
    if (!file.fileUrl) return;
    try {
      if (file.fileUrl.startsWith("data:") || file.fileUrl.startsWith("blob:")) {
        const a = document.createElement("a");
        a.href = file.fileUrl;
        a.download = file.name || "download";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
      const res = await fetch(file.fileUrl);
      if (!res.ok) throw new Error("Fetch failed");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name || "download";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      const a = document.createElement("a");
      a.href = file.fileUrl;
      a.download = file.name || "download";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  // AI Prompt execution
  async function handleAskAI(customQuery?: string, actionType?: string) {
    const actionObj = PROJECT_AI_ACTIONS.find((action) => action.id === actionType);
    const query = (customQuery || (actionObj ? actionObj.requestText : aiPrompt)).trim();
    if (!query && !actionType) return;

    setAiLoading(true);
    const newHistory = [
      ...aiHistory,
      { role: "user", content: query || "Run a project research task." },
    ];
    setAiHistory(newHistory);
    setAiPrompt("");

    try {
      const res = await fetch(`/api/projects/${projectId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          action: actionType,
          history: aiHistory,
          model: aiModel,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setAiHistory([
          ...newHistory,
          { role: "assistant", content: data.reply || "No response received." },
        ]);
      } else {
        setAiHistory([
          ...newHistory,
          { role: "assistant", content: `Error: ${data.error || "Project AI was unable to generate a response at this time. Please try again with a different query."}` },
        ]);
      }
    } catch (err: any) {
      setAiHistory([
        ...newHistory,
        { role: "assistant", content: `Error: Unable to connect to Project AI. Please check your internet connection and try again.` },
      ]);
    } finally {
      setAiLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Loading Research Workspace...
          </p>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full p-5 rounded-md border border-destructive/30 bg-card text-center">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-foreground">Workspace Unavailable</h2>
          <p className="text-xs text-muted-foreground mt-1">{error || "Project not found or access denied."}</p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              onClick={() => fetchProject(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-border bg-background text-sm font-medium text-foreground hover:bg-muted transition-colors"
            >
              Retry
            </button>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Projects
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rawProgress = project.progress || project.stats || {};
  const completedTasksCount =
    rawProgress.completedTasks ??
    project.tasks?.filter((t: any) => t.status === "COMPLETED").length ??
    0;
  const totalTasksCount =
    rawProgress.totalTasks ?? project.tasks?.length ?? 0;
  const computedPercentage =
    rawProgress.progressPercentage ??
    rawProgress.percentage ??
    (totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0);

  const completedMilestonesCount =
    rawProgress.completedMilestones ??
    project.milestones?.filter((m: any) => m.isCompleted).length ??
    0;
  const totalMilestonesCount =
    rawProgress.totalMilestones ?? project.milestones?.length ?? 0;

  const rawHealth = rawProgress.health;
  const healthStatus: "ON_TRACK" | "ATTENTION_NEEDED" | "AT_RISK" =
    typeof rawHealth === "object" && rawHealth?.status
      ? rawHealth.status
      : typeof rawHealth === "string"
      ? (rawHealth as any)
      : "ON_TRACK";

  const healthLabel =
    typeof rawHealth === "object" && rawHealth?.label
      ? rawHealth.label
      : healthStatus === "ON_TRACK"
      ? "On Track"
      : healthStatus === "ATTENTION_NEEDED"
      ? "Attention Needed"
      : "At Risk";

  const progress = {
    percentage: computedPercentage,
    totalTasks: totalTasksCount,
    completedTasks: completedTasksCount,
    totalMilestones: totalMilestonesCount,
    completedMilestones: completedMilestonesCount,
    healthStatus,
    healthLabel,
  };
  const currentPhase = project.currentPhase || "PLANNING";
  const currentPhaseIndex = Math.max(0, LIFECYCLE_PHASES.indexOf(currentPhase));
  const phaseProgress = ((currentPhaseIndex + 1) / LIFECYCLE_PHASES.length) * 100;

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-background text-foreground">
      {/* COMPACT TOP APP HEADER */}
      <header className="shrink-0 h-14 border-b border-border bg-card/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-3 z-20">
        {/* Left: Mobile Toggle + Return Link + Breadcrumbs */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="lg:hidden flex h-10 w-10 items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Toggle navigation menu"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link
            href="/projects"
            className="group flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            title="Return to all research projects"
          >
            <ArrowLeft className="h-4 w-4 text-primary transition-transform group-hover:-translate-x-0.5" />
            <span className="hidden sm:inline">All Research Projects</span>
          </Link>
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground/40" />
          <span className="truncate text-xs font-semibold text-foreground max-w-[140px] sm:max-w-xs md:max-w-md">
            {project.title}
          </span>
        </div>

        {/* Right: Quick Action CTAs & Health Pill */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Live Project Health Pill */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-semibold ${
              progress.healthStatus === "ON_TRACK"
                ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : progress.healthStatus === "ATTENTION_NEEDED"
                ? "border border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                : "border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                progress.healthStatus === "ON_TRACK"
                  ? "bg-emerald-500 animate-pulse"
                  : progress.healthStatus === "ATTENTION_NEEDED"
                  ? "bg-amber-500"
                  : "bg-rose-500"
              }`}
            />
            <span className="hidden sm:inline">{progress.healthLabel}</span>
          </span>

          {/* Invite Member */}
          {auth?.canManageTeam && (
            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted shadow-2xs transition-colors"
              title="Invite Team Member"
            >
              <Users className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="hidden md:inline">Invite Member</span>
            </button>
          )}

          {/* New Task */}
          {canEditTasks && (
            <button
              type="button"
              onClick={() => {
                setTaskStatus("TODO");
                setShowTaskModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 shadow-2xs transition-colors cursor-pointer"
              title="Create New Project Task"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Task</span>
            </button>
          )}
        </div>
      </header>

      {/* MAIN CONTAINER: SIDEBAR + CONTENT */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Mobile backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-xs z-30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* DEDICATED LEFT NAVIGATION SIDEBAR */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-40 w-60 sm:w-64 shrink-0 flex flex-col border-r border-border bg-card transition-transform duration-200 lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          aria-label="Project workspace sidebar"
        >
          {/* Sidebar Top: Workspace Views Label */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Workspace Views
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden flex h-10 w-10 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Navigation view items (Overview, Tasks, Team, Files, Studies, Records, Chat, AI) */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {[
              { id: "overview", label: "Overview", icon: Layers, count: null },
              { id: "tasks", label: "Tasks", icon: CheckCircle2, count: project.tasks?.length ?? 0 },
              { id: "team", label: "Team", icon: Users, count: project.members?.length ?? 0 },
              { id: "files", label: "Files & Data", icon: FileText, count: project.files?.length ?? 0 },
              { id: "studies", label: "Linked Studies", icon: Activity, count: project.linkedStudies?.length ?? 0 },
              { id: "records", label: "Research Log", icon: BookOpen, count: null },
              { id: "chat", label: "Team Chat", icon: MessagesSquare, count: null },
              { id: "ai", label: "Project AI", icon: Activity, count: null },
              { id: "settings", label: "Settings", icon: Settings, count: null },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id as any);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {tab.id === "ai" ? (
                      <TinatLogo size={16} variant="color" />
                    ) : (
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          isActive ? "text-primary" : "text-muted-foreground"
                        }`}
                      />
                    )}
                    <span className="truncate">{tab.label}</span>
                  </div>
                  {tab.count !== null && (
                    <span
                      className={`rounded-sm px-1.5 py-0.5 text-[10px] font-bold ${
                        isActive
                          ? "bg-primary/10 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer: Compliance standard indicator */}
          <div className="p-3 border-t border-border/60 text-[11px] text-muted-foreground flex items-center gap-2 bg-muted/20">
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
            <span className="truncate">IRB & Ethics Compliant</span>
          </div>
        </aside>

        {/* MAIN WORKSPACE CONTENT */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-background">
          {/* Mobile Horizontal Tab Strip (Quick Tab Switcher) */}
          <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-border bg-card/95 px-3 py-1.5 shrink-0">
            {[
              { id: "overview", label: "Overview", icon: Layers },
              { id: "tasks", label: "Tasks", icon: CheckCircle2, count: project.tasks?.length ?? 0 },
              { id: "team", label: "Team", icon: Users, count: project.members?.length ?? 0 },
              { id: "files", label: "Files", icon: FileText, count: project.files?.length ?? 0 },
              { id: "studies", label: "Studies", icon: Activity, count: project.linkedStudies?.length ?? 0 },
              { id: "records", label: "Records", icon: BookOpen },
              { id: "chat", label: "Chat", icon: MessagesSquare },
              { id: "ai", label: "AI", icon: Activity },
              { id: "settings", label: "Settings", icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {tab.id === "ai" ? (
                    <TinatLogo size={14} variant="color" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                  <span>{tab.label}</span>
                  {tab.count !== undefined && tab.count > 0 && (
                    <span
                      className={`rounded-sm px-1.5 py-0.2 text-[10px] font-bold ${
                        isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {/* Row: Hero Project Title, Study Badges & Lifecycle Progress */}
          {activeTab !== "ai" && activeTab !== "chat" ? (
            <div className="shrink-0 border-b border-border/60 bg-card/60 px-4 py-3 sm:px-6 lg:px-8 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Study Design Badge */}
                    <span className="rounded-md border border-border/80 bg-muted/60 px-2 py-0.5 text-[11px] font-semibold text-foreground uppercase tracking-wider">
                      {project.studyDesign || project.category || "Observational Study"}
                    </span>

                    {/* Visibility Badge */}
                    {project.visibility === "PUBLIC" ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        <Globe2 className="h-3 w-3" />
                        Public Study
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        <Lock className="h-3 w-3" />
                        Team Workspace
                      </span>
                    )}
                  </div>

                  {/* Project Title */}
                  <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl lg:text-2xl leading-snug truncate">
                    {project.title}
                  </h1>

                  {/* Lead Investigator & Institution */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      Led by <strong className="font-semibold text-foreground">{project.lead?.name || "Research team"}</strong>
                    </span>
                    {project.institution && (
                      <>
                        <span className="text-muted-foreground/40">·</span>
                        <span>{project.institution}</span>
                      </>
                    )}
                    {project.category && (
                      <>
                        <span className="text-muted-foreground/40">·</span>
                        <span>{project.category}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Research Phase Stepper Card */}
              <div className="flex flex-col gap-2.5 rounded-lg border border-border/80 bg-muted/20 p-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <label htmlFor="project-phase" className="text-xs font-semibold text-muted-foreground">
                    Research Phase:
                  </label>
                  <select
                    id="project-phase"
                    value={currentPhase}
                    disabled={!auth?.canManageProject}
                    onChange={(event) => handlePhaseChange(event.target.value)}
                    className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-semibold text-foreground focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-75 cursor-pointer"
                  >
                    {LIFECYCLE_PHASES.map((phase) => (
                      <option key={phase} value={phase}>
                        {phase.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-muted-foreground">
                    Step <strong className="text-foreground">{currentPhaseIndex + 1}</strong> of {LIFECYCLE_PHASES.length}
                  </span>
                </div>

                <div className="flex items-center gap-3 sm:w-1/3">
                  <div
                    className="h-2 flex-1 overflow-hidden rounded-full bg-muted border border-border/40"
                    role="progressbar"
                    aria-label="Research lifecycle progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(phaseProgress)}
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{ width: `${phaseProgress}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-foreground tabular-nums">
                    {Math.round(phaseProgress)}%
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="shrink-0 border-b border-border/60 bg-card/60 backdrop-blur-xs px-4 py-2 sm:px-6 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="rounded-md border border-border/80 bg-muted/60 px-2 py-0.5 text-[11px] font-semibold text-foreground uppercase tracking-wider shrink-0">
                  {project.studyDesign || project.category || "Observational Study"}
                </span>
                <span className="text-sm font-semibold text-foreground truncate">
                  {project.title}
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0 text-xs text-muted-foreground">
                <span className="hidden sm:inline">
                  Phase: <strong className="text-foreground">{currentPhase.replace(/_/g, " ")}</strong>
                </span>
                <span className="rounded-sm bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                  {Math.round(phaseProgress)}%
                </span>
              </div>
            </div>
          )}

          {/* Main Tab Content View */}
          <main
            className={`min-h-0 flex-1 ${
              activeTab === "chat" || activeTab === "ai"
                ? "flex flex-col overflow-hidden p-2 sm:p-4 bg-muted/10"
                : "overflow-y-auto p-4 sm:p-6 lg:p-8 bg-muted/10"
            }`}
          >
            <div
          className={
            activeTab === "chat" || activeTab === "ai"
              ? "h-full flex-1 min-h-0 flex flex-col w-full"
              : "mx-auto w-full max-w-7xl"
          }
        >
        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Top Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Progress Card */}
              <div className="p-4 rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                  <span className="font-semibold uppercase tracking-wider">Project Progress</span>
                  <span className="font-bold text-primary dark:text-primary text-sm">
                    {progress.percentage}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden mb-4">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${progress.percentage}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-border">
                  <div>
                    <span className="text-muted-foreground">Tasks Completed</span>
                    <div className="font-bold text-foreground mt-0.5">
                      {progress.completedTasks} / {progress.totalTasks}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Milestones Reached</span>
                    <div className="font-bold text-foreground mt-0.5">
                      {progress.completedMilestones} / {progress.totalMilestones}
                    </div>
                  </div>
                </div>
              </div>

              {/* Research Protocol Card */}
              <div className="p-4 rounded-lg border border-border bg-card">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Hypothesis / Research Question
                </span>
                <p className="mt-2 text-xs text-foreground line-clamp-3 leading-relaxed">
                  {project.researchQuestion || "No research question documented yet. Add PICO question in settings."}
                </p>
                <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Objective</span>
                  <span className="font-semibold text-foreground truncate max-w-[180px]">
                    {project.objective || "Standard protocol"}
                  </span>
                </div>
              </div>

              {/* Ethics & Compliance Card */}
              <div className="p-4 rounded-lg border border-border bg-card">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-primary mb-2 uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  IRB / Ethics Status
                </div>
                <div className="text-sm font-bold text-foreground">
                  {project.ethicsApprovalNumber ? `Ref: ${project.ethicsApprovalNumber}` : "Pending Approval / Review"}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {project.ethicsCommittee ? `Committee: ${project.ethicsCommittee}` : "No review board registered."}
                </p>
                <div className="mt-4 pt-3 border-t border-border text-[11px] text-muted-foreground flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Participant health data access segregated</span>
                </div>
              </div>
            </div>

            {/* Upcoming Milestones & Recent Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Upcoming Milestones */}
              <div className="lg:col-span-2 p-4 rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-primary" />
                    Key Milestones
                  </h3>
                  
                </div>

                <div className="space-y-3">
                  {project.milestones?.slice(0, 4).map((m: any) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between p-3 rounded-md bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => handleToggleMilestone(m.id, m.isCompleted)}
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            m.isCompleted
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "border-border bg-background"
                          }`}
                        >
                          {m.isCompleted && <Check className="w-3 h-3" />}
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-semibold ${
                              m.isCompleted
                                ? "line-through text-muted-foreground"
                                : "text-foreground"
                            }`}
                          >
                            {m.title}
                          </span>
                          {m.phase && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {m.phase.replace(/_/g, " ")}
                            </span>
                          )}
                        </div>
                      </div>

                      {m.deadline && (
                        <span className="text-[11px] text-muted-foreground font-medium">
                          {new Date(m.deadline).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Activity Log */}
              <div className="p-4 rounded-lg border border-border bg-card">
                <h3 className="font-semibold text-sm text-foreground mb-4 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" />
                  Recent Audit Activity
                </h3>

                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {project.activities?.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No activity logged yet.</p>
                  ) : (
                    project.activities?.slice(0, 6).map((act: any) => (
                      <div key={act.id} className="text-xs border-l-2 border-primary/40 pl-2.5 py-1">
                        <p className="text-foreground font-medium leading-snug">
                          {act.description}
                        </p>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(act.createdAt).toLocaleDateString()} {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TASKS (KANBAN & LIST) */}
        {activeTab === "tasks" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="flex items-center p-1 rounded-md bg-slate-200/60 dark:bg-slate-800 text-xs font-semibold">
                  <button
                    onClick={() => setTaskView("kanban")}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      taskView === "kanban"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Kanban Board
                  </button>
                  <button
                    onClick={() => setTaskView("list")}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      taskView === "list"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    List View
                  </button>
                </div>
              </div>

              {canEditTasks && (
                <button
                  type="button"
                  onClick={() => {
                    setTaskStatus("TODO");
                    setShowTaskModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs cursor-pointer transition-all active:scale-98"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Research Task</span>
                </button>
              )}
            </div>

            {/* Kanban Columns */}
            {taskView === "kanban" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3">
                {[
                  { id: "TODO", label: "To Do", bg: "bg-muted/40" },
                  { id: "IN_PROGRESS", label: "In Progress", bg: "bg-primary/5" },
                  { id: "IN_REVIEW", label: "In Review", bg: "bg-violet-50/50 dark:bg-violet-950/20" },
                  { id: "BLOCKED", label: "Blocked", bg: "bg-rose-50/50 dark:bg-rose-950/20" },
                  { id: "COMPLETED", label: "Done", bg: "bg-emerald-50/50 dark:bg-emerald-950/20" },
                ].map((col) => {
                  const tasksInCol = project.tasks?.filter((t: any) => t.status === col.id) || [];
                  return (
                    <div
                      key={col.id}
                      onDragOver={(event) => {
                        if (!canEditTasks) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        setDragOverStatus(col.id);
                      }}
                      onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                          setDragOverStatus(null);
                        }
                      }}
                      onDrop={(event) => void handleTaskDrop(event, col.id)}
                      className={`min-h-[320px] rounded-lg border p-3.5 transition-colors ${
                        dragOverStatus === col.id
                          ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                          : `border-border ${col.bg}`
                      } flex flex-col`}
                    >
                      <div className="flex items-center justify-between mb-3 px-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-foreground">
                            {col.label}
                          </span>
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-sm bg-muted text-muted-foreground">
                            {tasksInCol.length}
                          </span>
                        </div>
                        {canEditTasks && (
                          <button
                            type="button"
                            onClick={() => {
                              setTaskStatus(col.id);
                              setShowTaskModal(true);
                            }}
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer"
                            title={`Add task to ${col.label}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="space-y-2.5 flex-1">
                        {tasksInCol.map((task: any) => (
                          <div
                            key={task.id}
                            draggable={Boolean(canEditTasks)}
                            onDragStart={(event) => {
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", task.id);
                              setDraggedTaskId(task.id);
                            }}
                            onDragEnd={() => {
                              setDraggedTaskId(null);
                              setDragOverStatus(null);
                            }}
                            className={`p-3.5 rounded-md border border-border bg-card hover:border-primary/40 transition-colors text-xs ${
                              canEditTasks ? "cursor-grab active:cursor-grabbing" : ""
                            } ${draggedTaskId === task.id ? "opacity-50" : ""}`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-1.5">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  task.priority === "URGENT"
                                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                                    : task.priority === "HIGH"
                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                                }`}
                              >
                                {task.priority}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-medium">{task.phase}</span>
                            </div>

                            <h4 className="font-semibold text-foreground leading-snug">
                              {task.title}
                            </h4>

                            {task.description && (
                              <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                                {task.description}
                              </p>
                            )}

                            {/* Footer */}
                            <div className="mt-3 pt-2.5 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>{task.assignee?.name || "Unassigned"}</span>
                              {canEditTasks && (
                                <select
                                  value={task.status}
                                  onChange={(e) => handleTaskStatusChange(task.id, e.target.value)}
                                  className="text-[10px] rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-0.5"
                                >
                                  <option value="TODO">To Do</option>
                                  <option value="IN_PROGRESS">Progress</option>
                                  <option value="IN_REVIEW">Review</option>
                                  <option value="BLOCKED">Blocked</option>
                                  <option value="COMPLETED">Done</option>
                                </select>
                              )}
                            </div>
                          </div>
                        ))}

                        {tasksInCol.length === 0 && (
                          <div className="h-20 rounded-md border border-dashed border-border/60 flex items-center justify-center text-muted-foreground text-xs italic">
                            No {col.label.toLowerCase()} tasks
                          </div>
                        )}
                      </div>

                      {canEditTasks && (
                        <button
                          type="button"
                          onClick={() => {
                            setTaskStatus(col.id);
                            setShowTaskModal(true);
                          }}
                          className="mt-2.5 w-full py-2 px-3 rounded-lg border border-dashed border-border/80 hover:border-primary/50 hover:bg-background/80 text-muted-foreground hover:text-primary text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add task</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              /* List View */
              project.tasks?.length ? (
                <div className="divide-y divide-border rounded-lg border border-border bg-card overflow-hidden text-xs">
                  {project.tasks.map((task: any) => (
                    <div key={task.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() =>
                            canEditTasks &&
                            handleTaskStatusChange(
                              task.id,
                              task.status === "COMPLETED" ? "TODO" : "COMPLETED"
                            )
                          }
                          disabled={!canEditTasks}
                          className={`w-4 h-4 rounded border flex items-center justify-center ${
                            task.status === "COMPLETED"
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "border-border bg-background"
                          } ${canEditTasks ? "cursor-pointer" : "cursor-default"}`}
                        >
                          {task.status === "COMPLETED" && <Check className="w-3 h-3" />}
                        </button>
                        <div>
                          <h4
                            className={`font-semibold ${
                              task.status === "COMPLETED"
                                ? "line-through text-muted-foreground"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {task.title}
                          </h4>
                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                            <span>Phase: {task.phase}</span>
                            <span>•</span>
                            <span>Priority: {task.priority}</span>
                            {task.dueDate && (
                              <>
                                <span>•</span>
                                <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          {task.assignee?.name || "Unassigned"}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-sm ${
                            task.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {task.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-border p-12 text-center bg-card">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3">
                    <CheckSquare className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-semibold text-foreground">No tasks created yet</h4>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto mb-4">
                    Organize research deliverables, allocate assignments to investigators, and manage research milestones.
                  </p>
                  {canEditTasks && (
                    <button
                      type="button"
                      onClick={() => {
                        setTaskStatus("TODO");
                        setShowTaskModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs cursor-pointer transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create First Task</span>
                    </button>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* TAB 3: MILESTONES & TIMELINE */}
        

        {/* TAB 4: TEAM & PERMISSIONS */}
        {activeTab === "team" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-base text-foreground">Research team</h3>
                <p className="text-xs text-muted-foreground">Manage collaborators and their access levels.</p>
              </div>
              {auth?.canManageTeam && (
                <button
                  onClick={() => setShowInviteModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
                >
                  <Users className="w-3.5 h-3.5" />
                  Invite Collaborator
                </button>
              )}
            </div>

            {/* Team Directory Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {project.members?.map((member: any) => {
                const canAccessHealth = [
                  "PROJECT_OWNER",
                  "PRINCIPAL_INVESTIGATOR",
                  "DATA_ANALYST",
                ].includes(member.role);
                return (
                  <div
                    key={member.id}
                    className="p-4 rounded-lg border border-border bg-card text-xs"
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center text-sm uppercase">
                        {member.user.name?.charAt(0) || "U"}
                      </div>
                      <div>
                        <h4 className="font-semibold text-foreground text-sm">
                          {member.user.name}
                        </h4>
                        <span className="text-[11px] text-muted-foreground">{member.user.email}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Role:</span>
                        <span className="font-bold text-primary dark:text-primary">
                          {member.role.replace(/_/g, " ")}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Data clearance:</span>
                        {canAccessHealth ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                            <ShieldCheck className="w-3 h-3" />
                            Cleared
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
                            <Lock className="w-3 h-3" />
                            Restricted
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: FILES & DATA REPOSITORY */}
        {activeTab === "files" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-base text-foreground">Files & Data</h3>
                <p className="text-xs text-muted-foreground">Organized directories with version control and sensitive data isolation.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowFileModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold shadow-sm transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload File
              </button>
            </div>

            {/* Folder Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 text-xs font-medium">
              {FILE_FOLDERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFileFolderFilter(f.id)}
                  className={`px-3 py-1.5 rounded-md border transition-all whitespace-nowrap ${
                    fileFolderFilter === f.id
                      ? "bg-primary text-primary-foreground border-primary font-semibold"
                      : "bg-background text-foreground border-border hover:bg-muted/40"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Sensitive Data Notice */}
            {fileFolderFilter === "DATA" && (
              <div className="p-4 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-sm">Protected Health Information (PHI) Notice</h4>
                  <p className="mt-0.5 leading-relaxed">
                    This directory is reserved for clinical, participant, or observational microdata. Only team members with verified health data clearance (PI or Data Analyst) can view unmasked download URLs.
                  </p>
                </div>
              </div>
            )}

            {/* Files List */}
            <div className="divide-y divide-border rounded-lg border border-border bg-card overflow-hidden text-xs">
              {project.files?.filter((f: any) =>
                fileFolderFilter === "ALL" ? true : f.folder === fileFolderFilter
              ).length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  No files in this folder yet.
                </div>
              ) : (
                project.files
                  ?.filter((f: any) =>
                    fileFolderFilter === "ALL" ? true : f.folder === fileFolderFilter
                  )
                  .map((file: any) => (
                    <div key={file.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <FileText className="w-5 h-5 text-primary shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground">
                              {file.name}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                              v{file.version}
                            </span>
                            {file.isSensitiveHealthData && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" /> Sensitive PHI
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground">
                            Uploaded by {file.uploader?.name || "Team Member"} · {file.folder}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {file.fileUrl ? (
                          <button
                            type="button"
                            onClick={() => handleDownloadFile(file)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-border bg-background text-foreground hover:bg-muted transition-colors font-medium text-xs shadow-sm active:scale-95"
                          >
                            <Download className="w-3.5 h-3.5 text-primary" />
                            Download
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-rose-500 flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Access Restricted
                          </span>
                        )}

                        {(auth?.canManageProject || file.uploaderId === currentUserId || file.uploader?.id === currentUserId) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(file.id, file.name)}
                            disabled={deletingFileId === file.id}
                            aria-label={`Delete file ${file.name}`}
                            title="Delete file"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors font-medium text-xs shadow-sm active:scale-95 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {deletingFileId === file.id ? "Deleting..." : "Delete"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* TAB 6: NOTES & WIKI */}
        

        {/* TAB 7: DISCUSSIONS & CHAT */}
        

        {/* TAB 8: DECISION LOG */}
        

        {activeTab === "chat" && (
          <div className="flex-1 min-h-0 h-full flex flex-col">
            <ProjectTeamChat
              projectId={projectId}
              projectTitle={project.title}
              currentUserId={currentUserId}
              lead={project.lead ? {
                id: project.lead.id,
                name: project.lead.name,
                avatarUrl: project.lead.avatarUrl,
                institution: project.lead.institution,
                role: "PROJECT_LEAD",
              } : null}
              members={project.members || []}
            />
          </div>
        )}

        {/* TAB 9: LINKED STUDIES */}
        {(activeTab === "studies" || activeTab === "records") && (
          <div className="space-y-6">
            <div className={activeTab === "records" ? "hidden" : "flex items-center justify-between"}>
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Connected Tinat Data-Collection Studies
                </h3>
              </div>
            </div>

            {activeTab === "studies" && auth?.canAccessHealthData && (
              <div className="grid gap-3 md:grid-cols-2">
                <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground">Google Sheets dataset export</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Export linked study responses to a spreadsheet in your Google Drive.
                    </p>
                    {sheetsExportError && (
                      <p role="alert" className="mt-2 text-xs text-destructive">
                        {sheetsExportError}
                      </p>
                    )}
                    {spreadsheetUrl && (
                      <a
                        href={spreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        Open exported spreadsheet <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {googleDriveConnected === "connected" ? (
                      <button
                        type="button"
                        onClick={exportDatasetToSheets}
                        disabled={isExportingSheets || !project.linkedStudies?.length}
                        className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {isExportingSheets ? "Exporting..." : "Export dataset to Google Sheets"}
                      </button>
                    ) : googleDriveConnected === "checking" ? (
                      <span className="text-xs text-muted-foreground">Checking Google connection...</span>
                    ) : (
                      <a
                        href={`/api/integrations/google/connect?projectId=${encodeURIComponent(projectId)}`}
                        className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                      >
                        Connect Google Drive
                      </a>
                    )}
                  </div>
                </section>

                <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <Image
                        src="/logos/stata-logo.png"
                        alt=""
                        width={512}
                        height={512}
                        className="h-9 w-[72px] shrink-0 rounded object-cover"
                      />
                      <h3 className="text-sm font-semibold text-foreground">
                        Stata dataset export
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Download a Stata 14+ dataset, starter analysis script, and variable map.
                      No Stata license or Google connection is needed on Tinat.
                    </p>
                    {stataExportError && (
                      <p role="alert" className="mt-2 text-xs text-destructive">
                        {stataExportError}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={exportDatasetForStata}
                      disabled={isExportingStata || !project.linkedStudies?.length}
                      className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isExportingStata
                        ? "Preparing Stata export..."
                        : "Export for Stata (.dta + .do)"}
                    </button>
                  </div>
                  {stataDirectCommand && (
                    <div className="space-y-2 border-t border-border pt-3">
                      <p className="text-xs text-muted-foreground">
                        Direct-load link expires in 15 minutes.
                      </p>
                      <div className="flex items-start gap-2">
                        <code className="min-w-0 flex-1 break-all rounded bg-muted p-2 text-xs text-foreground">
                          {stataDirectCommand}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyStataDirectCommand()}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                        >
                          {stataCommandCopied ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {stataCommandCopied ? "Copied" : "Copy command"}
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <Image
                        src="/logos/r-logo.png"
                        alt=""
                        width={724}
                        height={561}
                        className="h-10 w-12 shrink-0 object-contain"
                      />
                      <h3 className="text-sm font-semibold text-foreground">
                        R / RStudio dataset export
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Download a labelled R dataset, Quarto report, variable map, and
                      publication-ready starter figure.
                    </p>
                    {rExportError && (
                      <p role="alert" className="mt-2 text-xs text-destructive">
                        {rExportError}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={exportDatasetForR}
                      disabled={isExportingR || !project.linkedStudies?.length}
                      className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isExportingR
                        ? "Preparing R export..."
                        : "Export for R / RStudio (.rds + .qmd)"}
                    </button>
                  </div>
                </section>
              </div>
            )}

            {activeTab === "records" && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Research log</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Keep milestones, notes, discussions, decisions, deliverables, and literature references together.
                  </p>
                </div>

                <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800" role="tablist" aria-label="Research log sections">
                  {([
                    ["milestones", "Milestones", project.milestones?.length || 0],
                    ["notes", "Notes", project.notes?.length || 0],
                    ["discussions", "Discussions", project.discussions?.length || 0],
                    ["decisions", "Decision log", project.decisions?.length || 0],
                    ["outputs", "Deliverables", project.outputs?.length || 0],
                    ["bibliography", "Bibliography", null],
                  ] as const).map(([id, label, count]) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={recordTab === id}
                      onClick={() => {
                        setRecordTab(id);
                        setActionError(null);
                      }}
                      className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                        recordTab === id
                          ? "border-primary text-primary"
                          : "border-transparent text-muted-foreground hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {label} {count !== null && <span className="ml-1 text-xs text-muted-foreground">{count}</span>}
                    </button>
                  ))}
                </div>

                {recordTab === "bibliography" && (
                  <ProjectLiteratureTab
                    projectId={projectId}
                    canEdit={Boolean(auth?.canEditTasks || auth?.canMakeDecisions)}
                  />
                )}

                {recordTab === "milestones" && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">Project milestones</h3>
                        <p className="text-sm text-muted-foreground">Track major research checkpoints and completion.</p>
                      </div>
                      {(auth?.canManageProject || auth?.canMakeDecisions) && (
                        <button onClick={() => setShowMilestoneModal(true)} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
                          <Plus className="h-4 w-4" /> Add milestone
                        </button>
                      )}
                    </div>
                    {project.milestones?.length ? (
                      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {project.milestones.map((milestone: ProjectMilestoneView) => (
                          <div key={milestone.id} className="flex items-start gap-3 p-4">
                            <button
                              type="button"
                              disabled={!auth?.canEditTasks && !auth?.canManageProject}
                              onClick={() => handleToggleMilestone(milestone.id, milestone.isCompleted)}
                              aria-label={`${milestone.isCompleted ? "Reopen" : "Complete"} ${milestone.title}`}
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${milestone.isCompleted ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 dark:border-slate-600"} disabled:cursor-not-allowed disabled:opacity-50`}
                            >
                              {milestone.isCompleted && <Check className="h-3.5 w-3.5" />}
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <h4 className={`font-medium ${milestone.isCompleted ? "text-muted-foreground line-through" : "text-slate-900 dark:text-white"}`}>{milestone.title}</h4>
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{milestone.phase?.replace(/_/g, " ")}</span>
                              </div>
                              {milestone.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{milestone.description}</p>}
                              <p className="mt-2 text-xs text-muted-foreground">
                                {milestone.deadline ? `Due ${new Date(milestone.deadline).toLocaleDateString()}` : "No due date"}
                                {milestone.tasks?.length ? ` · ${milestone.tasks.length} linked task${milestone.tasks.length === 1 ? "" : "s"}` : ""}
                              </p>
                            </div>
                            {auth?.canManageProject && (
                              <button type="button" onClick={() => handleDeleteMilestone(milestone.id, milestone.title)} aria-label={`Delete ${milestone.title}`} className="rounded p-2 text-muted-foreground hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground dark:border-slate-700">
                        No milestones yet. Add the first checkpoint for this project.
                      </div>
                    )}
                  </section>
                )}

                {recordTab === "notes" && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">Research notes</h3>
                        <p className="text-sm text-muted-foreground">Store meeting notes, literature observations, and protocol details.</p>
                      </div>
                      {(auth?.canEditTasks || auth?.canMakeDecisions) && (
                        <button onClick={() => setShowNoteModal(true)} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" /> New note</button>
                      )}
                    </div>
                    {project.notes?.length ? (
                      <div className="grid gap-3 md:grid-cols-2">
                        {project.notes.map((note: ProjectNoteView) => (
                          <article key={note.id} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-semibold text-slate-900 dark:text-white">{note.title}</h4>
                                  {note.isPinned && <span className="rounded bg-primary/10 px-2 py-0.5 text-xs text-primary">Pinned</span>}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">{note.category} · {note.author?.name || "Research team"} · {new Date(note.updatedAt).toLocaleDateString()}</p>
                              </div>
                              <div className="flex shrink-0 gap-1">
                                {(auth?.canEditTasks || auth?.canMakeDecisions) && <button type="button" onClick={() => handleToggleNotePinned(note.id, note.isPinned)} className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">{note.isPinned ? "Unpin" : "Pin"}</button>}
                                {(auth?.canManageProject || auth?.canMakeDecisions) && <button type="button" onClick={() => handleDeleteNote(note.id, note.title)} aria-label={`Delete note ${note.title}`} className="rounded p-2 text-muted-foreground hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"><Trash2 className="h-4 w-4" /></button>}
                              </div>
                            </div>
                            <div className="mt-4 border-t border-border/70 pt-3">
                              <ArtifactRenderer content={note.content} />
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground dark:border-slate-700">No notes yet. Create a shared research note for the team.</div>
                    )}
                  </section>
                )}

                {recordTab === "discussions" && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">Team discussions</h3>
                        <p className="text-sm text-muted-foreground">Discuss study methods and keep replies attached to their topic.</p>
                      </div>
                      <button onClick={() => setShowDiscussionModal(true)} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" /> Start discussion</button>
                    </div>
                    {project.discussions?.length ? (
                      <div className="space-y-3">
                        {project.discussions.map((discussion: ProjectDiscussionView) => (
                          <article key={discussion.id} className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <div className="p-4">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="font-semibold text-slate-900 dark:text-white">{discussion.title}</h4>
                                    <span className={`rounded px-2 py-0.5 text-xs ${discussion.isResolved ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"}`}>{discussion.isResolved ? "Resolved" : "Open"}</span>
                                  </div>
                                  <p className="mt-1 text-xs text-muted-foreground">{discussion.category} · {discussion.author?.name || "Research team"} · {new Date(discussion.createdAt).toLocaleDateString()}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button type="button" onClick={() => setActiveDiscussion(activeDiscussion === discussion.id ? null : discussion.id)} className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm text-primary hover:bg-primary/5">
                                    <MessageSquare className="h-4 w-4" /> {discussion.replies?.length || 0} replies
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDiscussionReaction(discussion.id, Boolean(discussion.reactions?.length))}
                                    aria-pressed={Boolean(discussion.reactions?.length)}
                                    aria-label={`${discussion.reactions?.length ? "Remove reaction from" : "React to"} ${discussion.title}; ${discussion._count?.reactions ?? 0} reactions`}
                                    className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                                      discussion.reactions?.length
                                        ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                                        : "bg-muted/70 text-muted-foreground hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                                    }`}
                                  >
                                    <Heart className={`h-3.5 w-3.5 ${discussion.reactions?.length ? "fill-current" : ""}`} />
                                    {discussion._count?.reactions ?? 0}
                                  </button>
                                  {(auth?.canManageProject || discussion.author?.id === currentUserId) && <button type="button" onClick={() => handleToggleDiscussionResolved(discussion.id, discussion.isResolved)} className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">{discussion.isResolved ? "Reopen" : "Resolve"}</button>}
                                  {(auth?.canManageProject || discussion.author?.id === currentUserId) && <button type="button" onClick={() => handleDeleteDiscussion(discussion.id, discussion.title)} aria-label={`Delete discussion ${discussion.title}`} className="rounded p-2 text-muted-foreground hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"><Trash2 className="h-4 w-4" /></button>}
                                </div>
                              </div>
                              <div className="mt-4 border-t border-border/70 pt-3">
                                <ArtifactRenderer content={discussion.content} />
                              </div>
                            </div>
                            {activeDiscussion === discussion.id && (
                              <div className="space-y-3 border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-muted/30">
                                {discussion.replies?.map((reply: ProjectDiscussionReplyView) => (
                                  <div key={reply.id} className="rounded-md border border-border/60 bg-card p-3.5">
                                    <ArtifactRenderer content={reply.content} />
                                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/60 pt-2.5">
                                      <p className="text-xs text-muted-foreground">{reply.author?.name || "Team member"} · {new Date(reply.createdAt).toLocaleString()}</p>
                                      <button
                                        type="button"
                                        onClick={() => handleReplyReaction(discussion.id, reply.id, Boolean(reply.reactions?.length))}
                                        aria-pressed={Boolean(reply.reactions?.length)}
                                        aria-label={`${reply.reactions?.length ? "Remove reaction from" : "React to"} reply; ${reply._count?.reactions ?? 0} reactions`}
                                        className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs transition-colors ${
                                          reply.reactions?.length
                                            ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                                            : "text-muted-foreground hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                                        }`}
                                      >
                                        <Heart className={`h-3.5 w-3.5 ${reply.reactions?.length ? "fill-current" : ""}`} />
                                        {reply._count?.reactions ?? 0}
                                      </button>
                                    </div>
                                  </div>
                                ))}
                                <form onSubmit={(event) => { event.preventDefault(); handleReplyDiscussion(discussion.id); }} className="flex gap-2">
                                  <input value={replyContent} onChange={(event) => setReplyContent(event.target.value)} aria-label={`Reply to ${discussion.title}`} placeholder="Write a reply..." className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm" />
                                  <button type="submit" disabled={!replyContent.trim()} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"><Send className="h-4 w-4" /> Reply</button>
                                </form>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground dark:border-slate-700">No discussions yet. Start a thread to gather the team’s input.</div>
                    )}
                  </section>
                )}

                {recordTab === "decisions" && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">Methodological decisions</h3>
                        <p className="text-sm text-muted-foreground">Record the rationale behind important changes to the research plan.</p>
                      </div>
                      {auth?.canMakeDecisions && <button onClick={() => setShowDecisionModal(true)} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" /> Log decision</button>}
                    </div>
                    {project.decisions?.length ? (
                      <ol className="space-y-3">
                        {project.decisions.map((decision: ProjectDecisionView) => (
                          <li key={decision.id} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-primary">Decision #{decision.decisionNumber}</span>
                                <span className={`rounded px-2 py-0.5 text-xs ${decision.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>{decision.status}</span>
                              </div>
                              <span className="text-xs text-muted-foreground">{new Date(decision.date).toLocaleDateString()} · {decision.madeBy?.name || "Research lead"}</span>
                            </div>
                            <p className="mt-3 font-medium text-slate-900 dark:text-white">{decision.decision}</p>
                            {decision.reason && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{decision.reason}</p>}
                            {decision.relatedDoc && (
                              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">Document:</span>
                                <span>{decision.relatedDoc}</span>
                              </div>
                            )}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground dark:border-slate-700">No methodological decisions recorded yet.</div>
                    )}
                  </section>
                )}

                {recordTab === "outputs" && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">Research deliverables</h3>
                        <p className="text-sm text-muted-foreground">Track papers, abstracts, datasets, and publication status.</p>
                      </div>
                      {auth?.canEditTasks && <button onClick={() => setShowOutputModal(true)} className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" /> Add deliverable</button>}
                    </div>
                    {project.outputs?.length ? (
                      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {project.outputs.map((output: ProjectOutputView) => {
                          const deliverableUrl = output.linkUrl || output.fileUrl;
                          return (
                            <div key={output.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <h4 className="font-semibold text-slate-900 dark:text-white">{output.title}</h4>
                                <p className="mt-1 text-xs text-muted-foreground">{output.type.replace(/_/g, " ")}{output.targetJournal ? ` · ${output.targetJournal}` : ""}{output.submissionDeadline ? ` · Due ${new Date(output.submissionDeadline).toLocaleDateString()}` : ""}</p>
                                {deliverableUrl && <a href={deliverableUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-primary hover:underline"><ExternalLink className="h-3.5 w-3.5" /> Open deliverable</a>}
                              </div>
                              {auth?.canEditTasks ? (
                                <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                                  Status
                                  <select value={output.status} onChange={(event) => handleUpdateOutputStatus(output.id, event.target.value)} className="rounded-md border border-input bg-background px-2.5 py-2 text-sm text-foreground">
                                    <option value="DRAFT">Draft</option>
                                    <option value="IN_REVIEW">In review</option>
                                    <option value="SUBMITTED">Submitted</option>
                                    <option value="ACCEPTED">Accepted</option>
                                    <option value="PUBLISHED">Published</option>
                                  </select>
                                </label>
                              ) : (
                                <span className="rounded bg-muted px-2.5 py-1.5 text-xs font-medium text-foreground">{output.status.replace(/_/g, " ")}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-muted-foreground dark:border-slate-700">No deliverables registered yet.</div>
                    )}
                  </section>
                )}
              </div>
            )}
              <div className={activeTab === "records" ? "hidden" : "flex items-center justify-between"}>
                <div>
                <p className="text-xs text-muted-foreground">
                  Link live clinical surveys, trials, or questionnaires created on Tinat to automatically track recruitment.
                </p>
              </div>
              {auth?.canManageStudies && (
                <button
                  onClick={() => setShowStudyModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Connect Study
                </button>
              )}
            </div>

            <div className={activeTab === "records" ? "hidden" : "grid grid-cols-1 md:grid-cols-2 gap-4"}>
              {project.linkedStudies?.length === 0 ? (
                <div className="col-span-full p-6 text-center text-muted-foreground rounded-md border border-dashed border-slate-200 dark:border-slate-800">
                  No data-collection studies linked to this project yet. Connect a study to see live participant metrics.
                </div>
              ) : (
                project.linkedStudies?.map((ls: any) => (
                  <div
                    key={ls.id}
                    className="p-5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {ls.study.title}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-sm bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        {ls.study.status}
                      </span>
                    </div>

                    <p className="text-muted-foreground line-clamp-2 mb-4">
                      {ls.study.description || "Tinat participant data collection study"}
                    </p>

                    <div className="grid grid-cols-2 gap-3 p-3 rounded-md bg-slate-50 dark:bg-slate-800/40 text-center mb-3">
                      <div>
                        <div className="text-base font-bold text-primary dark:text-primary">
                          {ls.study._count?.responses || 0}
                        </div>
                        <span className="text-[10px] text-muted-foreground">Participant Responses</span>
                      </div>
                      <div>
                        <div className="text-base font-bold text-slate-800 dark:text-slate-200">
                          {ls.study._count?.questions || 0}
                        </div>
                        <span className="text-[10px] text-muted-foreground">Instrument Questions</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-muted-foreground">
                      <span>Linked by {ls.linkedBy?.name}</span>
                      <Link
                        href={`/researcher/studies`}
                        className="text-primary dark:text-primary font-semibold flex items-center gap-1 hover:underline"
                      >
                        Open In Study Manager <ChevronRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 10: OUTPUTS & MANUSCRIPT */}
        

        {/* TAB 11: ASK PROJECT AI */}
        {activeTab === "ai" && (
          <div
            className={
              isAiMaximized
                ? "fixed inset-0 z-50 flex flex-col bg-background p-3 sm:p-5 shadow-2xl animate-in fade-in duration-150"
                : "flex h-full min-h-0 flex-1 flex-col"
            }
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-border bg-card shadow-sm">
              {/* Header Bar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/20 px-4 py-2.5 sm:px-6">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <TinatLogo size={16} variant="color" />
                  </span>
                  <div>
                    <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                      Project AI Assistant
                    </h3>
                    <p className="text-xs text-muted-foreground hidden sm:block">
                      Research intelligence grounded on this project's protocols, tasks, and data.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="relative flex max-w-[190px] items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground">
                    <TinatLogo size={14} variant="color" />
                    <span className="sr-only">Project AI model</span>
                    <select
                      aria-label="Project AI model"
                      value={aiModel}
                      disabled={aiLoading}
                      onChange={(event) => {
                        const model = getAIModel(event.target.value);
                        if (model) setAiModel(model.id);
                      }}
                      className="w-full min-w-0 appearance-none truncate bg-transparent pr-4 text-xs outline-none disabled:opacity-60"
                    >
                      {AVAILABLE_MODELS.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-muted-foreground" />
                  </label>

                  {aiHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAiHistory([]);
                        if (typeof window !== "undefined") {
                          try {
                            localStorage.removeItem(`tinat_project_ai_history_${projectId}`);
                          } catch {}
                        }
                      }}
                      disabled={aiLoading}
                      title="Clear chat history"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="hidden sm:inline">Clear Chat</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsAiMaximized((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors shadow-2xs"
                    title={isAiMaximized ? "Exit Fullscreen (Esc)" : "Expand AI Workspace to Fullscreen"}
                  >
                    {isAiMaximized ? (
                      <>
                        <Minimize2 className="h-3.5 w-3.5 text-primary" />
                        <span className="hidden sm:inline">Exit Fullscreen</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-3.5 w-3.5 text-primary" />
                        <span className="hidden sm:inline">Expand View</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Quick Action Suggestion Chips */}
              <div className="shrink-0 flex items-center gap-2 overflow-x-auto border-b border-border/60 bg-muted/10 px-4 py-2 sm:px-6">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider shrink-0 mr-1">
                  Quick Tasks:
                </span>
                {PROJECT_AI_ACTIONS.map((act) => (
                  <button
                    key={act.id}
                    disabled={aiLoading}
                    onClick={() => handleAskAI(undefined, act.id)}
                    title={act.desc}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border/80 bg-background px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-muted disabled:opacity-50"
                  >
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>

              {/* Chat Message Stream */}
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6 lg:p-8">
                {aiHistory.length === 0 ? (
                  <div className="flex h-full min-h-[300px] flex-col items-center justify-center p-6 text-center text-muted-foreground">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-md border border-primary/20 bg-primary/10">
                      <TinatLogo size={28} variant="color" />
                    </span>
                    <h4 className="text-base font-semibold text-foreground sm:text-lg">
                      Research, with your project in context
                    </h4>
                    <p className="mt-2 max-w-lg text-sm leading-6">
                      Ask about methodology, sample size, manuscript drafting, ethical review, or choose a quick research task below.
                    </p>
                    <div className="mt-6 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2 text-left">
                      {PROJECT_AI_ACTIONS.map((act) => (
                        <button
                          key={act.id}
                          disabled={aiLoading}
                          onClick={() => handleAskAI(undefined, act.id)}
                          className="rounded-md border border-border bg-card p-3.5 text-left transition hover:border-primary/40 hover:bg-muted/60 disabled:opacity-50"
                        >
                          <div className="text-xs font-semibold text-foreground">{act.label}</div>
                          <div className="mt-0.5 text-[11px] text-muted-foreground">{act.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  aiHistory.map((item, idx) => {
                    const isError = item.role === "assistant" && item.content.startsWith("Error:");
                    const errorText = isError ? item.content.replace(/^Error:\s*/, "") : "";
                    return (
                      <div
                        key={idx}
                        className={`mx-auto w-full max-w-5xl rounded-md border p-4 text-sm leading-7 sm:p-5 ${
                          isError
                            ? "border-destructive/30 bg-destructive/5 text-foreground shadow-2xs dark:bg-destructive/10"
                            : item.role === "assistant"
                              ? "border-border bg-card text-foreground shadow-2xs"
                              : "ml-8 max-w-[88%] border-primary/20 bg-primary/5 text-foreground sm:max-w-[80%]"
                        }`}
                      >
                        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                          {item.role === "assistant" ? (
                            isError ? (
                              <>
                                <AlertCircle className="w-3.5 h-3.5 text-destructive" />
                                <span className="text-destructive font-semibold">Project AI Notice</span>
                              </>
                            ) : (
                              <>
                                <TinatLogo size={14} variant="color" />
                                <span>Project AI</span>
                              </>
                            )
                          ) : (
                            <span>You</span>
                          )}
                        </div>
                        {isError ? (
                          <div className="flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
                            <div className="flex-1">
                              <p className="font-medium text-foreground">{errorText}</p>
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                You can try asking a narrower question, or re-running the analysis with different project context.
                              </p>
                            </div>
                          </div>
                        ) : item.role === "assistant" ? (
                          <ArtifactRenderer content={item.content} />
                        ) : (
                          <div className="space-y-1.5">
                            {(() => {
                              const formatted = formatProjectAiUserPrompt(item.content);
                              return (
                                <>
                                  {formatted.title && (
                                    <div className="inline-flex items-center gap-1.5 rounded-md border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                                      <TinatLogo size={12} variant="color" />
                                      <span>{formatted.title}</span>
                                    </div>
                                  )}
                                  <div className="whitespace-pre-wrap text-foreground leading-relaxed">{formatted.text}</div>
                                </>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                {aiLoading && (
                  <div className="mx-auto flex w-full max-w-5xl items-center gap-2 rounded-md border border-border bg-muted/50 p-4 text-sm text-muted-foreground" role="status">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    <span>Analyzing project data and formulating research response...</span>
                  </div>
                )}
              </div>

              {/* Roomy Textarea Form */}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  handleAskAI();
                }}
                className="shrink-0 border-t border-border bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
              >
                <div className="flex gap-2.5 items-end">
                  <textarea
                    rows={2}
                    placeholder="Ask a question about this project, request analysis, or press Shift+Enter for newline..."
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (aiPrompt.trim() && !aiLoading) {
                          handleAskAI();
                        }
                      }
                    }}
                    disabled={aiLoading}
                    aria-label="Ask a question about this project"
                    className="min-h-[56px] max-h-36 min-w-0 flex-1 resize-y rounded-md border border-input bg-card px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading || !aiPrompt.trim()}
                    className="inline-flex h-[56px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-3.5 sm:px-5 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 9: SETTINGS */}
        {activeTab === "settings" && (
          <ProjectSettingsTab
            project={project}
            auth={auth}
            onProjectUpdated={() => fetchProject(false)}
          />
        )}
        </div>
      </main>
        </div>
      </div>

      {(actionError || actionNotice) && (
        <div className="fixed bottom-4 right-4 z-[60] flex max-w-md flex-col gap-2">
          {actionError && (
            <div role="alert" className="flex items-start gap-4 rounded-md border border-destructive/20 bg-card p-4 text-sm text-foreground shadow-lg">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <span className="flex-1 leading-5">{actionError}</span>
              <button type="button" onClick={() => setActionError(null)} className="shrink-0 font-semibold text-muted-foreground underline underline-offset-2">Dismiss</button>
            </div>
          )}
          {actionNotice && (
            <div role="status" className="flex items-start gap-3 rounded-md border border-amber-500/25 bg-card p-4 text-sm text-foreground shadow-lg">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="flex-1 leading-5">
                {actionNotice.message}
                {actionNotice.inviteLink && (
                  <span className="mt-2 flex items-center gap-2 rounded-md bg-muted p-2">
                    <code className="min-w-0 flex-1 break-all font-mono text-[11px]">
                      {typeof window === "undefined"
                        ? actionNotice.inviteLink
                        : `${window.location.origin}${actionNotice.inviteLink}`}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        if (actionNotice.inviteLink) {
                          void copyInvitationLink(actionNotice.inviteLink);
                        }
                      }}
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary"
                    >
                      {copiedInviteLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedInviteLink ? "Copied" : "Copy"}
                    </button>
                  </span>
                )}
              </span>
              <button type="button" onClick={() => setActionNotice(null)} className="shrink-0 font-semibold text-muted-foreground underline underline-offset-2">Dismiss</button>
            </div>
          )}
        </div>
      )}

      {/* ===================== MODALS ===================== */}

      {showMilestoneModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-lg border border-border bg-card p-5 shadow-xl">
            <h3 className="mb-4 text-base font-semibold text-foreground">Add project milestone</h3>
            <form onSubmit={handleCreateMilestone} className="space-y-4 text-sm">
              <div>
                <label htmlFor="milestone-title" className="mb-1 block font-medium">Title *</label>
                <input id="milestone-title" required value={milestoneTitle} onChange={(event) => setMilestoneTitle(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground" />
              </div>
              <div>
                <label htmlFor="milestone-description" className="mb-1 block font-medium">Description</label>
                <textarea id="milestone-description" rows={3} value={milestoneDesc} onChange={(event) => setMilestoneDesc(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="milestone-phase" className="mb-1 block font-medium">Research phase</label>
                  <select id="milestone-phase" value={milestonePhase} onChange={(event) => setMilestonePhase(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground">
                    {LIFECYCLE_PHASES.map((phase) => <option key={phase} value={phase}>{phase.replace(/_/g, " ")}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="milestone-deadline" className="mb-1 block font-medium">Target date</label>
                  <input id="milestone-deadline" type="date" value={milestoneDeadline} onChange={(event) => setMilestoneDeadline(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-foreground" />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <button type="button" onClick={() => setShowMilestoneModal(false)} className="rounded-md border border-border px-3 py-2 font-medium text-foreground">Cancel</button>
                <button type="submit" disabled={!milestoneTitle.trim()} className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50">Save milestone</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Modal */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-md max-w-lg w-full p-5 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Add Research Task
            </h3>
            <form onSubmit={handleCreateTask} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Conduct double data-entry check for cohort baseline"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Description / SOP Instructions</label>
                <textarea
                  rows={3}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Status</label>
                  <select
                    value={taskStatus}
                    onChange={(e) => setTaskStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  >
                    <option value="TODO">To Do</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="IN_REVIEW">In Review</option>
                    <option value="BLOCKED">Blocked</option>
                    <option value="COMPLETED">Done</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent (Ethics / Blocker)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Phase</label>
                  <select
                    value={taskPhase}
                    onChange={(e) => setTaskPhase(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  >
                    {LIFECYCLE_PHASES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Assignee</label>
                  <select
                    value={taskAssignee}
                    onChange={(e) => setTaskAssignee(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  >
                    <option value="">Unassigned</option>
                    {project.members?.map((m: any) => (
                      <option key={m.userId} value={m.userId}>
                        {m.user.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Target Due Date</label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTaskModal(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 dark:border-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold"
                >
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-md max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Invite Collaborator to Workspace
            </h3>
            <form onSubmit={handleInviteMember} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="co-investigator@institution.org"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Research Role *</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                >
                  <option value="PRINCIPAL_INVESTIGATOR">Co-Principal Investigator (Full Clearance)</option>
                  <option value="RESEARCHER">Co-Investigator / Researcher</option>
                  <option value="DATA_ANALYST">Biostatistician / Data Analyst (PHI Clearance)</option>
                  <option value="RESEARCH_ASSISTANT">Research Assistant / Coordinator</option>
                  <option value="ADVISOR_VIEWER">Academic Advisor / Reviewer (Read Only)</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Personal Invitation Message</label>
                <textarea
                  rows={2}
                  placeholder="Please join our study workspace to review the protocol and analysis plan..."
                  value={inviteMessage}
                  onChange={(e) => setInviteMessage(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 dark:border-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Decision Modal */}
      {showDecisionModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-md max-w-lg w-full p-5 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Log Methodological Decision
            </h3>
            <form onSubmit={handleCreateDecision} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Decision Statement *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Switched primary outcome analysis from ANCOVA to linear mixed models due to repeated measurements"
                  value={decisionText}
                  onChange={(e) => setDecisionText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Scientific Rationale / Literature Citation</label>
                <textarea
                  rows={3}
                  placeholder="Document reason, statistical justification, or committee recommendation..."
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Related Protocol Document / Ref</label>
                <input
                  type="text"
                  placeholder="e.g. Protocol Amendment v2.1 Section 4.2"
                  value={decisionRelatedDoc}
                  onChange={(e) => setDecisionRelatedDoc(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDecisionModal(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 dark:border-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold"
                >
                  Record Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Note Modal */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-md max-w-lg w-full p-5 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Create Research Note
            </h3>
            <form onSubmit={handleCreateNote} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Note Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Meeting Minutes with Biostatistician"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Category</label>
                <select
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                >
                  <option value="Protocol Decisions">Protocol Decisions</option>
                  <option value="Meeting Notes">Meeting Notes</option>
                  <option value="Literature Notes">Literature Notes</option>
                  <option value="Lab & Field Journal">Lab & Field Journal</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Content (Markdown supported) *</label>
                <textarea
                  rows={6}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-background font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNoteModal(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 dark:border-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold"
                >
                  Save Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Discussion Modal */}
      {showDiscussionModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-md max-w-lg w-full p-5 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Start Methodological Discussion
            </h3>
            <form onSubmit={handleCreateDiscussion} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Topic / Question *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Handling missing data in follow-up survey: Multiple Imputation vs Complete Case?"
                  value={discTitle}
                  onChange={(e) => setDiscTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Category</label>
                <input
                  type="text"
                  placeholder="e.g. Statistical Analysis, Sampling, Protocol"
                  value={discCategory}
                  onChange={(e) => setDiscCategory(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Details & Context *</label>
                <textarea
                  rows={4}
                  required
                  value={discContent}
                  onChange={(e) => setDiscContent(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDiscussionModal(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 dark:border-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold"
                >
                  Post Thread
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Connect Study Modal */}
      {showStudyModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-md max-w-lg w-full p-5 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Connect Tinat Study
            </h3>
            <form onSubmit={handleLinkStudy} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Select Study Owned by You *</label>
                {availableStudies.length === 0 ? (
                  <p className="p-3 rounded-md bg-slate-50 dark:bg-slate-800 text-muted-foreground">
                    No available studies found. You can create a new data-collection study in the Study Manager.
                  </p>
                ) : (
                  <select
                    required
                    value={selectedStudyToLink}
                    onChange={(e) => setSelectedStudyToLink(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  >
                    <option value="">Choose a study to connect...</option>
                    {availableStudies.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.status} • {s._count?.responses || 0} responses)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-medium mb-1">Purpose / Notes for Team</label>
                <input
                  type="text"
                  placeholder="e.g. Primary questionnaire for Phase 2 urban clinics"
                  value={studyLinkNotes}
                  onChange={(e) => setStudyLinkNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowStudyModal(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 dark:border-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedStudyToLink}
                  className="px-5 py-2 rounded-md bg-primary disabled:opacity-50 text-primary-foreground font-semibold"
                >
                  Connect Study
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

            {/* MODAL: UPLOAD FILE */}
      {showFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
              <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                <Upload className="w-4 h-4 text-primary" />
                Upload Project File
              </h3>
              <button
                type="button"
                onClick={() => setShowFileModal(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadFileSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1 text-foreground">Select Local File *</label>
                <input
                  type="file"
                  onChange={handleLocalFileSelect}
                  className="w-full text-xs text-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
                />
              </div>

              <div>
                <label className="block font-medium mb-1 text-foreground">File Name *</label>
                <input
                  type="text"
                  required
                  value={uploadFileName}
                  onChange={(e) => setUploadFileName(e.target.value)}
                  placeholder="e.g. Clinical_Study_Protocol_v2.pdf"
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs text-foreground outline-none focus:border-primary/50"
                />
              </div>

              <div>
                <label className="block font-medium mb-1 text-foreground">Destination Folder *</label>
                <select
                  value={uploadFileFolder}
                  onChange={(e) => setUploadFileFolder(e.target.value)}
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs text-foreground outline-none focus:border-primary/50"
                >
                  <option value="PROTOCOL">Protocols & SOPs</option>
                  <option value="ETHICS">Ethics & IRB Documents</option>
                  <option value="LITERATURE">Literature & References</option>
                  <option value="DATA">Raw Data (Sensitive)</option>
                  <option value="ANALYSIS">Statistical Analysis</option>
                  <option value="MANUSCRIPT">Manuscript Drafts</option>
                </select>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={uploadFileSensitive}
                    onChange={(e) => setUploadFileSensitive(e.target.checked)}
                    className="rounded border-input text-primary focus:ring-primary"
                  />
                  <span>Sensitive Health Data (PHI / Microdata)</span>
                </label>
                <p className="text-[11px] text-muted-foreground mt-1 ml-5">
                  Restricts download access to verified team members with data clearance.
                </p>
              </div>

              <div>
                <label className="block font-medium mb-1 text-foreground">Notes / Description (Optional)</label>
                <textarea
                  value={uploadFileNotes}
                  onChange={(e) => setUploadFileNotes(e.target.value)}
                  rows={2}
                  placeholder="Version notes, methodology changes, or instructions..."
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs text-foreground outline-none focus:border-primary/50"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowFileModal(false)}
                  className="px-3.5 py-1.5 rounded-md border border-border text-foreground hover:bg-muted font-medium text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingFile || !uploadFileName.trim() || !uploadFileUrl}
                  className="px-4 py-1.5 rounded-md bg-primary text-primary-foreground font-semibold text-xs hover:bg-primary/90 disabled:opacity-50"
                >
                  {isUploadingFile ? "Uploading..." : "Upload File"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Output Modal */}
      {showOutputModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-md max-w-lg w-full p-5 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Add Deliverable / Manuscript
            </h3>
            <form onSubmit={handleCreateOutput} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">Deliverable Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Primary Clinical Outcomes Manuscript"
                  value={outputTitle}
                  onChange={(e) => setOutputTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Type</label>
                  <select
                    value={outputType}
                    onChange={(e) => setOutputType(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  >
                    <option value="RESEARCH_PAPER">Research Paper</option>
                    <option value="CONFERENCE_ABSTRACT">Conference Abstract</option>
                    <option value="POSTER">Scientific Poster</option>
                    <option value="DATASET">Public Dataset</option>
                    <option value="REPORT">Policy Brief / Report</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Target Journal / Conference</label>
                  <input
                    type="text"
                    placeholder="e.g. The Lancet Global Health"
                    value={outputJournal}
                    onChange={(e) => setOutputJournal(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Target Submission Deadline</label>
                <input
                  type="date"
                  value={outputDeadline}
                  onChange={(e) => setOutputDeadline(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-input bg-background text-foreground text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowOutputModal(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 dark:border-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-primary text-primary-foreground font-semibold"
                >
                  Register Deliverable
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
