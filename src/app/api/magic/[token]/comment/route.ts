import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatTimecode } from "@/lib/constants";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const body = await request.json();

    const asset = await prisma.asset.findUnique({
      where: { magicToken: token },
      include: {
        project: true,
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });

    if (!asset) {
      return NextResponse.json({ error: "Enlace inválido" }, { status: 404 });
    }

    const timestampSec =
      typeof body.timestampSec === "number" ? body.timestampSec : null;
    const frameNumber =
      timestampSec !== null ? Math.round(timestampSec * 24) : null;

    const comment = await prisma.comment.create({
      data: {
        assetId: asset.id,
        versionId: body.versionId || asset.versions[0]?.id || null,
        authorName: body.authorName || asset.project.clientName,
        authorRole: "CLIENT",
        visibility: "CLIENT",
        source: "WEB",
        body: body.body,
        timestampSec,
        frameNumber,
        posX: typeof body.posX === "number" ? body.posX : null,
        posY: typeof body.posY === "number" ? body.posY : null,
        drawingData: body.drawingData
          ? JSON.stringify(body.drawingData)
          : null,
      },
    });

    // Automatically convert client feedback to an Actionable To-Do for the creative team!
    const tcSuffix =
      timestampSec !== null ? ` (${formatTimecode(timestampSec)})` : "";
    const cleanTitle =
      body.body.length > 78 ? `${body.body.slice(0, 75)}...` : body.body;

    const todo = await prisma.todoItem.create({
      data: {
        assetId: asset.id,
        commentId: comment.id,
        title: `${cleanTitle}${tcSuffix}`,
        assignee: "Mateo (Editor)",
        priority: "HIGH",
        timestampSec,
      },
    });

    return NextResponse.json({ ...comment, todo }, { status: 201 });
  } catch (error) {
    console.error("POST /api/magic/[token]/comment error:", error);
    return NextResponse.json(
      { error: "Error enviando comentario" },
      { status: 500 }
    );
  }
}
