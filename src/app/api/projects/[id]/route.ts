import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          assets: true,
          contentGrids: true,
          videoScripts: true,
          metricoolReports: true,
        },
      },
    },
  });
  if (!project) {
    return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
  }
  return NextResponse.json(project);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const updated = await prisma.project.update({
      where: { id },
      data: {
        name: body.name !== undefined ? body.name : undefined,
        clientName: body.clientName !== undefined ? body.clientName : undefined,
        clientEmail: body.clientEmail !== undefined ? body.clientEmail : undefined,
        clientPhone: body.clientPhone !== undefined ? body.clientPhone : undefined,
        brandColor: body.brandColor !== undefined ? body.brandColor : undefined,
        logoUrl: body.logoUrl !== undefined ? body.logoUrl : undefined,
        driveFolderId: body.driveFolderId !== undefined ? body.driveFolderId : undefined,
        driveFolderName: body.driveFolderName !== undefined ? body.driveFolderName : undefined,
        driveFolderUrl: body.driveFolderUrl !== undefined ? body.driveFolderUrl : undefined,
        industry: body.industry !== undefined ? body.industry : undefined,
        monthlyPieceCount:
          body.monthlyPieceCount !== undefined
            ? Number(body.monthlyPieceCount) || 12
            : undefined,
        defaultCadence:
          body.defaultCadence !== undefined ? body.defaultCadence : undefined,
        pieceMix: body.pieceMix !== undefined ? body.pieceMix : undefined,
        pieceQuantities:
          body.pieceQuantities !== undefined ? body.pieceQuantities : undefined,
        metricoolBlogId:
          body.metricoolBlogId !== undefined ? body.metricoolBlogId : undefined,
        metricoolBrand:
          body.metricoolBrand !== undefined ? body.metricoolBrand : undefined,
        strategicFocus:
          body.strategicFocus !== undefined ? body.strategicFocus : undefined,
        brandManualUrl:
          body.brandManualUrl !== undefined ? body.brandManualUrl : undefined,
        websiteUrl:
          body.websiteUrl !== undefined ? body.websiteUrl : undefined,
        websiteContext:
          body.websiteContext !== undefined ? body.websiteContext : undefined,
        brandContext: body.brandContext !== undefined ? body.brandContext : undefined,
        brandGuidelines: body.brandGuidelines !== undefined ? body.brandGuidelines : undefined,
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/projects/[id] error:", error);
    return NextResponse.json(
      { error: "Error actualizando perfil del cliente" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.project.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/projects/[id] error:", error);
    return NextResponse.json(
      { error: "Error eliminando cliente" },
      { status: 500 }
    );
  }
}
