import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchClientWebsiteContent } from "@/lib/website";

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
      return NextResponse.json({ ok: false, error: "Cliente no encontrado." }, { status: 404 });
    }

    const rawUrl = String(body.websiteUrl || project.websiteUrl || "").trim();
    if (!rawUrl) {
      return NextResponse.json(
        {
          ok: false,
          error: "Ingresa primero la URL del sitio web del cliente.",
        },
        { status: 400 }
      );
    }

    const res = await fetchClientWebsiteContent(rawUrl);
    if (!res.ok || !res.contextText) {
      return NextResponse.json(
        { ok: false, error: res.error || "No se pudo consultar el sitio web." },
        { status: 400 }
      );
    }

    const updated = await prisma.project.update({
      where: { id },
      data: {
        websiteUrl: res.url || rawUrl,
        websiteContext: res.contextText,
      },
    });

    return NextResponse.json({
      ok: true,
      project: updated,
      title: res.title,
      pagesRead: res.pagesRead,
      websiteContext: res.contextText,
    });
  } catch (error) {
    console.error("POST /api/projects/[id]/analyze-website error:", error);
    return NextResponse.json(
      { ok: false, error: "Error consultando el sitio web del cliente." },
      { status: 500 }
    );
  }
}
