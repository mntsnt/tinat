"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Heart,
  Loader2,
  MessageSquare,
  Send,
  X,
} from "lucide-react";
import { useToast } from "@/app/components/ui/Toast";
import { Button } from "@/app/components/ui/Button";
import { toggleBookmark } from "@/app/participant/studies/actions";

type CommentUser = {
  name: string;
  avatarUrl: string | null;
  role: string;
};

type StudyCommentItem = {
  id: string;
  text: string;
  createdAt: string;
  parentId: string | null;
  user: CommentUser;
  replies?: StudyCommentItem[];
};

interface StudyCardActionsProps {
  studyId: string;
  studyTitle: string;
  initialLiked: boolean;
  initialLikeCount: number;
  initialCommentCount: number;
  initialSaved?: boolean;
  showSaveButton?: boolean;
  collectorAction?: ReactNode;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function StudyCardActions({
  studyId,
  studyTitle,
  initialLiked,
  initialLikeCount,
  initialCommentCount,
  initialSaved = false,
  showSaveButton = false,
  collectorAction,
}: StudyCardActionsProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [saved, setSaved] = useState(initialSaved);
  const [saving, startSaveTransition] = useTransition();

  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [liking, setLiking] = useState(false);

  const [commentCount, setCommentCount] = useState(initialCommentCount);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<StudyCommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!commentsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCommentsOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [commentsOpen]);

  async function loadComments() {
    setLoadingComments(true);
    setCommentsError(null);
    try {
      const response = await fetch(`/api/studies/${studyId}/comment`);
      const payload = (await response.json().catch(() => null)) as
        | { comments?: StudyCommentItem[]; error?: string }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error || "Could not load comments.");
      }
      setComments(payload?.comments ?? []);
    } catch (error) {
      setCommentsError(
        error instanceof Error ? error.message : "Could not load comments."
      );
    } finally {
      setLoadingComments(false);
    }
  }

  function handleOpenComments() {
    setCommentsOpen(true);
    void loadComments();
  }

  async function handleToggleLike() {
    if (liking) return;
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiking(true);
    setLiked(!prevLiked);
    setLikeCount(Math.max(0, prevCount + (prevLiked ? -1 : 1)));

    try {
      const response = await fetch(`/api/studies/${studyId}/like`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as
        | { liked?: boolean; error?: string }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error || "Could not update like.");
      }
      const serverLiked = Boolean(payload?.liked);
      setLiked(serverLiked);
      setLikeCount(Math.max(0, prevCount + (serverLiked === prevLiked ? 0 : serverLiked ? 1 : -1)));
    } catch (error) {
      setLiked(prevLiked);
      setLikeCount(prevCount);
      toastError(
        "Unable to update like",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setLiking(false);
    }
  }

  function handleToggleSave() {
    if (saving) return;
    const prevSaved = saved;
    setSaved(!prevSaved);
    startSaveTransition(async () => {
      try {
        await toggleBookmark(studyId);
        toastSuccess(
          prevSaved ? "Removed from saved" : "Study saved",
          prevSaved ? "Removed from your Saved Studies." : "Find it anytime in Saved Studies."
        );
      } catch (error) {
        setSaved(prevSaved);
        toastError(
          "Could not update saved study",
          error instanceof Error ? error.message : "Please try again."
        );
      }
    });
  }

  async function handleCopyLink() {
    const shareUrl = `${window.location.origin}/participant/studies/${studyId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const input = document.createElement("textarea");
      input.value = shareUrl;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
    }
    setCopied(true);
    toastSuccess("Study link copied", "Share it with eligible participants.");
    window.setTimeout(() => setCopied(false), 1800);
  }

  async function handleSubmitComment(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setCommentsError(null);
    try {
      const response = await fetch(`/api/studies/${studyId}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          parentId: replyTo?.id ?? null,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { comment?: StudyCommentItem; error?: string }
        | null;
      if (!response.ok || !payload?.comment) {
        throw new Error(payload?.error || "Could not post comment.");
      }

      const newComment = payload.comment;
      if (replyTo) {
        setComments((prev) =>
          prev.map((item) =>
            item.id === replyTo.id
              ? { ...item, replies: [...(item.replies ?? []), newComment] }
              : item
          )
        );
      } else {
        setComments((prev) => [{ ...newComment, replies: [] }, ...prev]);
      }
      setCommentCount((prev) => prev + 1);
      setDraft("");
      setReplyTo(null);
    } catch (error) {
      setCommentsError(
        error instanceof Error ? error.message : "Could not post comment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="flex w-full items-center justify-between gap-1 border-t border-border/70 pt-2.5">
        <button
          type="button"
          onClick={handleToggleLike}
          disabled={liking}
          aria-pressed={liked}
          aria-label={liked ? "Unlike study" : "Like study"}
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-60 ${
            liked
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />
          <span className="tabular-nums">{likeCount}</span>
        </button>

        <button
          type="button"
          onClick={handleOpenComments}
          aria-label="Open study comments"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span className="tabular-nums">{commentCount}</span>
        </button>

        {collectorAction}

        {showSaveButton && (
          <button
            type="button"
            onClick={handleToggleSave}
            disabled={saving}
            aria-pressed={saved}
            aria-label={saved ? "Remove saved study" : "Save study"}
            title={saved ? "Saved — click to remove" : "Save study"}
            className={`inline-flex items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-60 ${
              saved
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {saved ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={handleCopyLink}
          aria-label="Copy study link"
          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors hover:bg-muted ${
            copied
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {commentsOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`comments-title-${studyId}`}
            onClick={() => setCommentsOpen(false)}
          >
          <div
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <h3
                  id={`comments-title-${studyId}`}
                  className="text-sm font-semibold text-foreground"
                >
                  Comments ({commentCount})
                </h3>
                <p className="truncate text-xs text-muted-foreground">{studyTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                aria-label="Close comments"
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {loadingComments ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading comments...</span>
                </div>
              ) : comments.length === 0 ? (
                <div className="py-8 text-center">
                  <MessageSquare className="mx-auto mb-2 h-6 w-6 text-muted-foreground/60" />
                  <p className="text-xs font-medium text-foreground">No comments yet</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Ask a question or share feedback about this study.
                  </p>
                </div>
              ) : (
                comments.map((comment) => (
                  <div key={comment.id} className="space-y-2">
                    <div className="rounded-md border border-border/70 bg-muted/30 p-3">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
                            {getInitials(comment.user.name)}
                          </span>
                          <span className="truncate text-xs font-semibold text-foreground">
                            {comment.user.name}
                          </span>
                          {comment.user.role === "RESEARCHER" && (
                            <span className="shrink-0 rounded-sm bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              Researcher
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {formatRelativeDate(comment.createdAt)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                        {comment.text}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setReplyTo({ id: comment.id, name: comment.user.name })
                        }
                        className="mt-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        Reply
                      </button>
                    </div>

                    {comment.replies && comment.replies.length > 0 && (
                      <div className="ml-5 space-y-2 border-l border-border pl-3">
                        {comment.replies.map((reply) => (
                          <div
                            key={reply.id}
                            className="rounded-md bg-muted/20 p-2.5"
                          >
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate text-xs font-semibold text-foreground">
                                  {reply.user.name}
                                </span>
                                {reply.user.role === "RESEARCHER" && (
                                  <span className="shrink-0 rounded-sm bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                    Researcher
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                {formatRelativeDate(reply.createdAt)}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                              {reply.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}

              {commentsError && (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {commentsError}
                </p>
              )}
            </div>

            <form
              onSubmit={handleSubmitComment}
              className="border-t border-border bg-card p-3 space-y-2"
            >
              {replyTo && (
                <div className="flex items-center justify-between rounded-sm bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
                  <span>
                    Replying to <strong className="text-foreground">{replyTo.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="hover:text-foreground"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={1000}
                  rows={2}
                  placeholder="Write a comment..."
                  aria-label="Write a comment"
                  className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting || !draft.trim()}
                  className="h-9 shrink-0 gap-1.5"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Post
                </Button>
              </div>
              <div className="flex justify-end text-[11px] text-muted-foreground">
                {draft.length}/1000
              </div>
            </form>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
