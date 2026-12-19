"use client";

import { useEffect, useState, use, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "../../../components/ui/Button";
import {
  FolderKanban,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Building,
  ArrowRight,
} from "lucide-react";

export default function ProjectInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();

  const [invitation, setInvitation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [actionDone, setActionDone] = useState<"ACCEPTED" | "DECLINED" | null>(null);

  const fetchInvite = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/invite/${token}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invitation not found or expired");
      }
      setInvitation(data.invitation);
    } catch (err: any) {
      setError(err.message || "Failed to load invitation");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchInvite();
  }, [fetchInvite]);

  async function handleAction(action: "ACCEPT" | "DECLINE") {
    setActing(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/invite/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 401) {
          router.push(`/login?redirect=/projects/invite/${token}`);
          return;
        }
        throw new Error(data.error || "Failed to process invitation");
      }

      setActionDone(action === "ACCEPT" ? "ACCEPTED" : "DECLINED");
      if (action === "ACCEPT") {
        setTimeout(() => {
          router.push(`/projects/${data.projectId}`);
        }, 1200);
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
      setActing(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Loading Collaboration Invitation...
          </p>
        </div>
      </div>
    );
  }

  if (error || !invitation) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full p-6 rounded-md border border-destructive/30 bg-card text-center shadow-sm">
          <AlertCircle className="w-10 h-10 text-destructive mx-auto mb-3" />
          <h2 className="text-lg font-bold text-foreground">Invitation Unavailable</h2>
          <p className="text-xs text-muted-foreground mt-1">
            {error || "This invitation link is invalid or has expired."}
          </p>
          <ButtonLink href="/projects" size="sm" className="mt-6 text-xs">
            Go to Projects
          </ButtonLink>
        </div>
      </div>
    );
  }

  const { project, inviter } = invitation;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-xl w-full rounded-md border border-border bg-card p-6 shadow-sm">
        {actionDone === "ACCEPTED" ? (
          <div className="text-center py-6">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400 mx-auto mb-3" />
            <h2 className="text-xl font-bold text-foreground">Invitation Accepted!</h2>
            <p className="text-xs text-muted-foreground mt-1">Redirecting you to the research workspace...</p>
          </div>
        ) : actionDone === "DECLINED" ? (
          <div className="text-center py-6">
            <XCircle className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <h2 className="text-xl font-bold text-foreground">Invitation Declined</h2>
            <p className="text-xs text-muted-foreground mt-1">You have declined this project collaboration request.</p>
            <ButtonLink href="/projects" variant="outline" size="sm" className="mt-4 text-xs">
              Back to Projects
            </ButtonLink>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-xs mb-2 uppercase tracking-wider">
              <FolderKanban className="w-4 h-4" />
              Research Collaboration Request
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
              {project.title}
            </h1>

            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                {project.studyDesign}
              </span>
              {project.institution && (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Building className="w-3.5 h-3.5" />
                  {project.institution}
                </span>
              )}
            </div>

            {project.description && (
              <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
                {project.description}
              </p>
            )}

            {/* Invitation Details Card */}
            <div className="mt-6 p-4 rounded-sm bg-muted/40 border border-border space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Invited By:</span>
                <span className="font-semibold text-foreground text-right">
                  {inviter.name} ({inviter.email})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Offered Role:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {invitation.role.replace(/_/g, " ")}
                </span>
              </div>
              {invitation.message && (
                <div className="pt-2 border-t border-border">
                  <span className="text-muted-foreground font-medium">Personal Note:</span>
                  <p className="mt-0.5 text-foreground/90 italic">
                    &ldquo;{invitation.message}&rdquo;
                  </p>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="mt-6 pt-5 border-t border-border flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={acting}
                onClick={() => handleAction("DECLINE")}
                className="text-xs"
              >
                Decline
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={acting}
                onClick={() => handleAction("ACCEPT")}
                className="gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-xs font-semibold"
              >
                {acting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    Joining...
                  </>
                ) : (
                  <>
                    Accept & Open Workspace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
