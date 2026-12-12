import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { getGeographicDistribution } from "../../../lib/admin/geographic";
import { GeographicReachClient } from "./GeographicReachClient";

export const metadata: Metadata = {
  title: "Geographic Reach | Tinat Admin",
  description:
    "Live distribution of registered Tinat users and active studies across Ethiopia.",
};

export default async function GeographicReachPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const admin = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true },
  });
  if (!admin || admin.role !== "ADMIN") redirect("/dashboard");

  const snapshot = await getGeographicDistribution();

  return <GeographicReachClient initialSnapshot={snapshot} />;
}
