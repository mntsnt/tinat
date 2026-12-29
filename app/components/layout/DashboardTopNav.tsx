"use client";

import { DashboardNotificationBell } from "./DashboardNotificationBell";
import { ThemeToggle } from "../ThemeToggle";

export function DashboardTopNav() {
  return (
    <header className="hidden md:flex h-12 w-full shrink-0 items-center justify-end gap-1.5 border-b border-border/50 bg-transparent px-4 sm:px-5">
      <ThemeToggle />
      <DashboardNotificationBell />
    </header>
  );
}
