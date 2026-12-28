import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const asset = await prisma.asset.findUnique({
    where: { magicToken: token },
    include: {
      project: {
        select: {
          id: true,
          name: true,
          clientName: true,
          clientEmail: true,
          brandColor: true,
        },
      },
      versions: {
        orderBy: { versionNumber: "desc" },
      },
      storyboardFrames: {
        orderBy: { orderIndex: "asc" },
      },
      // STRICT PRIVACY LAYER: Never expose INTERNAL (Team-Only) notes to the client!
      comments: {
        where: { visibility: "CLIENT" },
        orderBy: { createdAt: "desc" },
        include: { version: true },
      },
    },
  });

  if (!asset) {
    return NextResponse.json(
      { error: "Enlace mágico no encontrado o expirado" },
      { status: 404 }
    );
  }

  return NextResponse.json(asset);
}
