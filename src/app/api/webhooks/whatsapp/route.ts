import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Meta WhatsApp Cloud API Webhook Verification (GET)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expected = process.env.WHATSAPP_VERIFY_TOKEN || "cranealo-webhook-verify-2026";
  if (mode === "subscribe" && token === expected && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return NextResponse.json({ status: "WhatsApp Webhook Active" });
}

// Inbound WhatsApp Webhook (Supports both real Meta Cloud API payloads & local Simulator payloads)
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Parse either Meta Cloud API structure or direct Simulator payload
    let senderName = body.senderName || "Cliente WhatsApp";
    let senderContact = body.senderContact || "+507 6812 4401";
    let type: "text" | "audio" | "button" = body.type || "text";
    let textContent = body.text || "";
    let audioDuration = body.audioDuration || 14;
    let transcript = body.transcript || "";
    let buttonReplyId = body.buttonReplyId || "";
    let assetId: string | null = body.assetId || null;

    // Real Meta WhatsApp Cloud API payload detection
    if (body.entry?.[0]?.changes?.[0]?.value?.messages?.[0]) {
      const value = body.entry[0].changes[0].value;
      const waMsg = value.messages[0];
      senderContact = waMsg.from || senderContact;
      senderName = value.contacts?.[0]?.profile?.name || senderName;

      if (waMsg.type === "interactive" && waMsg.interactive?.button_reply) {
        type = "button";
        buttonReplyId = waMsg.interactive.button_reply.id;
      } else if (waMsg.type === "audio") {
        type = "audio";
        textContent = "Nota de voz recibida vía WhatsApp Cloud API";
        transcript =
          "Audio recibido por WhatsApp Cloud API (conecta OPENAI_API_KEY para transcripción Whisper automática).";
      } else {
        type = "text";
        textContent = waMsg.text?.body || "";
      }
    }

    // Case 1: 1-Click Approval via WhatsApp Interactive Button
    if (type === "button" && buttonReplyId.startsWith("APPROVE:")) {
      const approveToken = buttonReplyId.replace("APPROVE:", "");
      const asset = await prisma.asset.findFirst({
        where: { OR: [{ approveToken }, { magicToken: approveToken }] },
        include: { project: true },
      });

      if (asset) {
        await prisma.asset.update({
          where: { id: asset.id },
          data: { stage: "APPROVED" },
        });

        await prisma.comment.create({
          data: {
            assetId: asset.id,
            authorName: asset.project.clientName,
            authorRole: "CLIENT",
            visibility: "CLIENT",
            source: "WHATSAPP_TEXT",
            body: "✓ Aprobado en 1 clic directamente desde botón interactivo de WhatsApp.",
            resolved: true,
          },
        });

        const lastNotif = await prisma.notificationLog.findFirst({
          where: { assetId: asset.id, channel: "WHATSAPP" },
          orderBy: { createdAt: "desc" },
        });
        if (lastNotif) {
          await prisma.notificationLog.update({
            where: { id: lastNotif.id },
            data: { status: "APPROVED_VIA_CLICK" },
          });
        }

        return NextResponse.json({
          ok: true,
          action: "APPROVED",
          assetId: asset.id,
        });
      }
    }

    // Match asset by ID or by client's most recent active asset in CLIENT_REVIEW
    let matchedAsset = assetId
      ? await prisma.asset.findUnique({
          where: { id: assetId },
          include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
        })
      : await prisma.asset.findFirst({
          where: { stage: "CLIENT_REVIEW" },
          orderBy: { updatedAt: "desc" },
          include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
        });

    const channel = type === "audio" ? "WHATSAPP_AUDIO" : "WHATSAPP_TEXT";
    const finalTranscript =
      type === "audio"
        ? transcript || textContent || "Transcripción automática de nota de voz recibida por WhatsApp."
        : null;

    const inbound = await prisma.inboundMessage.create({
      data: {
        projectId: matchedAsset?.projectId || null,
        assetId: matchedAsset?.id || null,
        channel,
        senderName,
        senderContact,
        rawContent:
          type === "audio"
            ? `Nota de voz (${audioDuration}s) — WhatsApp`
            : textContent,
        audioDuration: type === "audio" ? audioDuration : null,
        transcript: finalTranscript,
        status: body.autoConvert && matchedAsset ? "CONVERTED" : "UNPROCESSED",
      },
    });

    // Optional instant auto-anchor & To-Do creation if requested
    let createdComment = null;
    let createdTodo = null;
    if (body.autoConvert && matchedAsset) {
      const commentBody = finalTranscript || textContent;
      createdComment = await prisma.comment.create({
        data: {
          assetId: matchedAsset.id,
          versionId: matchedAsset.versions[0]?.id || null,
          authorName: senderName,
          authorRole: "CLIENT",
          visibility: "CLIENT",
          source: channel,
          body: commentBody,
          audioTranscript: finalTranscript,
        },
      });
      createdTodo = await prisma.todoItem.create({
        data: {
          assetId: matchedAsset.id,
          commentId: createdComment.id,
          title:
            commentBody.length > 78
              ? `${commentBody.slice(0, 75)}...`
              : commentBody,
          assignee: "Mateo (Editor)",
          priority: "HIGH",
        },
      });
    }

    return NextResponse.json(
      { ok: true, inbound, comment: createdComment, todo: createdTodo },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/webhooks/whatsapp error:", error);
    return NextResponse.json(
      { error: "Error procesando webhook de WhatsApp" },
      { status: 500 }
    );
  }
}
