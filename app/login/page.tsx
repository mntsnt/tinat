"use client";

import { FormEvent, use, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck, Globe } from "lucide-react";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { GoogleAuthButton } from "../components/GoogleAuthButton";
import { TinatLogo } from "../components/ui/TinatLogo";
import { ThemeToggle } from "../components/ThemeToggle";
import { getSafeInternalRedirectPath } from "@/lib/safeRedirect";

const GOOGLE_AUTH_ERRORS: Record<string, string> = {
  authorization_denied: "Google sign-in was cancelled. You can try again or use your email and password.",
  configuration_error: "Google sign-in is not configured yet. Please use your email and password.",
  google_sign_in_failed: "Google sign-in could not be completed. Please try again.",
  internal_error: "Something went wrong while signing in with Google. Please try again.",
  invalid_state: "Your sign-in session expired or could not be verified. Please try again.",
  profile_fetch_failed: "We could not retrieve your Google profile. Please try again.",
  token_exchange_failed: "Google could not complete sign-in. Please try again.",
  unverified_email: "Google requires a verified email address to sign in.",
  SessionExpired: "Your session expired. Please sign in again.",
};

type LoginResponse = {
  message?: string;
  error?: string;
  isVerified?: boolean;
  email?: string;
  user?: {
    id: string;
    name: string;
    email: string;
    role: "PARTICIPANT" | "RESEARCHER" | "ADMIN";
  };
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; redirect?: string | string[] }>;
}) {
  const router = useRouter();
  const { error: googleErrorCode, redirect: redirectParam } = use(searchParams);
  const redirectTarget = getSafeInternalRedirectPath(redirectParam);
  const registrationHref = redirectTarget
    ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
    : "/register";
  const verificationHref = (emailAddress: string) => {
    const params = new URLSearchParams({ email: emailAddress });
    if (redirectTarget) params.set("redirect", redirectTarget);
    return `/verify-email?${params.toString()}`;
  };

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const googleError = googleErrorCode
    ? GOOGLE_AUTH_ERRORS[googleErrorCode] ||
      "Google sign-in could not be completed. Please try again."
    : "";
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendingCode, setResendingCode] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setUnverifiedEmail(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = (await response.json()) as LoginResponse;

      if (!response.ok) {
        if (data.isVerified === false) {
          setUnverifiedEmail(data.email || email);
          setError(data.error || "Please verify your email before accessing the platform.");
          return;
        }
        setError(data.error || "Login failed.");
        return;
      }

      if (!data.user) {
        setError("Login succeeded, but user information is missing.");
        return;
      }

      let destination = "/participant";
      if (data.user.role === "ADMIN") {
        destination = "/admin";
      } else if (data.user.role === "RESEARCHER") {
        destination = "/researcher";
      }

      router.replace(redirectTarget || destination);
    } catch (error) {
      console.error("Login error:", error);
      setError("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-[100dvh] grid lg:grid-cols-12 bg-background selection:bg-emerald-500/20">
      {/* Left Brand Showcase Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 relative overflow-hidden flex-col justify-between bg-[#06140e] text-white p-10 xl:p-12 border-r border-emerald-500/15">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0e241b] via-[#06140e] to-[#020a06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -bottom-24 h-72 w-72 rounded-full bg-teal-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(#34d399_1px,transparent_1px)] [background-size:20px_20px]"
        />

        {/* Brand Mark */}
        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-md"
          >
            <div className="h-8 w-8 rounded-sm bg-white/95 flex items-center justify-center shadow-xs">
              <TinatLogo size={20} variant="color" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">Tinat</span>
          </Link>
        </div>

        {/* Core Message */}
        <div className="relative z-10 space-y-6 max-w-sm">
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-400">
              Health Research Infrastructure
            </p>
            <h2 className="text-3xl font-bold tracking-tight leading-[1.15] text-white">
              Reliable health data, built for Ethiopia.
            </h2>
            <p className="text-sm text-emerald-100/70 leading-relaxed">
              Sign in to manage clinical and public health studies, participate in verified research, or coordinate field collection.
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-emerald-500/15 text-xs text-emerald-100/75">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Ethiopian Proclamation 1321/2024 aligned data privacy</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Coded study submissions &amp; audit-tracked approvals</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Unified workspace for researchers, participants &amp; enumerators</span>
            </div>
          </div>
        </div>

        {/* Minimal Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-emerald-200/50">
          <span>&copy; {new Date().getFullYear()} Tinat</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-emerald-200 transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-emerald-200 transition-colors">
              Terms
            </Link>
          </div>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <section className="lg:col-span-7 xl:col-span-7 flex flex-col justify-between px-5 py-5 sm:px-8 sm:py-6">
        {/* Top Utility Header */}
        <header className="w-full max-w-2xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="lg:hidden inline-flex items-center gap-2 hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
          >
            <TinatLogo size={24} showText variant="color" />
          </Link>
          <Link
            href="/"
            className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to home
          </Link>

          <ThemeToggle />
        </header>

        {/* Focused Sign-In Container */}
        <div className="w-full max-w-[380px] mx-auto my-auto py-8 sm:py-10 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Welcome back
            </h1>
            <p className="text-sm text-muted-foreground">
              Sign in with your Tinat account to continue.
            </p>
          </div>

          {googleError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-xs sm:text-sm font-medium text-destructive"
            >
              {googleError}
            </div>
          )}

          <GoogleAuthButton label="Continue with Google" redirect={redirectTarget || undefined} />

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
              or with email
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="h-10"
              required
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="text-sm font-medium text-foreground"
                >
                  Password
                </label>
                <a
                  href="mailto:contact.tinatapp@gmail.com?subject=Password%20reset%20assistance"
                  className="text-xs font-medium text-muted-foreground hover:text-primary transition-colors"
                >
                  Forgot password?
                </a>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background pl-3 pr-10 py-1.5 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md text-xs sm:text-sm text-destructive font-medium">
                {error}
              </div>
            )}

            {unverifiedEmail && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-md text-xs sm:text-sm space-y-2">
                <p className="text-amber-700 dark:text-amber-400 font-medium">
                  Your account requires email verification before access is granted.
                </p>
                {resendStatus && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    {resendStatus}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                    onClick={() => router.push(verificationHref(unverifiedEmail))}
                  >
                    Enter Code
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="flex-1 text-xs"
                    disabled={resendingCode}
                    onClick={async () => {
                      setResendingCode(true);
                      setResendStatus(null);
                      try {
                        const res = await fetch("/api/auth/resend-verification", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ email: unverifiedEmail }),
                        });
                        const data = await res.json();
                        if (res.ok) {
                          setResendStatus("New verification code sent to your email!");
                        } else {
                          setResendStatus(data.error || "Failed to resend code.");
                        }
                      } catch {
                        setResendStatus("We couldn’t reach Tinat just now. Check your connection and try again.");
                      } finally {
                        setResendingCode(false);
                      }
                    }}
                  >
                    {resendingCode ? "Sending..." : "Resend Code"}
                  </Button>
                </div>
              </div>
            )}

            <Button
              type="submit"
              className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm shadow-emerald-600/15"
              isLoading={loading}
            >
              Sign In
            </Button>
          </form>

          <div className="space-y-2 pt-1 text-center">
            <p className="text-sm text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link
                href={registrationHref}
                className="font-semibold text-primary hover:underline transition-colors"
              >
                Create one
              </Link>
            </p>
            <p className="text-[11px] text-muted-foreground/80">
              Need password help?{" "}
              <a
                href="mailto:contact.tinatapp@gmail.com?subject=Password%20reset%20assistance"
                className="font-medium text-muted-foreground hover:text-foreground underline underline-offset-2"
              >
                Contact support
              </a>{" "}
              for manual reset assistance.
            </p>
          </div>
        </div>

        {/* Bottom mobile legal row */}
        <footer className="lg:hidden w-full max-w-[380px] mx-auto flex items-center justify-between text-[11px] text-muted-foreground pt-4">
          <span>&copy; {new Date().getFullYear()} Tinat</span>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
          </div>
        </footer>
        <div className="hidden lg:block" aria-hidden="true" />
      </section>
    </main>
  );
}
