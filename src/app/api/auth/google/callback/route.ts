import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { GoogleConfig, getIntegrationConfig } from "@/lib/integrations";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  isAllowedCorporateEmail,
} from "@/lib/auth-session";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const envUrl = process.env.NEXT_APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  const origin = envUrl?.replace(/\/$/, "") || url.origin;
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error || !code) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error || "oauth_cancelled")}`
    );
  }

  try {
    const { config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");
    const clientId = process.env.GOOGLE_CLIENT_ID || config.clientId || "";
    const clientSecret =
      process.env.GOOGLE_CLIENT_SECRET || config.clientSecret || "";

    if (!clientId || !clientSecret) {
      return NextResponse.redirect(`${origin}/login?error=missing_google_oauth`);
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      return NextResponse.redirect(
        `${origin}/login?error=${encodeURIComponent(
          tokenJson.error_description || "token_exchange_failed"
        )}`
      );
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const userInfo = (await userRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };

    const email = (userInfo.email || "").trim().toLowerCase();
    if (!isAllowedCorporateEmail(email)) {
      return NextResponse.redirect(
        `${origin}/login?error=domain_not_allowed&email=${encodeURIComponent(email)}`
      );
    }

    // Resolve role from TeamMember directory (or default ADMIN for owner/first corporate user)
    let role: "ADMIN" | "OPERATIVO" | "FILMMAKER" | "CLIENTE" = "OPERATIVO";
    const member = await prisma.teamMember.findUnique({ where: { email } });
    if (member) {
      const r = member.role.toUpperCase();
      if (r === "ADMIN" || r === "OPERATIVO" || r === "FILMMAKER" || r === "CLIENTE") {
        role = r;
      }
    } else {
      const adminCount = await prisma.teamMember.count({
        where: { role: "ADMIN" },
      });
      if (adminCount === 0 || email.startsWith("valverde@")) {
        role = "ADMIN";
      }
    }

    const token = await createSessionToken({
      email,
      name: userInfo.name || email.split("@")[0],
      picture: userInfo.picture || "",
      role,
    });

    const response = NextResponse.redirect(`${origin}/`);
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (err) {
    console.error("Corporate Google Auth callback error:", err);
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }
}
