import { put } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";

let cachedBlobAccess: "public" | "private" | null = null;

async function detectBlobAccess(): Promise<"public" | "private"> {
  if (cachedBlobAccess) return cachedBlobAccess;
  if (!process.env.BLOB_READ_WRITE_TOKEN) return "public";

  try {
    await put("_probe/access-check.txt", "ok", {
      access: "public",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: "text/plain",
    });
    cachedBlobAccess = "public";
    return "public";
  } catch (err) {
    const msg = String(err || "").toLowerCase();
    if (msg.includes("private")) {
      cachedBlobAccess = "private";
      return "private";
    }
    // Fallback probe with private access
    try {
      await put("_probe/access-check.txt", "ok", {
        access: "private",
        allowOverwrite: true,
        addRandomSuffix: false,
        contentType: "text/plain",
      });
      cachedBlobAccess = "private";
      return "private";
    } catch {
      return "public";
    }
  }
}

export async function GET() {
  const blobEnabled = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const access = blobEnabled ? await detectBlobAccess() : "public";
  return NextResponse.json({
    blobEnabled,
    access,
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      {
        error:
          "Vercel Blob no está configurado (falta BLOB_READ_WRITE_TOKEN en Vercel → Storage → Blob).",
      },
      { status: 400 }
    );
  }

  const body = (await request.json()) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        return {
          allowedContentTypes: [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "image/svg+xml",
            "video/mp4",
            "video/quicktime",
            "video/webm",
            "video/x-m4v",
            "application/pdf",
          ],
          addRandomSuffix: true,
          maximumSizeInBytes: 500 * 1024 * 1024, // up to 500 MB direct browser-to-Blob upload
        };
      },
      onUploadCompleted: async () => {
        // AssetVersion is created immediately by the client right after upload resolves.
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Error generando token de subida" },
      { status: 400 }
    );
  }
}
