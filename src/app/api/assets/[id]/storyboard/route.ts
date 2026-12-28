import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  buildClientProfilePromptBlock,
  generateStoryboardWithAI,
  generateStoryboardSketchImage,
  getLastSketchImageError,
  MissingAiKeyError,
} from "@/lib/ai";
import { ensureClientWebsiteContext } from "@/lib/website";

export const maxDuration = 60;

const ACCENT_PALETTE = ["#FACC15", "#7E4CA5", "#00D294", "#C07EFF", "#A3E635"];

/**
 * Best-effort 3s metadata fetch for a Reference URL (TikTok/YouTube oEmbed or OG tags)
 * so the AI can understand the visual style/topic of the reference link.
 */
async function fetchReferenceMetadata(url: string): Promise<string> {
  if (!url || !url.startsWith("http")) return "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      if (/tiktok\.com/i.test(url)) {
        const res = await fetch(
          `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const j = (await res.json()) as { title?: string; author_name?: string };
          if (j.title) {
            return `Video de referencia en TikTok (${j.author_name || "creador"}): "${j.title}"`;
          }
        }
      } else if (/youtube\.com|youtu\.be/i.test(url)) {
        const res = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const j = (await res.json()) as { title?: string; author_name?: string };
          if (j.title) {
            return `Video de referencia en YouTube (${j.author_name || "canal"}): "${j.title}"`;
          }
        }
      }
      // Generic OpenGraph title/description fallback
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      if (res.ok) {
        const html = (await res.text()).slice(0, 15000);
        const ogTitle = html.match(
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
        )?.[1];
        const ogDesc = html.match(
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i
        )?.[1];
        const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
        const parts = [ogTitle || titleTag, ogDesc].filter(Boolean);
        if (parts.length > 0) return parts.join(" — ").slice(0, 350);
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // ignore timeout/network failures on external ref
  }
  return "";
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
      include: { project: true },
    });
    if (!asset) {
      return NextResponse.json({ error: "Pieza no encontrada" }, { status: 404 });
    }

    const existingCount = await prisma.storyboardFrame.count({
      where: { assetId: id },
    });

    // Mode 1: Real AI Storyboard Generation (auto-uses piece content + client profile + reference URL + optional enrichment!)
    if (body.mode === "AI_GENERATE") {
      const enrichmentNotes = String(body.brief || "").trim();
      const effectiveRefUrl = String(
        body.referenceUrl || asset.scriptReferences || ""
      ).trim();

      const [referenceContext, websiteContext] = await Promise.all([
        fetchReferenceMetadata(effectiveRefUrl),
        ensureClientWebsiteContext(asset.project),
      ]);

      const proposedBody = [
        asset.scriptBody,
        asset.description,
        asset.caption,
      ]
        .filter((s) => Boolean(s && s.trim()))
        .join("\n\n");

      const clientProfile = buildClientProfilePromptBlock({
        ...asset.project,
        websiteContext: websiteContext || asset.project.websiteContext,
      });

      const aiResult = await generateStoryboardWithAI(
        {
          number: 1,
          title: `${asset.title} (${asset.project.name})`,
          hook: asset.scriptHook || asset.title,
          body: proposedBody || asset.title,
          cta:
            asset.scriptCta ||
            asset.ctaText ||
            `Llamado a la acción claro para ${asset.project.name}`,
          references: effectiveRefUrl,
        },
        id,
        {
          clientProfile,
          enrichmentNotes,
          referenceContext,
        }
      );

      // Save reference URL (user-provided or AI-suggested)
      const finalRefUrl = effectiveRefUrl || aiResult.suggestedReferenceUrl;
      if (finalRefUrl && finalRefUrl !== asset.scriptReferences) {
        await prisma.asset.update({
          where: { id },
          data: { scriptReferences: finalRefUrl },
        });
      }

      // If replaceExisting is true, replace old frames cleanly
      let startIdx = existingCount;
      if (body.replaceExisting) {
        await prisma.storyboardFrame.deleteMany({ where: { assetId: id } });
        startIdx = 0;
      }

      const created = await Promise.all(
        aiResult.frames.map((f, idx) =>
          prisma.storyboardFrame.create({
            data: {
              assetId: id,
              orderIndex: startIdx + idx,
              sceneLabel: `ESCENA ${String(startIdx + idx + 1).padStart(2, "0")}`,
              section: f.section || "CUERPO",
              title: f.title,
              visualPrompt: f.visualPrompt,
              visualType: f.visualType || "PRESENTER",
              imageUrl: f.imageUrl || "",
              onScreenText: f.onScreenText || "",
              scriptText: f.scriptText || "",
              durationSec: Number(f.durationSec || 4),
              cameraNote: f.cameraNote || "Plano Medio",
              accentColor:
                f.accentColor ||
                ACCENT_PALETTE[(startIdx + idx) % ACCENT_PALETTE.length],
              notes: f.notes || "Generado por IA con bosquejo visual.",
            },
          })
        )
      );
      return NextResponse.json(
        {
          frames: created,
          suggestedReferenceUrl: aiResult.suggestedReferenceUrl,
        },
        { status: 201 }
      );
    }

    // Mode 2: Regenerate / Illustrate Real Sketch-Art for existing frames (all or single frameId)
    if (body.mode === "REGENERATE_SKETCHES") {
      const targetFrames = await prisma.storyboardFrame.findMany({
        where: body.frameId
          ? { id: String(body.frameId), assetId: id }
          : { assetId: id },
        orderBy: { orderIndex: "asc" },
      });

      if (targetFrames.length === 0) {
        return NextResponse.json(
          { error: "No hay escenas para ilustrar." },
          { status: 400 }
        );
      }

      const updated = [];
      for (const frame of targetFrames) {
        const imgUrl = await generateStoryboardSketchImage({
          assetId: id,
          sceneIndex: frame.orderIndex,
          sceneTitle: frame.title,
          visualPrompt: `${frame.visualPrompt}. Contexto de la pieza: ${asset.title}. Guion: ${frame.scriptText}`,
          cameraNote: frame.cameraNote || "Plano Medio",
          section: frame.section || "CUERPO",
        });

        if (!imgUrl) {
          const detail = getLastSketchImageError();
          return NextResponse.json(
            {
              error: detail
                ? `La IA no pudo generar la imagen del bosquejo (${detail}).`
                : "La IA no pudo generar la imagen del bosquejo. Verifica tu Gemini API Key en Integraciones.",
            },
            { status: 400 }
          );
        }

        const saved = await prisma.storyboardFrame.update({
          where: { id: frame.id },
          data: { imageUrl: imgUrl },
        });
        updated.push(saved);
      }

      return NextResponse.json({ ok: true, frames: updated });
    }

    // Mode 3: Manual Scene Creation (optional instant sketch if generateSketch !== false)
    let imageUrl = "";
    if (body.generateSketch) {
      try {
        imageUrl = await generateStoryboardSketchImage({
          assetId: id,
          sceneIndex: existingCount,
          sceneTitle: body.title || "Nueva Escena",
          visualPrompt: body.visualPrompt || body.title || "Escena comercial",
          cameraNote: body.cameraNote || "Plano Medio",
          section: body.section || "CUERPO",
        });
      } catch {
        imageUrl = "";
      }
    }

    const frame = await prisma.storyboardFrame.create({
      data: {
        assetId: id,
        orderIndex: existingCount,
        sceneLabel:
          body.sceneLabel || `ESCENA ${String(existingCount + 1).padStart(2, "0")}`,
        section: body.section || "CUERPO",
        title: body.title || "Nueva Escena",
        visualPrompt: body.visualPrompt || "",
        imageUrl,
        scriptText: body.scriptText || "",
        durationSec: Number(body.durationSec || 3),
        cameraNote: body.cameraNote || "Plano Medio",
        accentColor:
          body.accentColor ||
          ACCENT_PALETTE[existingCount % ACCENT_PALETTE.length],
        notes: body.notes || "",
      },
    });

    return NextResponse.json(frame, { status: 201 });
  } catch (error) {
    if (error instanceof MissingAiKeyError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("POST /api/assets/[id]/storyboard error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error guardando storyboard",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Reorder frames drag-and-drop
    if (Array.isArray(body.orderedIds)) {
      await Promise.all(
        body.orderedIds.map((frameId: string, idx: number) =>
          prisma.storyboardFrame.update({
            where: { id: frameId },
            data: {
              orderIndex: idx,
              sceneLabel: `ESCENA ${String(idx + 1).padStart(2, "0")}`,
            },
          })
        )
      );

      const frames = await prisma.storyboardFrame.findMany({
        where: { assetId: id },
        orderBy: { orderIndex: "asc" },
      });
      return NextResponse.json(frames);
    }

    // Update a single frame
    if (body.frameId) {
      const updated = await prisma.storyboardFrame.update({
        where: { id: body.frameId },
        data: {
          title: body.title,
          visualPrompt: body.visualPrompt,
          scriptText: body.scriptText,
          durationSec:
            body.durationSec !== undefined ? Number(body.durationSec) : undefined,
          cameraNote: body.cameraNote,
          notes: body.notes,
        },
      });
      return NextResponse.json(updated);
    }

    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  } catch (error) {
    console.error("PATCH /api/assets/[id]/storyboard error:", error);
    return NextResponse.json(
      { error: "Error actualizando storyboard" },
      { status: 500 }
    );
  }
}
