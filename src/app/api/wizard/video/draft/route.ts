import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  buildClientProfilePromptBlock,
  draftVideoScriptsWithAI,
  MissingAiKeyError,
} from "@/lib/ai";
import { getOrSyncPreviousMonthMetricoolInsights } from "@/lib/metricool";
import { ensureClientWebsiteContext } from "@/lib/website";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      projectId,
      campaignName = "Campaña Mensual",
      monthLabel = "Diciembre 2026",
      platform = "IG_REELS",
      topics = [],
    } = body;

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    }

    const cleanTopics = (Array.isArray(topics) ? topics : [])
      .map((t: unknown) => String(t).trim())
      .filter(Boolean);

    if (cleanTopics.length === 0) {
      return NextResponse.json(
        { error: "Escribe al menos un tema de video" },
        { status: 400 }
      );
    }

    // Automatically pull (or reuse monthly cache of) previous month's Metricool stats!
    let metricoolContext = "";
    if (project.metricoolBlogId) {
      const mc = await getOrSyncPreviousMonthMetricoolInsights(project.id);
      if (mc.ok && mc.topInsights) {
        metricoolContext = `\n\n${mc.topInsights}`;
      }
    }

    const websiteContext = await ensureClientWebsiteContext(project);
    const fullGuidelines = `${buildClientProfilePromptBlock({
      ...project,
      websiteContext: websiteContext || project.websiteContext,
    })}${metricoolContext}`;

    const result = await draftVideoScriptsWithAI({
      clientName: project.name,
      brandGuidelines: fullGuidelines,
      campaignName,
      monthLabel,
      platform,
      topics: cleanTopics,
    });

    return NextResponse.json({
      ok: true,
      videos: result.videos,
      aiUsed: result.aiUsed,
      provider: result.provider || "LOCAL",
    });
  } catch (error) {
    if (error instanceof MissingAiKeyError) {
      return NextResponse.json(
        { code: "NO_AI_KEY", error: error.message },
        { status: 400 }
      );
    }
    console.error("POST /api/wizard/video/draft error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error redactando guiones con IA" },
      { status: 500 }
    );
  }
}
