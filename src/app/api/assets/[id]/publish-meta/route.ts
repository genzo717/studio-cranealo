import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publishToMetaOfficial } from "@/lib/meta";
import { stageLocalFileToPublicHttps } from "@/lib/metricool";

function isLocalOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|0\.0\.0\.0)(:\d+)?$/i.test(
    origin
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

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

    const publishInstagram = Boolean(body.instagram);
    const publishFacebook = Boolean(body.facebook);
    if (!publishInstagram && !publishFacebook) {
      return NextResponse.json(
        { ok: false, error: "Selecciona Instagram y/o Facebook para publicar." },
        { status: 400 }
      );
    }

    const origin = new URL(request.url).origin;
    const latestVersion = asset.versions[0];

    let rawMediaList: string[] = [];
    if (latestVersion?.mediaUrlsJson) {
      try {
        const parsed = JSON.parse(latestVersion.mediaUrlsJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          rawMediaList = parsed.filter((u): u is string => typeof u === "string");
        }
      } catch {
        // ignore
      }
    }
    if (rawMediaList.length === 0 && latestVersion?.fileUrl) {
      rawMediaList = [latestVersion.fileUrl];
    }

    const realMediaList = rawMediaList.filter(
      (u) => !u.startsWith("demo://") && !u.toLowerCase().endsWith(".svg")
    );

    const publicMediaUrls: string[] = [];
    for (const item of realMediaList) {
      if (/^https?:\/\/(?!localhost|127\.0\.0\.1|192\.168\.|10\.)/i.test(item)) {
        publicMediaUrls.push(item);
      } else if (item.startsWith("/api/uploads/") || item.startsWith("/uploads/")) {
        if (!isLocalOrigin(origin)) {
          publicMediaUrls.push(
            `${origin}${item.replace("/uploads/", "/api/uploads/")}`
          );
        } else {
          const staged = await stageLocalFileToPublicHttps(item);
          if (!staged.ok || !staged.publicUrl) {
            return NextResponse.json(
              {
                ok: false,
                error:
                  staged.error ||
                  "No se pudo subir temporalmente el archivo para Meta API.",
              },
              { status: 400 }
            );
          }
          publicMediaUrls.push(staged.publicUrl);
        }
      }
    }

    const result = await publishToMetaOfficial({
      pageId: body.pageId || asset.project.metaPageId,
      igAccountId: body.igAccountId || asset.project.metaIgAccountId,
      caption: body.caption || asset.caption || asset.title,
      mediaUrls: publicMediaUrls,
      isVideo: asset.type === "VIDEO",
      publishInstagram,
      publishFacebook,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: 400 }
      );
    }

    await prisma.asset.update({
      where: { id },
      data: { stage: "PUBLISHED" },
    });

    return NextResponse.json({
      ok: true,
      results: result.results,
      warning: result.error,
    });
  } catch (error) {
    console.error("POST /api/assets/[id]/publish-meta error:", error);
    return NextResponse.json(
      { ok: false, error: "Error publicando vía Meta Graph API" },
      { status: 500 }
    );
  }
}
