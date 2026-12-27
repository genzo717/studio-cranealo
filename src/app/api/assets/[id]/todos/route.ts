import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const todo = await prisma.todoItem.create({
      data: {
        assetId: id,
        title: body.title || "Nueva tarea operativa",
        assignee: body.assignee || "Mateo (Editor)",
        priority: body.priority || "MEDIUM",
        timestampSec:
          typeof body.timestampSec === "number" ? body.timestampSec : null,
      },
    });

    return NextResponse.json(todo, { status: 201 });
  } catch (error) {
    console.error("POST /api/assets/[id]/todos error:", error);
    return NextResponse.json({ error: "Error creando tarea" }, { status: 500 });
  }
}
