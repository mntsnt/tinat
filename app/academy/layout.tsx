import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAcademyAccess } from "@/lib/academy/access";
import { getLinksForUser } from "../components/layout/navLinks";
import { AcademyLayoutShell } from "./AcademyLayoutShell";

export default async function AcademyLayout({ children }: { children: ReactNode }) {
  const { session, user } = await getAcademyAccess();

  if (session?.userId && user && !user.isVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`);
  }

  if (!session?.userId || !user) {
    return (
      <AcademyLayoutShell
        links={getLinksForUser(null)}
        roleTitle="Public"
        roleColor="participant"
        user={null}
      >
        {children}
      </AcademyLayoutShell>
    );
  }

  const roleUpper = user.role?.toUpperCase();
  const roleTitle =
    roleUpper === "RESEARCHER"
      ? "Researcher"
      : roleUpper === "ADMIN"
      ? "Admin"
      : "Participant";
  const roleColor: "participant" | "researcher" | "admin" =
    roleUpper === "RESEARCHER"
      ? "researcher"
      : roleUpper === "ADMIN"
      ? "admin"
      : "participant";

  return (
    <AcademyLayoutShell
      links={getLinksForUser({ role: user.role })}
      roleTitle={roleTitle}
      roleColor={roleColor}
      user={{ id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl }}
    >
      {children}
    </AcademyLayoutShell>
  );
}
