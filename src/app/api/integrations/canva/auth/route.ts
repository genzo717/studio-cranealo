import { NextResponse } from "next/server";
import { buildCanvaOAuthUrl } from "@/lib/canva";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const authUrl = await buildCanvaOAuthUrl(origin);
  if (!authUrl) {
    return NextResponse.redirect(
      `${origin}/settings?canva_error=missing_credentials`
    );
  }
  return NextResponse.redirect(authUrl);
}
