import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

async function approveByToken(token: string, channel = "ONE_CLICK_LINK") {
  const asset = await prisma.asset.findFirst({
    where: {
      OR: [{ approveToken: token }, { magicToken: token }],
    },
    include: { project: true },
  });

  if (!asset) return null;

  const updated = await prisma.asset.update({
    where: { id: asset.id },
    data: { stage: "APPROVED" },
  });

  // Update most recent notification log to APPROVED_VIA_CLICK
  const lastNotif = await prisma.notificationLog.findFirst({
    where: { assetId: asset.id },
    orderBy: { createdAt: "desc" },
  });

  if (lastNotif) {
    await prisma.notificationLog.update({
      where: { id: lastNotif.id },
      data: { status: "APPROVED_VIA_CLICK" },
    });
  }

  // Record approval comment in client thread
  await prisma.comment.create({
    data: {
      assetId: asset.id,
      authorName: asset.project.clientName,
      authorRole: "CLIENT",
      visibility: "CLIENT",
      source: channel === "WHATSAPP" ? "WHATSAPP_TEXT" : channel === "EMAIL" ? "EMAIL_REPLY" : "WEB",
      body: `✓ Pieza aprobada en 1 clic (${channel === "WHATSAPP" ? "desde botón WhatsApp" : channel === "EMAIL" ? "desde botón Email" : "desde enlace mágico"}). Lista para entrega/publicación.`,
      resolved: true,
    },
  });

  return updated;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    let channel = "WEB";
    try {
      const body = await request.json();
      if (body?.channel) channel = body.channel;
    } catch {
      // empty body is valid
    }

    const updated = await approveByToken(token, channel);
    if (!updated) {
      return NextResponse.json({ error: "Token inválido" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      assetId: updated.id,
      stage: updated.stage,
      message: "Pieza aprobada con éxito",
    });
  } catch (error) {
    console.error("POST /api/magic/[token]/approve error:", error);
    return NextResponse.json({ error: "Error aprobando pieza" }, { status: 500 });
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const updated = await approveByToken(token, "EMAIL");
  if (!updated) {
    return NextResponse.json({ error: "Enlace inválido" }, { status: 404 });
  }
  const url = new URL(`/r/${updated.magicToken}?approved=1`, request.url);
  return NextResponse.redirect(url);
}
