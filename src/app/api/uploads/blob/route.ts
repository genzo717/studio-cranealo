import { get } from "@vercel/blob";
import { NextResponse } from "next/server";

function inferContentType(blobUrl: string, fallback?: string | null): string {
  if (fallback && fallback !== "application/octet-stream") return fallback;
  const clean = decodeURIComponent(blobUrl).split("?")[0].toLowerCase();
  if (clean.endsWith(".mp4") || clean.endsWith(".m4v")) return "video/mp4";
  if (clean.endsWith(".mov")) return "video/quicktime";
  if (clean.endsWith(".webm")) return "video/webm";
  if (clean.endsWith(".jpg") || clean.endsWith(".jpeg")) return "image/jpeg";
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".gif")) return "image/gif";
  if (clean.endsWith(".pdf")) return "application/pdf";
  return fallback || "application/octet-stream";
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const blobUrl = searchParams.get("url") || "";

    if (!blobUrl) {
      return NextResponse.json({ error: "Missing url" }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(blobUrl);
    } catch {
      return NextResponse.json({ error: "Invalid url" }, { status: 400 });
    }

    if (!parsed.hostname.endsWith(".blob.vercel-storage.com")) {
      return NextResponse.json({ error: "Forbidden host" }, { status: 403 });
    }

    const range = request.headers.get("range") || undefined;
    const result = await get(blobUrl, {
      access: "private",
      ...(range ? { headers: { range } } : {}),
    });

    if (!result || !result.stream) {
      return NextResponse.json({ error: "Blob not found" }, { status: 404 });
    }

    const headers = new Headers();
    headers.set(
      "Content-Type",
      inferContentType(blobUrl, result.blob?.contentType)
    );
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    const contentLength = result.headers?.get("content-length");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    }
    const contentRange = result.headers?.get("content-range");
    if (contentRange) {
      headers.set("Content-Range", contentRange);
    }

    // @vercel/blob get() hardcodes statusCode: 200 even on partial responses,
    // so check Content-Range header to return true HTTP 206 Partial Content for <video>!
    const status = contentRange ? 206 : 200;
    return new Response(result.stream, { status, headers });
  } catch (error) {
    console.error("GET /api/uploads/blob error:", error);
    return NextResponse.json(
      { error: "Error streaming blob" },
      { status: 500 }
    );
  }
}
