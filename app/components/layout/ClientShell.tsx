"use client";

import { usePathname } from "next/navigation";
import { ReactNode, useEffect } from "react";
import { ToastProvider } from "../ui/Toast";

// Routes that use their own shell, or auth screens that should not show the dashboard navbar.
// The global Navbar and Footer must NOT render inside these.
const DASHBOARD_PREFIXES = [
  "/dashboard",
  "/admin",
  "/participant",
  "/researcher",
  "/research-tools",
  "/academy",
  "/collector",
  "/projects",
  "/ask",
  "/ai",
  "/forms",
  "/f",
  "/play",
  "/tg",
  "/status",
  "/profile",
  "/register",
  "/login",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
];
const FOOTER_PATHS = new Set([
  "/",
  "/privacy",
  "/terms",
  "/charter",
  "/code-of-conduct",
  "/dpa",
  "/academy",
]);

interface ClientShellProps {
  navbar: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

/**
 * ClientShell reads the current pathname and decides whether to show
 * the public Navbar/Footer or to simply render children directly.
 *
 * Role dashboards (/admin, /participant, /researcher) have their own
 * sidebar + top-bar, so they opt out of the global Navbar/Footer.
 */
export function ClientShell({ navbar, footer, children }: ClientShellProps) {
  const pathname = usePathname();
  const isDashboard = DASHBOARD_PREFIXES.some((p) => pathname.startsWith(p));
  const shouldShowFooter = FOOTER_PATHS.has(pathname) || pathname === "/academy" || pathname.startsWith("/academy/");

  // Prevent mouse-wheel / trackpad scrolling from changing focused number inputs.
  useEffect(() => {
    let activeNumberInput: HTMLInputElement | null = null;
    const handleWheel = (event: WheelEvent) => {
      if (event.currentTarget instanceof HTMLInputElement) {
        event.currentTarget.blur();
      }
    };
    const detach = () => {
      if (activeNumberInput) {
        activeNumberInput.removeEventListener("wheel", handleWheel);
        activeNumberInput = null;
      }
    };
    const handleFocusIn = (event: FocusEvent) => {
      detach();
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "number") {
        activeNumberInput = target;
        target.addEventListener("wheel", handleWheel, { passive: false });
      }
    };
    const handleFocusOut = (event: FocusEvent) => {
      if (event.target === activeNumberInput) {
        detach();
      }
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      detach();
    };
  }, []);

  if (isDashboard) {
    return (
      <ToastProvider>
        {children}
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      {navbar}
      <main id="main-content" className="flex-1 flex flex-col">{children}</main>
      {shouldShowFooter && footer}
    </ToastProvider>
  );
}
