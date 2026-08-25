import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getYahooDashboard, refreshYahooToken } from "@/lib/yahoo";

async function getAccessToken() {
  const store = await cookies();
  const access = store.get("yahoo_access_token")?.value;
  if (access) return access;

  const refresh = store.get("yahoo_refresh_token")?.value;
  if (!refresh) return null;

  const tokens = await refreshYahooToken(refresh);
  store.set("yahoo_access_token", tokens.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(60, (tokens.expires_in || 3600) - 60),
  });
  if (tokens.refresh_token) {
    store.set("yahoo_refresh_token", tokens.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return tokens.access_token;
}

export async function GET(request: NextRequest) {
  try {
    const accessToken = await getAccessToken();
    if (!accessToken) return NextResponse.json({ connected: false, error: "Yahoo is not connected" }, { status: 401 });

    const requestedWeek = Number(request.nextUrl.searchParams.get("week"));
    const leagueKey = request.nextUrl.searchParams.get("leagueKey") || undefined;
    const result = await getYahooDashboard(accessToken, {
      week: Number.isInteger(requestedWeek) && requestedWeek >= 1 && requestedWeek <= 18 ? requestedWeek : undefined,
      leagueKey,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Yahoo Fantasy";
    return NextResponse.json({ connected: true, error: message }, { status: 500 });
  }
}
