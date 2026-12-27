import { NextResponse } from "next/server";
import { buildGoogleOAuthUrl } from "@/lib/google-drive";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const returnTo = url.searchParams.get("returnTo") || "/settings";
  const loginHint = url.searchParams.get("email") || "";
  const corporateOnly = url.searchParams.get("corporateOnly") === "1";

  const authUrl = await buildGoogleOAuthUrl(origin, {
    loginHint,
    returnTo,
    corporateOnly,
  });

  if (!authUrl) {
    return NextResponse.redirect(
      `${origin}${returnTo}?google_error=missing_credentials`
    );
  }

  return NextResponse.redirect(authUrl);
}
