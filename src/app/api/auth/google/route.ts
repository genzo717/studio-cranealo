import { NextResponse } from "next/server";
import { GoogleConfig, getIntegrationConfig } from "@/lib/integrations";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const envUrl = process.env.NEXT_APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  const origin = envUrl?.replace(/\/$/, "") || url.origin;
  const { config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");
  const clientId = process.env.GOOGLE_CLIENT_ID || config.clientId || "";

  if (!clientId) {
    return NextResponse.redirect(`${origin}/login?error=missing_google_oauth`);
  }

  const redirectUri = `${origin}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
