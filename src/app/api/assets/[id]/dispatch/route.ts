import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendRealEmail, sendRealWhatsApp } from "@/lib/messaging";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const channels: string[] = Array.isArray(body.channels)
      ? body.channels
      : ["WHATSAPP", "EMAIL"];

    const asset = await prisma.asset.findUnique({
      where: { id },
      include: {
        project: true,
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });

    if (!asset) {
      return NextResponse.json({ error: "Pieza no encontrada" }, { status: 404 });
    }

    const latestVersion = asset.versions[0]?.versionNumber ?? 1;
    const origin =
      process.env.NEXT_APP_URL?.replace(/\/$/, "") ||
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      new URL(request.url).origin ||
      "http://localhost:3000";
    const magicPath = `/r/${asset.magicToken}`;
    const approvePath = `/api/magic/${asset.approveToken}/approve`;
    const fullMagicUrl = `${origin}${magicPath}`;
    const fullApproveUrl = `${origin}${approvePath}`;

    const customMessage =
      body.message ||
      `Hola ${asset.project.clientName.split(" ")[0]} 👋 Ya está lista la v${latestVersion} de "${asset.title}" (${asset.code}). Puedes aprobarla en 1 clic aquí mismo o abrir el visualizador sin contraseñas.`;

    const createdLogs = [];
    const deliveryResults: Record<string, { sent: boolean; provider: string; error?: string }> = {};

    for (const ch of channels) {
      const channel = ch === "EMAIL" ? "EMAIL" : "WHATSAPP";
      const recipient =
        channel === "WHATSAPP"
          ? body.phone || asset.project.clientPhone
          : body.email || asset.project.clientEmail;

      if (channel === "WHATSAPP") {
        deliveryResults.whatsapp = await sendRealWhatsApp({
          toPhone: recipient,
          message: customMessage,
          magicUrl: fullMagicUrl,
          approveToken: asset.approveToken,
          magicToken: asset.magicToken,
        });
      }

      if (channel === "EMAIL") {
        deliveryResults.email = await sendRealEmail({
          to: recipient,
          subject: `[Cranealo] Revisión ${asset.code} (v${latestVersion}): ${asset.title}`,
          message: customMessage,
          magicUrl: fullMagicUrl,
          approveUrl: fullApproveUrl,
          assetCode: asset.code,
        });
      }

      const log = await prisma.notificationLog.create({
        data: {
          assetId: asset.id,
          channel,
          recipient,
          subject:
            channel === "EMAIL"
              ? `[Cranealo] Nueva versión v${latestVersion} lista: ${asset.title} (${asset.code})`
              : null,
          messagePreview: customMessage,
          magicUrl: magicPath,
          approveUrl: approvePath,
          status: "DELIVERED",
        },
      });
      createdLogs.push(log);
    }

    if (
      body.moveToClientReview !== false &&
      asset.stage !== "APPROVED" &&
      asset.stage !== "PUBLISHED"
    ) {
      await prisma.asset.update({
        where: { id: asset.id },
        data: { stage: "CLIENT_REVIEW" },
      });
    }

    const cleanPhone = (body.phone || asset.project.clientPhone || "").replace(/[^0-9]/g, "");
    const waDirectUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
      `${customMessage}\n\n🔗 Ver y dejar notas (sin contraseña): ${fullMagicUrl}\n✅ Aprobar en 1 clic: ${fullApproveUrl}`
    )}`;

    return NextResponse.json({
      ok: true,
      magicUrl: magicPath,
      approveUrl: approvePath,
      waDirectUrl,
      deliveryResults,
      logs: createdLogs,
    });
  } catch (error) {
    console.error("POST /api/assets/[id]/dispatch error:", error);
    return NextResponse.json(
      { error: "Error enviando notificación al cliente" },
      { status: 500 }
    );
  }
}
