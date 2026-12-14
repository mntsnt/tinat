"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { TinatLogo } from "../components/ui/TinatLogo";
import { ThemeToggle } from "../components/ThemeToggle";

type RequestResponse = {
  message?: string;
  error?: string;
};

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = (await response.json()) as RequestResponse;

      if (!response.ok) {
        setError(result.error || "Unable to process the request. Please try again.");
        return;
      }

      setMessage(
        result.message ||
          "If an account exists for that email, a password reset link will be sent.",
      );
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
            <CardTitle className="text-2xl font-bold tracking-tight">Reset your password</CardTitle>
            <CardDescription>
              Enter your account email. If it’s registered, we’ll send a reset link.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={254}
                required
              />
              {message && (
                <p role="status" className="rounded-md border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                  {message}
                </p>
              )}
              {error && (
                <p role="alert" className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                  {error}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex-col gap-4">
              <Button
                type="submit"
                className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                isLoading={loading}
              >
                Send reset link
              </Button>
              <Link href="/login" className="text-sm font-medium text-primary hover:underline">
                Back to sign in
              </Link>
            </CardFooter>
          </form>
        </Card>
      </div>
    </main>
  );
}
