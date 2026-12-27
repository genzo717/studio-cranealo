import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const messages = await prisma.inboundMessage.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      project: true,
      asset: {
        include: {
          versions: { orderBy: { versionNumber: "desc" }, take: 1 },
        },
      },
    },
  });

  return NextResponse.json(messages);
}
