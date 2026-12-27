import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const msg = await prisma.inboundMessage.findUnique({ where: { id } });
    if (!msg) {
      return NextResponse.json({ error: "Mensaje no encontrado" }, { status: 404 });
    }

    const targetAssetId = body.assetId || msg.assetId;
    if (!targetAssetId) {
      return NextResponse.json(
        { error: "Selecciona una pieza para asociar este mensaje" },
        { status: 400 }
      );
    }

    const asset = await prisma.asset.findUnique({
      where: { id: targetAssetId },
      include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
    });

    if (!asset) {
      return NextResponse.json({ error: "Pieza no encontrada" }, { status: 404 });
    }

    const textBody = msg.transcript || msg.rawContent;
    const timestampSec =
      typeof body.timestampSec === "number" ? body.timestampSec : null;

    // 1. Anchor to the active version's comment thread
    const comment = await prisma.comment.create({
      data: {
        assetId: asset.id,
        versionId: asset.versions[0]?.id || null,
        authorName: msg.senderName,
        authorRole: "CLIENT",
        visibility: "CLIENT",
        source: msg.channel,
        body: textBody,
        audioTranscript: msg.channel === "WHATSAPP_AUDIO" ? msg.transcript : null,
        timestampSec,
        frameNumber: timestampSec !== null ? Math.round(timestampSec * 24) : null,
      },
    });

    // 2. Auto-convert into Actionable To-Do
    const cleanTitle =
      textBody.length > 78 ? `${textBody.slice(0, 75)}...` : textBody;

    const todo = await prisma.todoItem.create({
      data: {
        assetId: asset.id,
        commentId: comment.id,
        title: cleanTitle,
        assignee: body.assignee || "Mateo (Editor)",
        priority: "HIGH",
        timestampSec,
      },
    });

    // 3. Mark inbound message as CONVERTED
    const updatedMsg = await prisma.inboundMessage.update({
      where: { id },
      data: {
        assetId: asset.id,
        projectId: asset.projectId,
        status: "CONVERTED",
      },
    });

    return NextResponse.json({
      ok: true,
      message: updatedMsg,
      comment,
      todo,
    });
  } catch (error) {
    console.error("POST /api/inbox/[id]/convert error:", error);
    return NextResponse.json(
      { error: "Error convirtiendo mensaje a tarea" },
      { status: 500 }
    );
  }
}
