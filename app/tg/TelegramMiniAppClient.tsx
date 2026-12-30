"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Script from "next/script";
import { AlertCircle, ExternalLink, Loader2 } from "lucide-react";

type TelegramWebAppApi = {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppApi;
    };
  }
}

export function TelegramMiniAppClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");

  const [status, setStatus] = useState<"loading" | "unlinked" | "outside" | "error">("loading");
  const [message, setMessage] = useState("Signing you into Tinat...");
  const attemptedRef = useRef(false);

  const authenticate = useCallback(async () => {
    if (attemptedRef.current) return;
    const webApp = typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;
    const initData = webApp?.initData?.trim() || "";

    if (webApp) {
      webApp.ready?.();
      webApp.expand?.();
    }

    if (!initData) {
      setStatus("outside");
      setMessage("Open this page from your Tinat Telegram bot to continue.");
      return;
    }

    attemptedRef.current = true;
    setStatus("loading");
    setMessage("Signing you into Tinat...");
    try {
      const res = await fetch("/api/telegram/webapp-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ initData, next: nextParam }),
      });

      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; linked?: boolean; redirectTo?: string; error?: string }
        | null;

      if (res.ok && data?.ok && data.redirectTo) {
        router.replace(data.redirectTo);
        return;
      }

      if (data?.linked === false) {
        setStatus("unlinked");
        setMessage(
          data.error ||
            "Your Telegram account is not linked to Tinat yet. Connect it in Settings → Apps."
        );
        return;
      }

      setStatus("error");
      setMessage(data?.error || "Could not verify your Telegram session.");
    } catch {
      setStatus("error");
      setMessage("Network error while signing in. Please try again.");
    }
  }, [nextParam, router]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.Telegram?.WebApp) {
      void authenticate();
    }
  }, [authenticate]);

  useEffect(() => {
    // Give slow mobile connections time to load telegram-web-app.js before showing the browser fallback
    const timer = window.setTimeout(() => {
      if (!attemptedRef.current && status === "loading") {
        void authenticate();
      }
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [authenticate, status]);

  return (
    <>
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="afterInteractive"
        onLoad={() => {
          attemptedRef.current = false;
          void authenticate();
        }}
      />

      <main className="flex min-h-dvh items-center justify-center bg-background p-5 text-foreground">
        <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 text-center shadow-sm">
          {status === "loading" ? (
            <>
              <Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-emerald-600 dark:text-emerald-400" />
              <h1 className="text-base font-semibold text-foreground">Opening Tinat</h1>
              <p className="mt-1.5 text-xs text-muted-foreground">{message}</p>
            </>
          ) : (
            <>
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-muted text-foreground">
                <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
              <h1 className="text-base font-semibold text-foreground">
                {status === "unlinked"
                  ? "Connect Your Account"
                  : status === "outside"
                    ? "Open from Telegram"
                    : "Sign-in Issue"}
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{message}</p>

              <div className="mt-5 flex flex-col gap-2">
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  Open Tinat Web <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/participant/studies"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-border px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Browse Studies
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
