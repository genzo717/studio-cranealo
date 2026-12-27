import { NextResponse } from "next/server";
import { exchangeGoogleCode } from "@/lib/google-drive";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const stateRaw = url.searchParams.get("state");

  let returnTo = "/settings";
  let corporateOnly = false;
  if (stateRaw) {
    try {
      const parsed = JSON.parse(
        Buffer.from(stateRaw, "base64url").toString("utf8")
      );
      if (typeof parsed.returnTo === "string" && parsed.returnTo.startsWith("/")) {
        returnTo = parsed.returnTo;
      }
      corporateOnly = Boolean(parsed.corporateOnly);
    } catch {
      // ignore malformed state
    }
  }

  if (error || !code) {
    return NextResponse.redirect(
      `${origin}${returnTo}?google_error=${encodeURIComponent(error || "no_code")}`
    );
  }

  try {
    await exchangeGoogleCode(code, origin, { corporateOnly });
    return NextResponse.redirect(`${origin}${returnTo}?google=connected`);
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.redirect(
      `${origin}${returnTo}?google_error=${encodeURIComponent(msg)}`
    );
  }
}
