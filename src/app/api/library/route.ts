import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  const where = projectId ? { projectId } : undefined;

  const [scripts, grids, reports, projects] = await Promise.all([
    prisma.videoScriptDoc.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { project: true },
    }),
    prisma.contentGrid.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { project: true },
    }),
    prisma.metricoolReport.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { project: true },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      include: {
        metricoolReports: { orderBy: { createdAt: "desc" }, take: 1 },
        contentGrids: { orderBy: { createdAt: "desc" }, take: 2 },
        videoScripts: { orderBy: { createdAt: "desc" }, take: 2 },
      },
    }),
  ]);

  return NextResponse.json({ scripts, grids, reports, projects });
}
