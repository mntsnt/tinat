"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import Link from "next/link";
import { Loader2, MessageSquare, Reply, Send } from "lucide-react";
import { Card, CardContent } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";

export type DiscussionCommentUser = {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
};

export type DiscussionComment = {
  id: string;
  text: string;
  createdAt: string;
  user: DiscussionCommentUser;
  replies: Array<{
    id: string;
    text: string;
    createdAt: string;
    user: DiscussionCommentUser;
  }>;
};

interface StudyDiscussionClientProps {
  studyId: string;
  initialComments: DiscussionComment[];
  initialTotalCount: number;
}

function formatCommentDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function RoleBadge({ role }: { role: string }) {
  if (role === "RESEARCHER") {
    return (
      <span className="rounded-sm border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
        Researcher
      </span>
    );
  }
  return (
    <span className="rounded-sm border border-teal-500/20 bg-teal-500/10 px-2 py-0.5 text-[11px] font-semibold text-teal-600 dark:text-teal-400">
      Participant
    </span>
  );
}

export function StudyDiscussionClient({
  studyId,
  initialComments,
  initialTotalCount,
}: StudyDiscussionClientProps) {
  const [comments, setComments] = useState<DiscussionComment[]>(initialComments);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [newNoteDraft, setNewNoteDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function postComment(text: string, parentId: string | null) {
    const trimmed = text.trim();
    if (!trimmed || submitting) return false;

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/studies/${studyId}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, parentId }),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            comment?: {
              id: string;
              text: string;
              createdAt: string;
              user: DiscussionCommentUser;
            };
            error?: string;
          }
        | null;
      if (!response.ok || !payload?.comment) {
        throw new Error(payload?.error || "Could not post comment.");
      }

      const created = payload.comment;
      if (parentId) {
        setComments((prev) =>
          prev.map((item) =>
            item.id === parentId
              ? { ...item, replies: [...item.replies, created] }
              : item
          )
        );
        setReplyingToId(null);
        setReplyDraft("");
      } else {
        setComments((prev) => [{ ...created, replies: [] }, ...prev]);
        setNewNoteDraft("");
      }
      setTotalCount((prev) => prev + 1);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post comment.");
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="mb-6 mt-12 flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Discussion ({totalCount})
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Community inquiry and researcher responses regarding this protocol.
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-6 pt-6">
          {/* Post a new researcher note */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void postComment(newNoteDraft, null);
            }}
            className="space-y-2 rounded-md border border-border bg-muted/20 p-3.5"
          >
            <label
              htmlFor="researcher-note-input"
              className="flex items-center gap-1.5 text-xs font-medium text-foreground"
            >
              <MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Post an update or clarification
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <textarea
                id="researcher-note-input"
                value={newNoteDraft}
                onChange={(event) => setNewNoteDraft(event.target.value)}
                maxLength={1000}
                rows={2}
                placeholder="Share a note or answer common questions for participants..."
                className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <Button
                type="submit"
                size="sm"
                disabled={submitting || !newNoteDraft.trim()}
                className="h-9 shrink-0 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
              >
                {submitting && !replyingToId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Post
              </Button>
            </div>
          </form>

          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          {comments.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No comments from participants yet.
            </p>
          ) : (
            comments.map((comment) => {
              const isReplying = replyingToId === comment.id;
              return (
                <div key={comment.id} className="space-y-3">
                  <div className="flex gap-4">
                    <Link
                      href={`/profile/${comment.user.id}`}
                      title={`View ${comment.user.name}'s profile`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 transition-opacity hover:opacity-85"
                    >
                      {comment.user.avatarUrl ? (
                        <img
                          src={comment.user.avatarUrl}
                          alt={comment.user.name}
                          className="h-full w-full rounded-full object-cover"
                        />
                      ) : (
                        <span className="font-semibold text-primary">
                          {comment.user.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </Link>
                    <div className="flex-1 rounded-md rounded-tl-none border border-border bg-muted/30 p-4">
                      <div className="mb-2 flex items-baseline justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/profile/${comment.user.id}`}
                            title={`View ${comment.user.name}'s profile`}
                            className="text-sm font-semibold transition-colors hover:text-emerald-600 hover:underline"
                          >
                            {comment.user.name}
                          </Link>
                          <RoleBadge role={comment.user.role} />
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatCommentDate(comment.createdAt)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-sm text-foreground/90">
                        {comment.text}
                      </p>
                      <div className="mt-2.5 flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (isReplying) {
                              setReplyingToId(null);
                              setReplyDraft("");
                            } else {
                              setReplyingToId(comment.id);
                              setReplyDraft("");
                              setError(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <Reply className="h-3.5 w-3.5" />
                          {isReplying ? "Cancel reply" : "Reply"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Nested Threaded Replies */}
                  {comment.replies.length > 0 && (
                    <div className="space-y-3 pl-10 sm:pl-14">
                      {comment.replies.map((reply) => (
                        <div key={reply.id} className="flex gap-3">
                          <Link
                            href={`/profile/${reply.user.id}`}
                            title={`View ${reply.user.name}'s profile`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 text-xs font-semibold text-primary transition-opacity hover:opacity-85"
                          >
                            {reply.user.avatarUrl ? (
                              <img
                                src={reply.user.avatarUrl}
                                alt={reply.user.name}
                                className="h-full w-full rounded-full object-cover"
                              />
                            ) : (
                              reply.user.name.charAt(0).toUpperCase()
                            )}
                          </Link>
                          <div className="flex-1 rounded-md rounded-tl-none border border-border bg-card p-3.5 shadow-xs">
                            <div className="mb-1.5 flex items-baseline justify-between gap-3">
                              <div className="flex items-center gap-1.5">
                                <Link
                                  href={`/profile/${reply.user.id}`}
                                  title={`View ${reply.user.name}'s profile`}
                                  className="text-xs font-semibold text-foreground transition-colors hover:text-emerald-600 hover:underline"
                                >
                                  {reply.user.name}
                                </Link>
                                <RoleBadge role={reply.user.role} />
                              </div>
                              <span className="text-[11px] text-muted-foreground">
                                {formatCommentDate(reply.createdAt)}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                              {reply.text}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Inline Reply Composer */}
                  {isReplying && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void postComment(replyDraft, comment.id);
                      }}
                      className="space-y-2 pl-10 sm:pl-14"
                    >
                      <div className="flex flex-col gap-2 rounded-md border border-emerald-500/30 bg-background p-3 sm:flex-row sm:items-end">
                        <textarea
                          value={replyDraft}
                          onChange={(event) => setReplyDraft(event.target.value)}
                          maxLength={1000}
                          rows={2}
                          autoFocus
                          placeholder={`Reply to ${comment.user.name}...`}
                          aria-label={`Reply to ${comment.user.name}`}
                          className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setReplyingToId(null);
                              setReplyDraft("");
                            }}
                            className="h-9 text-xs"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={submitting || !replyDraft.trim()}
                            className="h-9 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                          >
                            {submitting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            Send Reply
                          </Button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </>
  );
}
