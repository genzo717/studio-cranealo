import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runAutomationsForTrigger } from "@/lib/automations";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  try {
    const { batchId } = await params;
    const body = await request.json();

    if (body.stage) {
      const batchAssets = await prisma.asset.findMany({
        where: { batchId },
        select: { id: true },
      });

      await prisma.asset.updateMany({
        where: { batchId },
        data: { stage: body.stage },
      });

      if (body.stage === "DIRECTION" || body.stage === "APPROVED") {
        const trigger =
          body.stage === "DIRECTION" ? "STAGE_DIRECTION" : "STAGE_APPROVED";
        for (const a of batchAssets) {
          await runAutomationsForTrigger(trigger, a.id);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PATCH /api/batches/[batchId] error:", error);
    return NextResponse.json(
      { error: "Error actualizando paquete" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  try {
    const { batchId } = await params;
    await prisma.asset.deleteMany({ where: { batchId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/batches/[batchId] error:", error);
    return NextResponse.json(
      { error: "Error eliminando paquete" },
      { status: 500 }
    );
  }
}
