import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function PageShell({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("mx-auto w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-6", className)}
      {...props}
    />
  );
}

