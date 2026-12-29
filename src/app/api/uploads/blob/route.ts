import { get } from "@vercel/blob";
import { NextResponse } from "next/server";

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
      result.blob?.contentType || "application/octet-stream"
    );
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    if (result.headers?.get("content-length")) {
      headers.set("Content-Length", result.headers.get("content-length")!);
    }
    if (result.headers?.get("content-range")) {
      headers.set("Content-Range", result.headers.get("content-range")!);
    }

    const status = Number(result.statusCode) === 206 ? 206 : 200;
    return new Response(result.stream, { status, headers });
  } catch (error) {
    console.error("GET /api/uploads/blob error:", error);
    return NextResponse.json(
      { error: "Error streaming blob" },
      { status: 500 }
    );
  }
}
