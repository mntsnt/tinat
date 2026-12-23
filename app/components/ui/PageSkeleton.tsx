import { cn } from "@/lib/utils";

export function PageSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-6", className)} aria-busy="true">
      <div className="animate-pulse">
        <div className="mb-6 border-b border-border pb-5">
          <div className="h-3 w-28 rounded-sm bg-muted" />
          <div className="mt-3 h-7 w-56 max-w-[70%] rounded-sm bg-muted" />
          <div className="mt-3 h-4 w-[28rem] max-w-full rounded-sm bg-muted" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-28 rounded-md border border-border bg-card p-4">
              <div className="h-3 w-20 rounded-sm bg-muted" />
              <div className="mt-5 h-7 w-24 rounded-sm bg-muted" />
            </div>
          ))}
        </div>
        <div className="mt-5 h-64 rounded-md border border-border bg-card" />
      </div>
      <span className="sr-only">Loading page</span>
    </div>
  );
}

