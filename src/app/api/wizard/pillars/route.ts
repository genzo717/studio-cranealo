import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  buildClientProfilePromptBlock,
  generateWizardPillarsWithAI,
  MissingAiKeyError,
} from "@/lib/ai";
import { getOrSyncPreviousMonthMetricoolInsights } from "@/lib/metricool";
import { listClientDriveHistory } from "@/lib/google-drive";
import { ensureClientWebsiteContext } from "@/lib/website";
import { EphemerisItem } from "@/lib/wizard-engines";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      projectId,
      monthLabel = "Diciembre 2026",
      cadence = "MENSUAL",
      targetCount = 10,
      metricoolInsights: clientMetricoolInsights = "",
      selectedEphemeris = [],
    } = body;

    if (!projectId) {
      return NextResponse.json(
        { error: "Falta el projectId del cliente." },
        { status: 400 }
      );
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        metricoolReports: { orderBy: { createdAt: "desc" }, take: 1 },
        contentGrids: { orderBy: { createdAt: "desc" }, take: 3 },
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Cliente no encontrado." },
        { status: 404 }
      );
    }

    // Gather all live context sources in parallel: Metricool Top 8 + Website + Drive History
    const [mcRes, websiteContext, driveFiles] = await Promise.all([
      project.metricoolBlogId
        ? getOrSyncPreviousMonthMetricoolInsights(project.id).catch(() => null)
        : Promise.resolve(null),
      ensureClientWebsiteContext(project).catch(() => project.websiteContext || ""),
      project.driveFolderId
        ? listClientDriveHistory(project.driveFolderId).catch(() => [])
        : Promise.resolve([]),
    ]);

    const liveMetricool = mcRes?.ok && mcRes.topInsights ? mcRes.topInsights : "";
    const combinedMetricool =
      [liveMetricool, String(clientMetricoolInsights || "").trim()]
        .filter(Boolean)
        .join("\n\n") ||
      project.metricoolReports[0]?.topInsights ||
      "";

    const driveHistoryLines = [
      ...project.contentGrids.map(
        (g) => `- Parrilla previa: ${g.title} (${g.monthLabel})`
      ),
      ...driveFiles.slice(0, 12).map((f) => `- Archivo Drive: ${f.name}`),
    ];

    const clientProfileBlock = buildClientProfilePromptBlock({
      ...project,
      websiteContext: websiteContext || project.websiteContext,
    });

    const result = await generateWizardPillarsWithAI({
      clientName: project.name.split("—")[0].trim(),
      monthLabel,
      cadence,
      targetCount: Number(targetCount || project.monthlyPieceCount || 10),
      clientProfileBlock,
      metricoolInsights: combinedMetricool,
      driveHistoryContext: driveHistoryLines.join("\n"),
      selectedEphemeris: Array.isArray(selectedEphemeris)
        ? (selectedEphemeris as EphemerisItem[])
        : [],
    });

    return NextResponse.json({
      ok: true,
      clientTopics: result.clientTopics,
      creativeNotes: result.creativeNotes,
      videoTopics: result.videoTopics,
      provider: result.provider,
      usedSources: {
        profile: Boolean(clientProfileBlock),
        website: Boolean(websiteContext || project.websiteContext),
        metricool: Boolean(combinedMetricool),
        drive: driveHistoryLines.length > 0,
      },
    });
  } catch (error) {
    if (error instanceof MissingAiKeyError) {
      return NextResponse.json(
        { code: "NO_AI_KEY", error: error.message },
        { status: 400 }
      );
    }
    console.error("POST /api/wizard/pillars error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error generando pilares estratégicos con IA",
      },
      { status: 500 }
    );
  }
}
