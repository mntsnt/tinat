"use client";

import { DashboardNotificationBell } from "./DashboardNotificationBell";
import { GlobalSearch } from "./GlobalSearch";

export function DashboardTopNav() {
  return (
    <div className="sticky top-0 z-40 h-11 w-full shrink-0 items-center justify-end px-4 sm:px-6 pointer-events-none hidden md:flex">
      <div className="pointer-events-auto flex items-center gap-3">
        <GlobalSearch />
        <DashboardNotificationBell />
      </div>
    </div>
  );
}
