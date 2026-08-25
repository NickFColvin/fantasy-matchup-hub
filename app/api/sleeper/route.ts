import { NextRequest, NextResponse } from "next/server";
import { getSleeperDashboard } from "@/lib/sleeper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const username = params.get("username")?.trim();
  const leagueId = params.get("leagueId")?.trim() || undefined;
  const weekRaw = params.get("week");
  const week = weekRaw ? Number(weekRaw) : undefined;

  if (!username) {
    return NextResponse.json({ error: "Sleeper username is required" }, { status: 400 });
  }
  if (week !== undefined && (!Number.isInteger(week) || week < 1 || week > 22)) {
    return NextResponse.json({ error: "Week must be between 1 and 22" }, { status: 400 });
  }

  try {
    const data = await getSleeperDashboard({ username, leagueId, week });
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Sleeper error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
