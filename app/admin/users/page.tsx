import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { getButtonClasses } from "../../components/ui/Button";
import { AdminUsersClient } from "./AdminUsersClient";
import type { Metadata } from "next";
import { canDeletePlatformData } from "@/lib/adminDeletionAccess";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";
import { REGISTERED_USER_WHERE } from "@/lib/users/registeredUsers";

export const metadata: Metadata = {
  title: "User Management | Tinat Admin",
  description: "Search, filter, and manage registered participants, researchers, and administrators.",
};

export default async function AdminUsersPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true, email: true },
  });

  if (!admin || admin.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const users = await prisma.user.findMany({
    where: REGISTERED_USER_WHERE,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      institution: true,
      fieldOfStudy: true,
      yearOfStudy: true,
      createdAt: true,
      faydaVerified: true,
      faydaVerifiedAt: true,
      wallet: { select: { balance: true } },
      _count: {
        select: {
          studies: true,
          participantLinks: true,
        },
      },
    },
  });

  return (
    <PageShell className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="User management"
        description="Search, filter, and inspect registered health researchers, study participants, and data collectors."
        actions={
          <Link href="/admin" className={getButtonClasses("outline", "sm")}>
            &larr; Admin dashboard
          </Link>
        }
      />

      <AdminUsersClient
        initialUsers={users}
        currentUserId={session.userId}
        canDeletePlatformData={canDeletePlatformData(admin)}
      />
    </PageShell>
  );
}
