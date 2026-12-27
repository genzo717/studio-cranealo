import { NextResponse } from "next/server";
import { exchangeCanvaCode } from "@/lib/canva";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error || !code) {
    return NextResponse.redirect(
      `${origin}/settings?canva_error=${encodeURIComponent(error || "no_code")}`
    );
  }

  try {
    await exchangeCanvaCode(code, origin);
    return NextResponse.redirect(`${origin}/settings?canva=connected`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.redirect(
      `${origin}/settings?canva_error=${encodeURIComponent(msg)}`
    );
  }
}
