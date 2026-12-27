import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth-session";

const PUBLIC_PREFIXES = [
  "/login",
  "/r/",
  "/api/auth/",
  "/api/magic/",
  "/api/health",
  "/api/uploads/",
  "/api/storyboards/",
  "/api/integrations/google/callback",
  "/api/integrations/canva/callback",
  "/api/webhooks/",
  "/_next/",
  "/demo/",
  "/cranealo-logo.png",
  "/favicon.ico",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? pathname.startsWith(prefix) : pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Always allow public routes (Zero-Login client PWA, auth callbacks, media, health)
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Enforce corporate Google login automatically on Vercel or when REQUIRE_AUTH=true
  const enforceAuth =
    process.env.REQUIRE_AUTH === "true" ||
    (process.env.VERCEL === "1" && process.env.REQUIRE_AUTH !== "false");

  if (!enforceAuth) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "No autenticado. Inicia sesión con tu correo @cranealo.com o @cranealo.net." },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
