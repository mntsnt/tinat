import type { Metadata } from "next";
import { getPlatformStatusSnapshot } from "@/lib/status/service";
import { StatusPageClient } from "./StatusPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "System Status | Tinat",
  description:
    "Live operational status for Tinat web portal, database, authentication, surveys, email delivery, and research tools.",
  alternates: { canonical: "/status" },
};

export default async function StatusPage() {
  const snapshot = await getPlatformStatusSnapshot();

  return <StatusPageClient initialSnapshot={snapshot} />;
}
