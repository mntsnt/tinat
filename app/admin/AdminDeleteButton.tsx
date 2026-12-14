"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

interface AdminDeleteButtonProps {
  endpoint: string;
  resourceName: string;
}

export function AdminDeleteButton({
  endpoint,
  resourceName,
}: AdminDeleteButtonProps) {
  const titleId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const router = useRouter();

  const deleteResource = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password) {
      setErrorMessage("Enter your password to continue.");
      return;
    }

    setIsDeleting(true);
    setErrorMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPassword: password }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setErrorMessage(data?.error || `Unable to delete ${resourceName}.`);
        return;
      }

      setIsOpen(false);
      setPassword("");
      router.refresh();
    } catch {
      setErrorMessage("Could not reach the server. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorMessage("");
          setIsOpen(true);
        }}
        className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-xl"
          >
            <h2 id={titleId} className="text-base font-semibold text-foreground">
              Delete {resourceName}?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This action is permanent. Records with retained consent or financial history cannot be deleted.
              Confirm your administrator password to continue.
            </p>

            <form onSubmit={deleteResource} className="mt-4 space-y-3">
              <label className="block text-sm font-medium text-foreground">
                Administrator password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  required
                />
              </label>

              {errorMessage && (
                <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                  {errorMessage}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setPassword("");
                    setErrorMessage("");
                  }}
                  disabled={isDeleting}
                  className="rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDeleting}
                  className="rounded-md bg-rose-700 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  {isDeleting ? "Deleting..." : "Delete permanently"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
