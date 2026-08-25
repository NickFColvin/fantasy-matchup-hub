import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  const store = await cookies();
  return NextResponse.json({
    connected: Boolean(store.get("yahoo_access_token")?.value || store.get("yahoo_refresh_token")?.value),
  });
}
