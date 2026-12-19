import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { CollectorPayoutQueueClient } from "./CollectorPayoutQueueClient";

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
    <div className="w-full px-4 py-5 md:px-6 md:py-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Field Collector Telebirr Payouts
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review ETB withdrawal requests from field collectors and record Telebirr disbursement references.
        </p>
      </div>

      <CollectorPayoutQueueClient />
    </div>
  );
}
