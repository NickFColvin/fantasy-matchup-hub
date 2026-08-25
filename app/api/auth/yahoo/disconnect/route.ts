import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete("yahoo_access_token");
  response.cookies.delete("yahoo_refresh_token");
  response.cookies.delete("yahoo_oauth_state");
  return response;
}
