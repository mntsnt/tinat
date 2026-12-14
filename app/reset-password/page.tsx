"use client";

import { FormEvent, use, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { TinatLogo } from "../components/ui/TinatLogo";
import { ThemeToggle } from "../components/ThemeToggle";

type ConfirmResponse = {
  message?: string;
  error?: string;
};

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token: tokenParam } = use(searchParams);
  const token = typeof tokenParam === "string" ? tokenParam : "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!token) {
      setError("This reset link is invalid or expired. Request a new one.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword }),
      });
      const result = (await response.json()) as ConfirmResponse;

      if (!response.ok) {
        setError(result.error || "Unable to reset your password. Request a new link.");
        return;
      }

      setSuccess(result.message || "Your password has been reset. Sign in with your new password.");
      setPassword("");
      setConfirmPassword("");
    } catch {
      setError("We couldn’t reach Tinat just now. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen flex flex-col justify-between bg-background">
      <header className="w-full px-5 py-4 sm:px-8 sm:py-6 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2.5 hover:opacity-90 transition-opacity">
          <TinatLogo size={28} showText variant="color" />
        </Link>
        <ThemeToggle />
      </header>

      <div className="flex-1 flex items-center justify-center p-4 py-8 sm:py-12">
        <Card className="w-full max-w-md shadow-lg border-border">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold tracking-tight">
              {!token ? "Reset link unavailable" : success ? "Password updated" : "Choose a new password"}
            </CardTitle>
            <CardDescription>
              {!token
                ? "Request a new reset link to continue."
                : success
                  ? "Your password has been changed. Sign in with your new password."
                  : "Use at least 8 characters. Your reset link can only be used once."}
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              {!token && (
                <p role="alert" className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                  This reset link is invalid or expired. Request a new one.
                </p>
              )}
              {token && !success && (
                <>
                  <Input
                    label="New password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    maxLength={128}
                    required
                  />
                  <Input
                    label="Confirm new password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    minLength={8}
                    maxLength={128}
                    required
                  />
                </>
              )}
              {error && (
                <p role="alert" className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                  {error}
                </p>
              )}
              {success && (
                <p role="status" className="rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                  {success}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex-col gap-4">
              {token && !success && (
                <Button
                  type="submit"
                  className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                  isLoading={loading}
                >
                  Update password
                </Button>
              )}
              <Link
                href={success ? "/login" : "/forgot-password"}
                className="text-sm font-medium text-primary hover:underline"
              >
                {success ? "Continue to sign in" : "Request a new reset link"}
              </Link>
            </CardFooter>
          </form>
        </Card>
      </div>
    </main>
  );
}
