import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { exchangeYahooCode } from "@/lib/yahoo";

function destination(request: NextRequest, query: string) {
  return new URL(`/?${query}`, request.url);
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const returnedState = params.get("state");
  const oauthError = params.get("error");
  const cookieStore = await cookies();
  const expectedState = cookieStore.get("yahoo_oauth_state")?.value;

  if (oauthError) return NextResponse.redirect(destination(request, `yahoo_error=${encodeURIComponent(oauthError)}`));
  if (!code) return NextResponse.redirect(destination(request, "yahoo_error=missing_code"));
  if (!returnedState || !expectedState || returnedState !== expectedState) {
    return NextResponse.redirect(destination(request, "yahoo_error=invalid_state"));
  }

  try {
    const tokens = await exchangeYahooCode(code);
    const response = NextResponse.redirect(destination(request, "yahoo=connected"));
    response.cookies.delete("yahoo_oauth_state");
    response.cookies.set("yahoo_access_token", tokens.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.max(60, (tokens.expires_in || 3600) - 60),
    });
    if (tokens.refresh_token) {
      response.cookies.set("yahoo_refresh_token", tokens.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "token_exchange_failed";
    return NextResponse.redirect(destination(request, `yahoo_error=${encodeURIComponent(message)}`));
  }
}
