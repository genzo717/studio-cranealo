import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractClientDriveKnowledge } from "@/lib/google-drive";
import { analyzeClientDriveContextWithAI, MissingAiKeyError } from "@/lib/ai";
import { ensureClientWebsiteContext } from "@/lib/website";

export const maxDuration = 60;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    }

    const folderId = String(body.driveFolderId || project.driveFolderId || "").trim();
    if (!folderId) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Este cliente aún no tiene una carpeta de Google Drive vinculada. Selecciónala o pega su URL primero.",
        },
        { status: 400 }
      );
    }

    const driveRes = await extractClientDriveKnowledge(folderId);
    if (!driveRes.ok || !driveRes.data) {
      return NextResponse.json(
        { ok: false, error: driveRes.error || "No se pudo leer la carpeta de Drive." },
        { status: 400 }
      );
    }

    const websiteContext = await ensureClientWebsiteContext(project);

    const enriched = await analyzeClientDriveContextWithAI({
      clientName: project.name,
      contactName: project.clientName,
      existingContext: project.brandContext,
      existingGuidelines: project.brandGuidelines,
      websiteContext: websiteContext || project.websiteContext,
      driveKnowledge: driveRes.data,
    });

    const updated = await prisma.project.update({
      where: { id },
      data: {
        industry: enriched.industry || project.industry,
        monthlyPieceCount: enriched.monthlyPieceCount || project.monthlyPieceCount,
        defaultCadence: enriched.defaultCadence || project.defaultCadence,
        pieceMix: enriched.pieceMix || project.pieceMix,
        strategicFocus: enriched.strategicFocus || project.strategicFocus,
        brandManualUrl:
          driveRes.data.brandManualUrl ||
          enriched.brandManualUrl ||
          project.brandManualUrl,
        brandContext: enriched.brandContext || project.brandContext,
        brandGuidelines: enriched.brandGuidelines || project.brandGuidelines,
      },
    });

    return NextResponse.json({
      ok: true,
      project: updated,
      totalFilesScanned: driveRes.data.totalFilesScanned,
      excerptsReadCount: driveRes.data.excerpts.length,
      analyzedFiles: driveRes.data.excerpts.map((e) => e.name),
    });
  } catch (error) {
    if (error instanceof MissingAiKeyError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    console.error("POST /api/projects/[id]/analyze-drive error:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Error analizando la carpeta de Drive con IA",
      },
      { status: 500 }
    );
  }
}
