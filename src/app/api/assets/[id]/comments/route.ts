import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatTimecode } from "@/lib/constants";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const visibility = body.visibility === "INTERNAL" ? "INTERNAL" : "CLIENT";
    const authorRole = body.authorRole === "CLIENT" ? "CLIENT" : "TEAM";
    const timestampSec =
      typeof body.timestampSec === "number" ? body.timestampSec : null;
    const frameNumber =
      typeof body.frameNumber === "number"
        ? body.frameNumber
        : timestampSec !== null
        ? Math.round(timestampSec * 24)
        : null;

    const comment = await prisma.comment.create({
      data: {
        assetId: id,
        versionId: body.versionId || null,
        authorName: body.authorName || (authorRole === "CLIENT" ? "Cliente" : "Equipo Cranealo"),
        authorRole,
        visibility,
        source: body.source || "WEB",
        body: body.body,
        audioTranscript: body.audioTranscript || null,
        timestampSec,
        frameNumber,
        posX: typeof body.posX === "number" ? body.posX : null,
        posY: typeof body.posY === "number" ? body.posY : null,
        drawingData: body.drawingData
          ? typeof body.drawingData === "string"
            ? body.drawingData
            : JSON.stringify(body.drawingData)
          : null,
      },
      include: { version: true },
    });

    // Auto-convert client feedback (or explicitly requested notes) into Actionable To-Do!
    const shouldCreateTodo =
      body.autoCreateTodo !== false &&
      (authorRole === "CLIENT" || body.autoCreateTodo === true);

    let todo = null;
    if (shouldCreateTodo) {
      const tcSuffix =
        timestampSec !== null ? ` (${formatTimecode(timestampSec)})` : "";
      const cleanTitle =
        body.body.length > 78 ? `${body.body.slice(0, 75)}...` : body.body;

      todo = await prisma.todoItem.create({
        data: {
          assetId: id,
          commentId: comment.id,
          title: `${cleanTitle}${tcSuffix}`,
          assignee: body.assignee || "Mateo (Editor)",
          priority: authorRole === "CLIENT" ? "HIGH" : "MEDIUM",
          timestampSec,
        },
      });
    }

    return NextResponse.json({ ...comment, todo }, { status: 201 });
  } catch (error) {
    console.error("POST /api/assets/[id]/comments error:", error);
    return NextResponse.json({ error: "Error guardando comentario" }, { status: 500 });
  }
}
