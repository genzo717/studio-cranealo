import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const memberId = String(body.memberId || "");

    const member = await prisma.teamMember.findUnique({ where: { id: memberId } });
    if (!member) {
      return NextResponse.json({ error: "Miembro no encontrado" }, { status: 404 });
    }

    const existing = await prisma.assetAssignment.findUnique({
      where: { assetId_memberId: { assetId: id, memberId } },
    });

    if (existing) {
      await prisma.assetAssignment.delete({ where: { id: existing.id } });
      return NextResponse.json({ assigned: false });
    }

    const created = await prisma.assetAssignment.create({
      data: {
        assetId: id,
        memberId,
        roleInAsset: body.roleInAsset || member.roleLabel,
      },
      include: { member: true },
    });

    return NextResponse.json({ assigned: true, assignment: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/assets/[id]/assignments error:", error);
    return NextResponse.json(
      { error: "Error asignando miembro" },
      { status: 500 }
    );
  }
}
