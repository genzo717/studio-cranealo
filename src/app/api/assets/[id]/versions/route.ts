import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { saveMediaFile } from "@/lib/storage";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const asset = await prisma.asset.findUnique({
      where: { id },
      include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
    });

    if (!asset) {
      return NextResponse.json({ error: "Pieza no encontrada" }, { status: 404 });
    }

    const nextVersion = (asset.versions[0]?.versionNumber ?? 0) + 1;
    const contentType = request.headers.get("content-type") || "";

    let fileUrl = "";
    let mediaUrls: string[] = [];
    let mimeType = "application/octet-stream";
    let notes = "";
    let durationSec = asset.type === "VIDEO" ? 15 : 0;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const multiFiles = formData.getAll("files").filter((f): f is File => f instanceof File);
      const singleFile = formData.get("file");
      const allFiles =
        multiFiles.length > 0
          ? multiFiles
          : singleFile instanceof File
          ? [singleFile]
          : [];

      notes = String(
        formData.get("notes") ||
          (allFiles.length > 1
            ? `Carrusel (${allFiles.length} láminas) — v${nextVersion}`
            : `Archivo subido: ${allFiles[0]?.name || `v${nextVersion}`}`)
      );

      if (allFiles.length === 0) {
        return NextResponse.json({ error: "Archivo requerido" }, { status: 400 });
      }

      for (let i = 0; i < allFiles.length; i++) {
        const file = allFiles[i];
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const fileName = `${Date.now()}_${i}_v${nextVersion}_${safeName}`;
        const savedUrl = await saveMediaFile({
          buffer,
          fileName,
          folder: "uploads",
          contentType: file.type || "application/octet-stream",
        });
        if (!savedUrl) {
          return NextResponse.json(
            {
              error:
                "Para subir videos o archivos grandes en Vercel, activa Vercel Blob en Vercel → Storage → Create → Blob (1 clic, plan gratuito incluido).",
            },
            { status: 400 }
          );
        }
        mediaUrls.push(savedUrl);
      }

      fileUrl = mediaUrls[0];
      mimeType = allFiles[0].type || "application/octet-stream";

      if (mimeType.startsWith("video/")) {
        await prisma.asset.update({ where: { id }, data: { type: "VIDEO" } });
        durationSec = 15;
      } else if (mimeType.startsWith("image/")) {
        await prisma.asset.update({
          where: { id },
          data: { type: allFiles.length > 1 ? "CAROUSEL" : "IMAGE" },
        });
        durationSec = 0;
      } else if (mimeType === "application/pdf") {
        await prisma.asset.update({ where: { id }, data: { type: "PDF" } });
        durationSec = 0;
      }
    } else {
      const body = await request.json();
      fileUrl =
        body.fileUrl ||
        (asset.type === "VIDEO" ? "demo://reel-v2" : "/demo/carousel-v2.svg");
      mediaUrls =
        Array.isArray(body.mediaUrls) && body.mediaUrls.length > 0
          ? body.mediaUrls
          : [fileUrl];
      mimeType =
        body.mimeType || (asset.type === "VIDEO" ? "video/mp4" : "image/svg+xml");
      notes = body.notes || `Nueva versión v${nextVersion}`;
      durationSec = body.durationSec ?? durationSec;

      if (mimeType.startsWith("video/")) {
        await prisma.asset.update({ where: { id }, data: { type: "VIDEO" } });
        durationSec = body.durationSec ?? 15;
      } else if (mimeType.startsWith("image/")) {
        await prisma.asset.update({
          where: { id },
          data: { type: mediaUrls.length > 1 ? "CAROUSEL" : "IMAGE" },
        });
        durationSec = 0;
      } else if (mimeType === "application/pdf") {
        await prisma.asset.update({ where: { id }, data: { type: "PDF" } });
        durationSec = 0;
      }
    }

    const version = await prisma.assetVersion.create({
      data: {
        assetId: id,
        versionNumber: nextVersion,
        fileUrl,
        mediaUrlsJson: JSON.stringify(mediaUrls),
        thumbnailUrl: mimeType.startsWith("image/")
          ? fileUrl
          : "/demo/story-vertical.svg",
        mimeType,
        durationSec,
        notes,
      },
    });

    return NextResponse.json(version, { status: 201 });
  } catch (error) {
    console.error("POST /api/assets/[id]/versions error:", error);
    return NextResponse.json({ error: "Error subiendo versión" }, { status: 500 });
  }
}
