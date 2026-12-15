import { NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import {
  ZoteroIntegrationError,
  fetchZoteroItems,
} from "@/lib/zoteroServer";

export async function GET(request: Request) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  try {
    const { zoteroUserId, items } = await fetchZoteroItems(auth.user.id);
    return NextResponse.json({ zoteroUserId, items });
  } catch (error) {
    if (error instanceof ZoteroIntegrationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error(
      "Zotero references could not be loaded:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not load references from Zotero." },
      { status: 502 }
    );
  }
}
