import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const projects = await prisma.project.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { assets: true, inboundMessages: true } },
    },
  });
  return NextResponse.json(projects);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const project = await prisma.project.create({
      data: {
        name: body.name || "Nuevo Cliente Cranealo",
        clientName: body.clientName || "Contacto Principal",
        clientEmail: body.clientEmail || "cliente@empresa.com",
        clientPhone: body.clientPhone || "+507 6000 0000",
        brandColor: body.brandColor || "#4C2371",
        driveFolderId: body.driveFolderId || "",
        driveFolderName: body.driveFolderName || "",
        driveFolderUrl: body.driveFolderUrl || "",
        brandContext: body.brandContext || "",
        brandGuidelines: body.brandGuidelines || "",
      },
    });
    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects error:", error);
    return NextResponse.json({ error: "Error creando proyecto" }, { status: 500 });
  }
}
