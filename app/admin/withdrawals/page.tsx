import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { CollectorPayoutQueueClient } from "./CollectorPayoutQueueClient";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";

export default async function AdminWithdrawalsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const admin = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, role: true },
  });
  if (!admin || admin.role !== "ADMIN") {
    redirect("/dashboard");
  }

  return (
    <PageShell className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Field collector Telebirr payouts"
        description="Review ETB withdrawal requests from field collectors and record Telebirr disbursement references."
      />

      <CollectorPayoutQueueClient />
    </PageShell>
  );
}
