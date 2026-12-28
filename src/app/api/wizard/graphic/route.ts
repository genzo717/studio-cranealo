import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateToken } from "@/lib/constants";
import {
  buildPromedFormatCsv,
  GridRow,
  EphemerisItem,
} from "@/lib/wizard-engines";
import {
  buildClientProfilePromptBlock,
  generateGraphicGridWithAI,
  MissingAiKeyError,
} from "@/lib/ai";
import { getOrSyncPreviousMonthMetricoolInsights } from "@/lib/metricool";
import { ensureClientWebsiteContext } from "@/lib/website";
import {
  createGoogleSheetInFolder,
  listClientDriveHistory,
} from "@/lib/google-drive";
import { runAutomationsForTrigger } from "@/lib/automations";
import { saveMediaFile } from "@/lib/storage";

export const maxDuration = 60;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action = "PROPOSE", projectId } = body;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        metricoolReports: { orderBy: { createdAt: "desc" }, take: 1 },
        contentGrids: { orderBy: { createdAt: "desc" }, take: 2 },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    }

    // ACTION 1: Generate Assisted Proposal with Real AI + Real Drive History + Metricool
    if (action === "PROPOSE") {
      const monthLabel = body.monthLabel || "Diciembre 2026";
      const horizonDays = Number(body.horizonDays || 30);
      const targetCount = Number(
        body.targetCount || project.monthlyPieceCount || (horizonDays === 15 ? 8 : 12)
      );
      const selectedEphemeris: EphemerisItem[] = Array.isArray(body.selectedEphemeris)
        ? body.selectedEphemeris
        : [];
      const hasPassedMetricool = Boolean(
        body.metricoolInsights && String(body.metricoolInsights).trim().length > 40
      );

      // Run context lookups in parallel with tight timeouts so we never waste time before calling the LLM!
      const [mcSync, driveFiles, websiteContext] = await Promise.all([
        project.metricoolBlogId && !hasPassedMetricool
          ? withTimeout(
              getOrSyncPreviousMonthMetricoolInsights(project.id),
              4000,
              null
            )
          : Promise.resolve(null),
        project.driveFolderId
          ? withTimeout(listClientDriveHistory(project.driveFolderId), 3000, [])
          : Promise.resolve([]),
        withTimeout(
          ensureClientWebsiteContext(project),
          3500,
          project.websiteContext || ""
        ),
      ]);

      const liveMetricoolInsights =
        mcSync?.ok && mcSync.topInsights ? mcSync.topInsights : "";

      const metricoolInsights =
        [liveMetricoolInsights, body.metricoolInsights]
          .filter((s) => Boolean(s && String(s).trim()))
          .join("\n\n") ||
        project.metricoolReports[0]?.topInsights ||
        "Priorizar carruseles con fotos reales, Reels cortos y presencia en LinkedIn.";

      // Read real files from client's Google Drive folder if connected!
      let driveHistoryLines: string[] = project.contentGrids.map(
        (g) => `- Parrilla previa en sistema: ${g.title} (${g.monthLabel})`
      );
      if (driveFiles.length > 0) {
        driveHistoryLines = [
          ...driveHistoryLines,
          ...driveFiles.map((f) => `- Archivo en Google Drive: ${f.name}`),
        ];
      }

      const fullGuidelines = buildClientProfilePromptBlock({
        ...project,
        websiteContext: websiteContext || project.websiteContext,
      });

      const aiGrid = await generateGraphicGridWithAI({
        clientName: project.name.split("—")[0].trim(),
        monthLabel,
        horizonDays,
        targetCount,
        clientTopics: body.clientTopics || "",
        selectedEphemeris,
        creativeNotes: body.creativeNotes || "",
        metricoolInsights,
        brandGuidelines: fullGuidelines,
        driveHistoryContext: driveHistoryLines.join("\n"),
      });

      return NextResponse.json({
        ok: true,
        aiUsed: aiGrid.aiUsed,
        provider: aiGrid.provider || "LOCAL",
        rows: aiGrid.rows,
        objective: aiGrid.objective,
        metricoolLearnings: metricoolInsights,
        brandFeedbackRules: project.brandGuidelines,
      });
    }

    // ACTION 2: Save ContentGrid -> Create REAL Google Sheet in Client's Drive Folder + Create Week-1 Board Assets
    if (action === "SAVE") {
      const monthLabel = body.monthLabel || "Diciembre 2026";
      const horizonDays = Number(body.horizonDays || 30);
      const rows: GridRow[] = Array.isArray(body.rows) ? body.rows : [];
      const ephemeris: EphemerisItem[] = Array.isArray(body.ephemeris)
        ? body.ephemeris
        : [];
      const title =
        body.title ||
        `PLAN ESTRATÉGICO DE CONTENIDO ORGÁNICO — ${monthLabel.toUpperCase()} ${project.name
          .split("—")[0]
          .trim()
          .toUpperCase()}`;

      const csvContent = buildPromedFormatCsv({
        title,
        monthLabel,
        objective: body.objective || "",
        keyDates: ephemeris.map((e) => `${e.fecha} ${e.evento}`).join(" · "),
        metricoolLearnings: body.metricoolLearnings || "",
        clientRequests: body.clientRequests || "",
        brandFeedbackRules: body.brandFeedbackRules || project.brandGuidelines || "",
        pendingConfirmations: body.pendingConfirmations || "",
        rows,
        ephemeris,
      });

      const safeClient = project.name.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 24);
      const safeMonth = monthLabel.replace(/[^a-zA-Z0-9]+/g, "_");
      const csvFileName = `Parrilla_${safeClient}_${safeMonth}_${Date.now()}.csv`;

      // Save CSV backup via Vercel Blob (prod) or local public/exports (dev) — never crashes on read-only FS
      const storedExportUrl = await saveMediaFile({
        buffer: Buffer.from(csvContent, "utf-8"),
        fileName: csvFileName,
        folder: "exports",
        contentType: "text/csv; charset=utf-8",
      });

      // Create REAL native Google Sheet in client's Drive folder if connected!
      const realGoogleSheet = await createGoogleSheetInFolder({
        folderId: project.driveFolderId || undefined,
        title: `Parrilla ${project.name} — ${monthLabel}`,
        csvContent,
      });

      const googleSheetUrl =
        realGoogleSheet?.webViewLink || storedExportUrl || "";
      const syncStatus = realGoogleSheet
        ? "SYNCED_GOOGLE_SHEETS"
        : "SYNCED_DRIVE_READY";

      const grid = await prisma.contentGrid.create({
        data: {
          projectId: project.id,
          title,
          monthLabel,
          horizonDays,
          objective: body.objective || "",
          keyDates: ephemeris.map((e) => `${e.fecha} ${e.evento}`).join(" · "),
          metricoolLearnings: body.metricoolLearnings || "",
          clientRequests: body.clientRequests || "",
          brandFeedbackRules:
            body.brandFeedbackRules || project.brandGuidelines || "",
          pendingConfirmations: body.pendingConfirmations || "",
          rowsJson: JSON.stringify(rows),
          ephemerisJson: JSON.stringify(ephemeris),
          googleSheetName: `Parrilla_${safeClient}_${safeMonth}.gsheet`,
          googleSheetUrl,
          syncStatus,
        },
      });

      const createCount = Math.min(rows.length, Number(body.createBoardCount ?? rows.length));
      const cadence = String(
        body.cadence ||
          (horizonDays <= 7 ? "SEMANAL" : horizonDays <= 15 ? "BISEMANAL" : "MENSUAL")
      );
      const batchId = `batch_mix_${Date.now()}`;
      const batchName = `Parrilla Mixta · ${monthLabel} (${project.name.split("—")[0].trim()})`;
      const existingTotal = await prisma.asset.count();
      const createdAssets = [];

      for (let i = 0; i < createCount; i++) {
        const r = rows[i];
        const fmtLower = r.formato.toLowerCase();
        const isVideoRow =
          fmtLower.includes("video") || fmtLower.includes("reel");
        const isStoryRow = fmtLower.includes("stor") || fmtLower.includes("historia");
        const isCarouselRow = fmtLower.includes("carrusel");
        const isLinkedInOnly =
          r.canales.trim().toUpperCase() === "LI" ||
          r.canales.trim().toUpperCase() === "LINKEDIN";

        const platform = isVideoRow || isStoryRow
          ? "IG_REELS"
          : isLinkedInOnly
          ? "LINKEDIN"
          : "IG_FEED";

        const defaultPreviewUrl = isVideoRow
          ? "demo://reel-v2"
          : isStoryRow
          ? "/demo/story-vertical.svg"
          : isCarouselRow
          ? "/demo/carousel-v2.svg"
          : "/demo/square-post.svg";

        const asset = await prisma.asset.create({
          data: {
            projectId: project.id,
            contentGridId: grid.id,
            batchId,
            batchName,
            cadence,
            code: `N.º ${String(existingTotal + i + 1).padStart(2, "0")}`,
            title: `${r.formato}: ${r.tema}`,
            description: `Pilar: ${r.pilar} · Fecha: ${r.fecha} (${r.dia}) · Parrilla: ${grid.googleSheetName}`,
            type: isVideoRow ? "VIDEO" : "IMAGE",
            platform,
            stage: "PREPRODUCTION",
            caption: `${r.copy}\n\n${r.hashtags}`,
            ctaText: r.cta,
            magicToken: generateToken("crn"),
            approveToken: generateToken("apr"),
            versions: {
              create: {
                versionNumber: 1,
                fileUrl: defaultPreviewUrl,
                thumbnailUrl: isVideoRow ? "/demo/story-vertical.svg" : defaultPreviewUrl,
                mimeType: isVideoRow ? "video/mp4" : "image/svg+xml",
                durationSec: isVideoRow ? 15 : 0,
                width: 1080,
                height: isVideoRow || isStoryRow ? 1920 : isCarouselRow ? 1350 : 1080,
                notes: `Creado desde Parrilla Google Sheet (${monthLabel}).`,
              },
            },
          },
        });
        createdAssets.push(asset);
        await runAutomationsForTrigger(
          isVideoRow ? "ASSET_CREATED_VIDEO" : "ASSET_CREATED_GRAPHIC",
          asset.id
        );
      }

      return NextResponse.json(
        {
          ok: true,
          grid,
          realGoogleSheet: Boolean(realGoogleSheet),
          googleSheetUrl,
          createdAssets,
          driveFolder: project.driveFolderName || `Google Drive / ${project.name}`,
        },
        { status: 201 }
      );
    }

    return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  } catch (error) {
    if (error instanceof MissingAiKeyError) {
      return NextResponse.json(
        { code: "NO_AI_KEY", error: error.message },
        { status: 400 }
      );
    }
    console.error("POST /api/wizard/graphic error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error procesando wizard gráfico" },
      { status: 500 }
    );
  }
}
