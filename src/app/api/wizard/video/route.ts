import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateToken } from "@/lib/constants";
import {
  parseVideoScriptDoc,
  buildGoogleDocHtml,
  ParsedVideoScript,
} from "@/lib/wizard-engines";
import { generateStoryboardWithAI } from "@/lib/ai";
import { createGoogleDocInFolder } from "@/lib/google-drive";
import { runAutomationsForTrigger } from "@/lib/automations";
import { saveMediaFile } from "@/lib/storage";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      projectId,
      campaignName,
      monthLabel,
      cadence = "MENSUAL",
      platform = "IG_REELS",
      rawScript = "",
      videosInput,
    } = body;

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    }

    const parsedVideos: ParsedVideoScript[] =
      Array.isArray(videosInput) && videosInput.length > 0
        ? videosInput
        : parseVideoScriptDoc(rawScript);

    if (parsedVideos.length === 0) {
      return NextResponse.json(
        { error: "Agrega al menos un video con HOOK, CUERPO y CTA" },
        { status: 400 }
      );
    }

    const safeClient = project.name.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 28);
    const safeCampaign = (campaignName || "Guiones").replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 28);
    const docTitle = `Guiones ${project.name} — ${campaignName || "Campaña"} (${monthLabel || "2026"})`;

    const docHtml = buildGoogleDocHtml(
      project.name,
      campaignName || "Campaña de Videos",
      monthLabel || "Mes Actual",
      parsedVideos
    );

    // 1. Save backup export via Vercel Blob (prod) or local public/exports (dev) — never crashes on read-only FS
    const fileName = `Guion_${safeClient}_${safeCampaign}_${Date.now()}.html`;
    const storedExportUrl = await saveMediaFile({
      buffer: Buffer.from(docHtml, "utf-8"),
      fileName,
      folder: "exports",
      contentType: "text/html; charset=utf-8",
    });

    // 2. If Google Drive OAuth is connected, create REAL native Google Doc in client's folder!
    const realGoogleDoc = await createGoogleDocInFolder({
      folderId: project.driveFolderId || undefined,
      title: docTitle,
      htmlContent: docHtml,
    });

    const googleDocUrl = realGoogleDoc?.webViewLink || storedExportUrl || "";
    const syncStatus = realGoogleDoc ? "SYNCED_GOOGLE_DOCS" : "SYNCED_DRIVE_READY";

    const scriptDoc = await prisma.videoScriptDoc.create({
      data: {
        projectId: project.id,
        campaignName: campaignName || "Campaña de Videos",
        monthLabel: monthLabel || "Mes Actual",
        videoCount: parsedVideos.length,
        rawScript:
          rawScript ||
          parsedVideos
            .map(
              (v) =>
                `${v.title}\n\nHOOK\n${v.hook}\n\nCUERPO\n${v.body}\n\nCTA\n${v.cta}${
                  v.references ? `\n\nREFERENCIAS: ${v.references}` : ""
                }`
            )
            .join("\n\n---\n\n"),
        parsedVideosJson: JSON.stringify(parsedVideos),
        googleDocName: `${safeCampaign}_${monthLabel || "2026"}.gdoc`,
        googleDocUrl,
        syncStatus,
      },
    });

    // 3. Create grouped Asset cards in PREPRODUCTION under 1 shared batchId package
    const existingTotal = await prisma.asset.count();
    const batchId = `batch_vid_${Date.now()}`;
    const batchName = `${campaignName || "Entrega de Videos"} (${monthLabel || "2026"})`;
    const createdAssets = [];

    for (let i = 0; i < parsedVideos.length; i++) {
      const v = parsedVideos[i];
      const code = `N.º ${String(existingTotal + i + 1).padStart(2, "0")}`;

      const asset = await prisma.asset.create({
        data: {
          projectId: project.id,
          batchId,
          batchName,
          cadence,
          code,
          title: v.title || `VIDEO ${i + 1} - ${campaignName}`,
          description: realGoogleDoc
            ? `Google Doc real creado en Drive (${project.driveFolderName || project.name}).`
            : `Guion guardado listo para Drive (${project.driveFolderName || project.name}).`,
          type: "VIDEO",
          platform,
          stage: "PREPRODUCTION",
          storyboardStatus: "GENERATING",
          scriptHook: v.hook,
          scriptBody: v.body,
          scriptCta: v.cta,
          scriptReferences: v.references || "",
          googleDocUrl,
          caption: `${v.hook}\n\n${v.cta}`,
          ctaText: v.cta.slice(0, 60),
          magicToken: generateToken("crn"),
          approveToken: generateToken("apr"),
          versions: {
            create: {
              versionNumber: 1,
              fileUrl: "demo://reel-v2",
              thumbnailUrl: "/demo/carousel-v2.svg",
              mimeType: "video/mp4",
              durationSec: 15,
              fps: 24,
              notes: "Animática base creada desde guion Google Docs.",
            },
          },
        },
        include: { project: true, versions: true },
      });

      createdAssets.push(asset);
      await runAutomationsForTrigger("ASSET_CREATED_VIDEO", asset.id);

      // 4. Fire real async AI Storyboard + Sketch-Art Image generation in background
      const assetIdForJob = asset.id;
      const videoForJob = v;
      setTimeout(async () => {
        try {
          const { frames } = await generateStoryboardWithAI(
            videoForJob,
            assetIdForJob
          );
          await prisma.storyboardFrame.createMany({
            data: frames.map((f) => ({
              assetId: assetIdForJob,
              ...f,
            })),
          });
          await prisma.asset.update({
            where: { id: assetIdForJob },
            data: { storyboardStatus: "READY" },
          });
          await runAutomationsForTrigger("STORYBOARD_READY", assetIdForJob);
        } catch (err) {
          console.error("Background AI storyboard job error:", err);
          await prisma.asset.update({
            where: { id: assetIdForJob },
            data: { storyboardStatus: "ERROR" },
          });
        }
      }, 600 + i * 900);
    }

    return NextResponse.json(
      {
        ok: true,
        scriptDoc,
        realGoogleDoc: Boolean(realGoogleDoc),
        googleDocUrl,
        assets: createdAssets,
        driveFolder: project.driveFolderName || `Google Drive / ${project.name}`,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/wizard/video error:", error);
    return NextResponse.json(
      { error: "Error procesando wizard de video" },
      { status: 500 }
    );
  }
}
