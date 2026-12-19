import { NextResponse } from "next/server";
import { getPlatformStatusSnapshot } from "@/lib/status/service";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await getPlatformStatusSnapshot();
  const httpStatus = snapshot.overall === "outage" ? 503 : 200;

  return NextResponse.json(snapshot, {
    status: httpStatus,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
