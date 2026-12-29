import { put } from "@vercel/blob";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

/**
 * Hybrid Media Storage for Cranealo Studio:
 * - On Vercel (when BLOB_READ_WRITE_TOKEN is set): uploads directly to Vercel Blob
 *   and returns a permanent public HTTPS URL (ideal for Metricool & Meta Graph API!).
 * - On localhost (no BLOB_READ_WRITE_TOKEN): saves to public/<folder>/ and returns
 *   /api/<folder>/<fileName>.
 */
export async function saveMediaFile(params: {
  buffer: Buffer;
  fileName: string;
  folder: "uploads" | "storyboards" | "exports";
  contentType?: string;
}): Promise<string> {
  const safeName = path.basename(params.fileName).replace(/[^a-zA-Z0-9._-]/g, "_");

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const blob = await put(`${params.folder}/${safeName}`, params.buffer, {
        access: "public",
        contentType: params.contentType || "application/octet-stream",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      return blob.url;
    } catch (err) {
      // Automatically support Private Vercel Blob stores too!
      const msg = String(err || "").toLowerCase();
      if (msg.includes("private")) {
        const blob = await put(`${params.folder}/${safeName}`, params.buffer, {
          access: "private",
          contentType: params.contentType || "application/octet-stream",
          addRandomSuffix: false,
          allowOverwrite: true,
        });
        return `/api/uploads/blob?url=${encodeURIComponent(blob.url)}`;
      }
      throw err;
    }
  }

  try {
    const outDir = path.join(process.cwd(), "public", params.folder);
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, safeName), params.buffer);
    return params.folder === "exports"
      ? `/exports/${safeName}`
      : `/api/${params.folder}/${safeName}`;
  } catch (err) {
    // On Vercel serverless without BLOB_READ_WRITE_TOKEN, the filesystem is read-only (EROFS).
    // For images (storyboards / uploads <= 4MB), fall back to an inline data URL stored in Neon DB!
    const mime = params.contentType || "image/png";
    if (
      params.folder !== "exports" &&
      mime.startsWith("image/") &&
      params.buffer.length <= 4 * 1024 * 1024
    ) {
      return `data:${mime};base64,${params.buffer.toString("base64")}`;
    }
    console.warn(`Local filesystem write skipped (${params.folder}/${safeName}):`, err);
    return "";
  }
}
