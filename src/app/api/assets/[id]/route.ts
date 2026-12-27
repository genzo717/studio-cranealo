import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runAutomationsForTrigger } from "@/lib/automations";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const asset = await prisma.asset.findUnique({
    where: { id },
    include: {
      project: true,
      versions: { orderBy: { versionNumber: "desc" } },
      comments: {
        orderBy: { createdAt: "desc" },
        include: { todo: true, version: true },
      },
      todos: {
        orderBy: [{ completed: "asc" }, { createdAt: "desc" }],
      },
      storyboardFrames: {
        orderBy: { orderIndex: "asc" },
      },
      notifications: {
        orderBy: { createdAt: "desc" },
      },
      inboundMessages: {
        orderBy: { createdAt: "desc" },
      },
      assignments: {
        include: { member: true },
      },
    },
  });

  if (!asset) {
    return NextResponse.json({ error: "Pieza no encontrada" }, { status: 404 });
  }

  const siblingAssets = asset.batchId
    ? await prisma.asset.findMany({
        where: { batchId: asset.batchId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          code: true,
          title: true,
          type: true,
          platform: true,
          stage: true,
          storyboardStatus: true,
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
            select: { fileUrl: true, thumbnailUrl: true },
          },
        },
      })
    : [];

  return NextResponse.json({ ...asset, siblingAssets });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const data: Record<string, unknown> = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.description !== undefined) data.description = body.description;
    if (body.stage !== undefined) data.stage = body.stage;
    if (body.platform !== undefined) data.platform = body.platform;
    if (body.caption !== undefined) data.caption = body.caption;
    if (body.ctaText !== undefined) data.ctaText = body.ctaText;
    if (body.scriptReferences !== undefined) {
      data.scriptReferences = String(body.scriptReferences || "").trim();
    }
    if (body.position !== undefined) data.position = body.position;
    if (body.scheduledAt !== undefined) {
      data.scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
    }

    const updated = await prisma.asset.update({
      where: { id },
      data,
      include: {
        project: true,
        versions: { orderBy: { versionNumber: "desc" } },
        assignments: { include: { member: true } },
      },
    });

    if (body.stage === "DIRECTION") {
      await runAutomationsForTrigger("STAGE_DIRECTION", id);
    } else if (body.stage === "APPROVED") {
      await runAutomationsForTrigger("STAGE_APPROVED", id);
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/assets/[id] error:", error);
    return NextResponse.json({ error: "Error actualizando pieza" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.asset.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/assets/[id] error:", error);
    return NextResponse.json({ error: "Error eliminando pieza" }, { status: 500 });
  }
}
