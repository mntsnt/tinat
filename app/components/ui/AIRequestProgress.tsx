import { LoaderCircle } from "lucide-react";

interface AIRequestProgressProps {
  title: string;
  steps: string[];
}

export function AIRequestProgress({ title, steps }: AIRequestProgressProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-3 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground"
    >
      <LoaderCircle className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" />
      <div className="min-w-0">
        <p className="mb-1 font-semibold text-foreground">{title}</p>
        <ol className="space-y-1">
          {steps.map((step, index) => (
            <li key={index} className="flex items-start gap-2">
              <span className="shrink-0 font-mono text-muted-foreground">
                {index + 1}.
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
