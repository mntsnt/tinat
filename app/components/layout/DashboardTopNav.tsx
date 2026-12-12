"use client";

import { DashboardNotificationBell } from "./DashboardNotificationBell";

export function DashboardTopNav() {
  return (
    <div className="hidden md:flex sticky top-0 z-30 h-11 w-full shrink-0 items-center justify-end px-4 sm:px-6 pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-3">
        <DashboardNotificationBell />
      </div>
    </div>
  );
}
