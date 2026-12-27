import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  fetchRecentGmailMessages,
  getGoogleRedirectUri,
  isCorporateEmail,
} from "@/lib/google-drive";
import { GoogleConfig, getIntegrationConfig } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const origin = new URL(request.url).origin;
    const { enabled, config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");
    const hasCredentials = Boolean(config.clientId && config.clientSecret);
    const connected = Boolean(enabled && config.accessToken && config.userEmail);
    const corporateValid = connected && isCorporateEmail(config.userEmail || "");

    return NextResponse.json({
      connected,
      corporateValid,
      userEmail: config.userEmail || "",
      hasCredentials,
      redirectUri: getGoogleRedirectUri(origin),
    });
  } catch (error) {
    console.error("GET /api/inbox/sync-gmail error:", error);
    return NextResponse.json(
      { error: "Error consultando estado de Gmail" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const res = await fetchRecentGmailMessages(15);
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error || "No se pudo sincronizar Gmail" },
        { status: 400 }
      );
    }

    const [existingMessages, assets] = await Promise.all([
      prisma.inboundMessage.findMany({
        where: { channel: "EMAIL_REPLY" },
        select: { senderContact: true, subject: true, rawContent: true },
      }),
      prisma.asset.findMany({
        include: { project: true },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    const existingKeys = new Set(
      existingMessages.map(
        (m) => `${m.senderContact.toLowerCase()}|${(m.subject || "").toLowerCase()}`
      )
    );

    let importedCount = 0;

    for (const mail of res.messages) {
      const dedupeKey = `${mail.senderEmail.toLowerCase()}|${mail.subject.toLowerCase()}`;
      if (existingKeys.has(dedupeKey)) continue;

      // Auto-match to an asset if subject/snippet mentions asset code, title, or client name
      const haystack = `${mail.subject} ${mail.snippet} ${mail.senderName}`.toLowerCase();
      const matchedAsset = assets.find(
        (a) =>
          (a.code && haystack.includes(a.code.toLowerCase())) ||
          (a.project.clientName &&
            haystack.includes(a.project.clientName.toLowerCase())) ||
          (a.title && haystack.includes(a.title.toLowerCase().slice(0, 18)))
      );

      await prisma.inboundMessage.create({
        data: {
          channel: "EMAIL_REPLY",
          senderName: mail.senderName,
          senderContact: mail.senderEmail,
          subject: mail.subject,
          rawContent: mail.snippet,
          status: "UNPROCESSED",
          assetId: matchedAsset?.id || null,
          createdAt: new Date(mail.receivedAt),
        },
      });
      existingKeys.add(dedupeKey);
      importedCount++;
    }

    return NextResponse.json({
      ok: true,
      importedCount,
      totalChecked: res.messages.length,
      accountEmail: res.accountEmail || "",
    });
  } catch (error) {
    console.error("POST /api/inbox/sync-gmail error:", error);
    return NextResponse.json(
      { ok: false, error: "Error sincronizando correos de Gmail" },
      { status: 500 }
    );
  }
}
