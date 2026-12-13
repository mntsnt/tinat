import { prisma } from "@/lib/prisma";

export function slugifySessionTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "session";
}

/**
 * Ensures the given AskProfile has at least one session and links any legacy
 * questions without a sessionId onto the default session.
 */
export async function ensureDefaultAskSession(profileId: string) {
  let sessions = await prisma.askSession.findMany({
    where: { profileId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  if (sessions.length === 0) {
    const created = await prisma.askSession.create({
      data: {
        profileId,
        title: "General Q&A",
        slug: "general",
        isActive: true,
        isDefault: true,
      },
    });
    sessions = [created];
  } else if (!sessions.some((s) => s.isDefault)) {
    const updated = await prisma.askSession.update({
      where: { id: sessions[0].id },
      data: { isDefault: true },
    });
    sessions[0] = updated;
  }

  const defaultSession = sessions.find((s) => s.isDefault) || sessions[0];

  // Attach any unlinked questions onto the default session so nothing is orphaned
  await prisma.askQuestion.updateMany({
    where: { profileId, sessionId: null },
    data: { sessionId: defaultSession.id },
  });

  return { sessions, defaultSession };
}
