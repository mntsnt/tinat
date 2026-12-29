import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { REGISTERED_USER_WHERE } from "@/lib/users/registeredUsers";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return NextResponse.json({ studies: [], users: [] });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const studyWhere =
    user.role === "ADMIN"
      ? { title: { contains: query, mode: "insensitive" as const } }
      : user.role === "RESEARCHER"
        ? {
            researcherId: session.userId,
            title: { contains: query, mode: "insensitive" as const },
          }
        : {
            status: "ACTIVE" as const,
            title: { contains: query, mode: "insensitive" as const },
            OR: [
              { isPrivate: false },
              { assignedParticipants: { some: { userId: session.userId } } },
              { dataCollectors: { some: { userId: session.userId } } },
              { researcherId: session.userId },
            ],
          };

  const [studies, users] = await Promise.all([
    prisma.study.findMany({
      where: studyWhere,
      select: { id: true, title: true, status: true },
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
    user.role === "ADMIN"
      ? prisma.user.findMany({
          where: {
            ...REGISTERED_USER_WHERE,
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
            ],
          },
          select: { id: true, name: true, email: true, role: true },
          take: 6,
        })
      : [],
  ]);

  const studyBase =
    user.role === "ADMIN"
      ? "/admin/studies"
      : user.role === "RESEARCHER"
        ? "/researcher/studies"
        : "/participant/studies";

  return NextResponse.json({
    studies: studies.map((study) => ({
      ...study,
      href: `${studyBase}/${study.id}`,
    })),
    users,
  });
}
