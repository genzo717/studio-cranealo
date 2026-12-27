import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { analyzeMetricoolWithAI, MissingAiKeyError } from "@/lib/ai";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let projectId = "";
    let fileName = "Reporte_Metricool.pdf";
    let rawNotes = "";
    let pdfBase64: string | undefined;
    let mimeType: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const fd = await request.formData();
      projectId = String(fd.get("projectId") || "");
      const file = fd.get("file") as File | null;
      if (file) {
        fileName = file.name;
        mimeType = file.type || (file.name.endsWith(".pdf") ? "application/pdf" : "text/plain");
        const buf = Buffer.from(await file.arrayBuffer());

        if (mimeType === "application/pdf" || file.name.endsWith(".pdf")) {
          // Gemini 2.5 Flash natively analyzes PDF up to ~20MB!
          if (buf.length < 18 * 1024 * 1024) {
            pdfBase64 = buf.toString("base64");
          }
        } else {
          rawNotes = buf.toString("utf-8").slice(0, 8000);
        }
      }
    } else {
      const body = await request.json();
      projectId = body.projectId || "";
      fileName = body.fileName || fileName;
      rawNotes = body.rawNotes || "";
    }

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

    // 1. Real AI analysis on the uploaded Metricool PDF/CSV (NO DUMMY FALLBACK)
    const aiResult = await analyzeMetricoolWithAI({
      clientName: project.name,
      fileName,
      pdfBase64,
      mimeType,
      rawText: rawNotes,
    });

    const summary = aiResult.summary;
    const topInsights = aiResult.topInsights;

    const report = await prisma.metricoolReport.create({
      data: {
        projectId: project.id,
        fileName,
        periodLabel: `Analizado por IA real (${aiResult.provider})`,
        summaryJson: JSON.stringify(summary),
        topInsights,
      },
    });

    return NextResponse.json({
      ok: true,
      aiUsed: true,
      provider: aiResult.provider,
      report,
      summary,
      topInsights,
      brandGuidelines: project.brandGuidelines,
      previousGrids: project.contentGrids,
    });
  } catch (error) {
    if (error instanceof MissingAiKeyError) {
      return NextResponse.json(
        { code: "NO_AI_KEY", error: error.message },
        { status: 400 }
      );
    }
    console.error("POST /api/wizard/metricool error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error analizando reporte Metricool" },
      { status: 500 }
    );
  }
}
