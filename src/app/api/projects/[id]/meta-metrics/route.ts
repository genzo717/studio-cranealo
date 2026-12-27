import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchMetaMetrics } from "@/lib/meta";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    }

    const metrics = await fetchMetaMetrics({
      pageId: project.metaPageId,
      igAccountId: project.metaIgAccountId,
    });

    return NextResponse.json(metrics, { status: metrics.ok ? 200 : 400 });
  } catch (error) {
    console.error("GET /api/projects/[id]/meta-metrics error:", error);
    return NextResponse.json(
      { ok: false, error: "Error consultando métricas de Meta" },
      { status: 500 }
    );
  }
}
