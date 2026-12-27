import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateToken } from "@/lib/constants";
import { ensureTeamAndAutomationsSeeded } from "@/lib/automations";

export async function GET(request: Request) {
  await ensureTeamAndAutomationsSeeded();
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  const assets = await prisma.asset.findMany({
    where: projectId ? { projectId } : undefined,
    orderBy: [{ position: "asc" }, { createdAt: "desc" }],
    include: {
      project: true,
      versions: {
        orderBy: { versionNumber: "desc" },
      },
      comments: {
        select: { id: true, visibility: true, resolved: true, source: true },
      },
      todos: {
        select: { id: true, completed: true },
      },
      assignments: {
        include: { member: true },
      },
      notifications: {
        orderBy: { createdAt: "desc" },
        take: 3,
      },
      _count: {
        select: {
          storyboardFrames: true,
          inboundMessages: true,
        },
      },
    },
  });

  return NextResponse.json(assets);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    let projectId = body.projectId as string | undefined;

    if (!projectId) {
      const firstProject = await prisma.project.findFirst();
      if (!firstProject) {
        return NextResponse.json(
          { error: "No existe un proyecto base" },
          { status: 400 }
        );
      }
      projectId = firstProject.id;
    }

    const totalAssets = await prisma.asset.count();
    const code = `N.º ${String(totalAssets + 1).padStart(2, "0")}`;

    const defaultDemoUrl =
      body.type === "IMAGE"
        ? "/demo/carousel-v2.svg"
        : body.platform === "LINKEDIN"
        ? "/demo/linkedin-roi.svg"
        : "demo://reel-v2";

    const asset = await prisma.asset.create({
      data: {
        projectId,
        code,
        title: body.title || "Nueva Pieza Creativa",
        description: body.description || "",
        type: body.type || "VIDEO",
        platform: body.platform || "IG_REELS",
        stage: body.stage || "PREPRODUCTION",
        caption: body.caption || "",
        ctaText: body.ctaText || "",
        magicToken: generateToken("crn"),
        approveToken: generateToken("apr"),
        versions: {
          create: {
            versionNumber: 1,
            fileUrl: body.fileUrl || defaultDemoUrl,
            thumbnailUrl:
              body.type === "IMAGE" ? body.fileUrl || "/demo/carousel-v2.svg" : "/demo/carousel-v2.svg",
            mimeType: body.type === "IMAGE" ? "image/svg+xml" : "video/mp4",
            durationSec: body.type === "VIDEO" ? 15 : 0,
            fps: 24,
            notes: "Versión inicial creada en Cranealo Studio.",
          },
        },
      },
      include: {
        project: true,
        versions: true,
      },
    });

    return NextResponse.json(asset, { status: 201 });
  } catch (error) {
    console.error("POST /api/assets error:", error);
    return NextResponse.json({ error: "Error creando pieza" }, { status: 500 });
  }
}
