import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  schedulePostToMetricool,
  stageLocalFileToPublicHttps,
} from "@/lib/metricool";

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

    const providers: Array<"instagram" | "facebook" | "linkedin" | "tiktok"> =
      Array.isArray(body.providers) && body.providers.length > 0
        ? body.providers
        : ["instagram"];

    const publicationDateIso =
      body.publicationDate || new Date(Date.now() + 3600_000).toISOString().slice(0, 19);

    const origin = new URL(request.url).origin;
    const latestVersion = asset.versions[0];

    // Collect all media URLs (supports single image, video, and multi-slide carousels)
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

    // Filter out placeholder demo:// or .svg files (Metricool requires JPG/PNG/WEBP/MP4)
    const realMediaList = rawMediaList.filter(
      (u) => !u.startsWith("demo://") && !u.toLowerCase().endsWith(".svg")
    );

    if (
      realMediaList.length === 0 &&
      (providers.includes("instagram") || providers.includes("tiktok"))
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Instagram y TikTok requieren una imagen (JPG/PNG) o video (MP4) real. Sube el arte final primero con 'Subir Arte / Carrusel / Video'.",
        },
        { status: 400 }
      );
    }

    const publicMediaUrls: string[] = [];
    for (const item of realMediaList) {
      if (
        /^https?:\/\/(?!localhost|127\.0\.0\.1|192\.168\.|10\.)/i.test(item)
      ) {
        publicMediaUrls.push(item);
      } else if (
        item.startsWith("/api/uploads/") ||
        item.startsWith("/uploads/")
      ) {
        if (!isLocalOrigin(origin)) {
          publicMediaUrls.push(
            `${origin}${item.replace("/uploads/", "/api/uploads/")}`
          );
        } else {
          // Localhost mode: stage the file on a 1-hour public HTTPS host so Metricool can ingest it
          const staged = await stageLocalFileToPublicHttps(item);
          if (!staged.ok || !staged.publicUrl) {
            return NextResponse.json(
              {
                ok: false,
                error:
                  staged.error ||
                  "No se pudo subir el archivo temporalmente para Metricool.",
              },
              { status: 400 }
            );
          }
          publicMediaUrls.push(staged.publicUrl);
        }
      }
    }

    const result = await schedulePostToMetricool({
      blogId: body.blogId || asset.project.metricoolBlogId,
      text: body.caption || asset.caption || asset.title,
      mediaUrls: publicMediaUrls,
      publicationDateIso,
      timezone: body.timezone || "America/Panama",
      providers,
      isVideo: asset.type === "VIDEO",
    });

    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }

    await prisma.asset.update({
      where: { id },
      data: {
        stage: "PUBLISHED",
        scheduledAt: new Date(publicationDateIso),
      },
    });

    return NextResponse.json({
      ok: true,
      scheduledAt: publicationDateIso,
      mediaCount: publicMediaUrls.length,
      data: result.data,
    });
  } catch (error) {
    console.error("POST /api/assets/[id]/schedule-metricool error:", error);
    return NextResponse.json(
      { error: "Error programando en Metricool" },
      { status: 500 }
    );
  }
}
