import { NextResponse } from "next/server";
import path from "path";
import { prisma } from "@/lib/prisma";
import { saveMediaFile } from "@/lib/storage";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Selecciona una imagen de logo (PNG, JPG o WEBP)." },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase() || ".png";
    const safeExt = [".png", ".jpg", ".jpeg", ".webp"].includes(ext)
      ? ext
      : ".png";
    const fileName = `client_logo_${id}_${Date.now()}${safeExt}`;
    const bytes = Buffer.from(await file.arrayBuffer());
    const logoUrl = await saveMediaFile({
      buffer: bytes,
      fileName,
      folder: "uploads",
      contentType: file.type || "image/png",
    });
    const updated = await prisma.project.update({
      where: { id },
      data: { logoUrl },
    });

    return NextResponse.json({ ok: true, logoUrl, project: updated });
  } catch (error) {
    console.error("POST /api/projects/[id]/logo error:", error);
    return NextResponse.json(
      { error: "Error subiendo el logo del cliente" },
      { status: 500 }
    );
  }
}
