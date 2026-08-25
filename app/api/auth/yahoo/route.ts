import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { buildYahooAuthorizationUrl } from "@/lib/yahoo";

export async function GET() {
  try {
    const state = randomBytes(24).toString("hex");
    const response = NextResponse.redirect(buildYahooAuthorizationUrl(state));
    response.cookies.set("yahoo_oauth_state", state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 10 * 60,
    });
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Yahoo OAuth is not configured";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
