import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import SettingsPage from "../../components/SettingsPage";

export default async function ParticipantSettings() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { name: true, username: true, bio: true, institution: true, fieldOfStudy: true, role: true, email: true, phone: true, telebirrNumber: true, id: true, createdAt: true, isVerified: true, faydaVerified: true, faydaVerifiedAt: true, avatarUrl: true },
  });

  if (!user || user.role !== "PARTICIPANT") redirect("/dashboard");

  return <SettingsPage user={user} />;
}

