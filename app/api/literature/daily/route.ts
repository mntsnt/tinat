import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getDailyStudy, getDailyStudyDateKey } from "@/lib/dailyStudy";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, role: true },
    });

    if (!user || user.role !== "RESEARCHER") {
      return NextResponse.json(
        { error: "Access denied. Only researchers can access the daily study." },
        { status: 403 }
      );
    }

    const dateKey = getDailyStudyDateKey();
    const study = await getDailyStudy({
      scholarxivApiKey: process.env.SCHOLARXIV_API_KEY,
      pubmedApiKey: process.env.PUBMED_API_KEY,
    });

    return NextResponse.json(
      { dateKey, study },
      {
        headers: {
          "Cache-Control": "private, max-age=300",
        },
      }
    );
  } catch (error) {
    console.error("Daily study route error:", error);
    return NextResponse.json(
      { error: "Unable to load today's study right now." },
      { status: 500 }
    );
  }
}
