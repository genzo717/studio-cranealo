import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { exportCanvaDesignToUploads } from "@/lib/canva";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const designId = String(body.designId || "").trim();
    const designTitle = String(body.designTitle || "Diseño Canva").trim();
    const format: "png" | "jpg" | "mp4" =
      body.format === "mp4" ? "mp4" : body.format === "jpg" ? "jpg" : "png";

    if (!designId) {
      return NextResponse.json(
        { ok: false, error: "Falta el ID del diseño de Canva." },
        { status: 400 }
      );
    }

    const asset = await prisma.asset.findUnique({
      where: { id },
      include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
    });

    if (!asset) {
      return NextResponse.json({ ok: false, error: "Pieza no encontrada" }, { status: 404 });
    }

    const nextVersionNumber = (asset.versions[0]?.versionNumber ?? 0) + 1;
    const exported = await exportCanvaDesignToUploads({
      designId,
      format,
      versionNumber: nextVersionNumber,
    });

    if (!exported.ok || exported.mediaUrls.length === 0) {
      return NextResponse.json(
        { ok: false, error: exported.error || "No se pudo importar desde Canva" },
        { status: 400 }
      );
    }

    const newType =
      format === "mp4"
        ? "VIDEO"
        : exported.mediaUrls.length > 1
        ? "CAROUSEL"
        : "IMAGE";

    const version = await prisma.assetVersion.create({
      data: {
        assetId: id,
        versionNumber: nextVersionNumber,
        fileUrl: exported.mediaUrls[0],
        mediaUrlsJson: JSON.stringify(exported.mediaUrls),
        thumbnailUrl: exported.mediaUrls[0],
        notes: `Importado desde Canva: ${designTitle} (${exported.mediaUrls.length} ${
          exported.mediaUrls.length === 1 ? "archivo" : "láminas"
        })`,
      },
    });

    await prisma.asset.update({
      where: { id },
      data: { type: newType },
    });

    return NextResponse.json({
      ok: true,
      version,
      mediaCount: exported.mediaUrls.length,
    });
  } catch (error) {
    console.error("POST /api/assets/[id]/import-canva error:", error);
    return NextResponse.json(
      { ok: false, error: "Error importando diseño desde Canva" },
      { status: 500 }
    );
  }
}
