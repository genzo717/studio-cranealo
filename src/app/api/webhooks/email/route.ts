import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function stripQuotedEmail(raw: string): string {
  const lines = raw.split("\n");
  const clean: string[] = [];
  for (const line of lines) {
    if (
      line.trim().startsWith(">") ||
      /^On .+ wrote:$/i.test(line.trim()) ||
      /^El .+ escribió:$/i.test(line.trim())
    ) {
      break;
    }
    clean.push(line);
  }
  return clean.join("\n").trim() || raw.trim();
}

// Inbound Email Reply-To Webhook (Resend / Postmark / SendGrid / Simulator)
export async function POST(request: Request) {
  try {
    const body = await request.json();

    const senderName = body.senderName || body.fromName || "Cliente Email";
    const senderContact = body.senderContact || body.from || "cliente@empresa.com";
    const subject = body.subject || "Re: Revisión de pieza";
    const rawText = body.text || body.TextBody || body.rawContent || "";
    const parsedText = stripQuotedEmail(rawText);

    // Match asset either by explicit assetId or by code in subject (e.g. "N.º 01")
    let matchedAsset = body.assetId
      ? await prisma.asset.findUnique({
          where: { id: body.assetId },
          include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
        })
      : null;

    if (!matchedAsset) {
      const codeMatch = subject.match(/N\.º\s*\d+/i);
      if (codeMatch) {
        matchedAsset = await prisma.asset.findFirst({
          where: { code: codeMatch[0] },
          include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
        });
      }
    }

    if (!matchedAsset) {
      matchedAsset = await prisma.asset.findFirst({
        where: { stage: "CLIENT_REVIEW" },
        orderBy: { updatedAt: "desc" },
        include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
      });
    }

    const shouldAutoAnchor = body.autoAnchor !== false && Boolean(matchedAsset);

    const inbound = await prisma.inboundMessage.create({
      data: {
        projectId: matchedAsset?.projectId || null,
        assetId: matchedAsset?.id || null,
        channel: "EMAIL_REPLY",
        senderName,
        senderContact,
        subject,
        rawContent: parsedText,
        status: shouldAutoAnchor ? "CONVERTED" : "UNPROCESSED",
      },
    });

    // Email Reply-To auto-anchors directly into the active version's comment thread + To-Do!
    let comment = null;
    let todo = null;
    if (shouldAutoAnchor && matchedAsset) {
      comment = await prisma.comment.create({
        data: {
          assetId: matchedAsset.id,
          versionId: matchedAsset.versions[0]?.id || null,
          authorName: senderName,
          authorRole: "CLIENT",
          visibility: "CLIENT",
          source: "EMAIL_REPLY",
          body: parsedText,
        },
      });

      todo = await prisma.todoItem.create({
        data: {
          assetId: matchedAsset.id,
          commentId: comment.id,
          title:
            parsedText.length > 78
              ? `${parsedText.slice(0, 75)}...`
              : parsedText,
          assignee: "Mateo (Editor)",
          priority: "HIGH",
        },
      });
    }

    return NextResponse.json(
      { ok: true, inbound, comment, todo },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/webhooks/email error:", error);
    return NextResponse.json(
      { error: "Error procesando Reply-To de Email" },
      { status: 500 }
    );
  }
}
