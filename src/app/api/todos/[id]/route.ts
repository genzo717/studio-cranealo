import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const data: Record<string, unknown> = {};
    if (typeof body.completed === "boolean") data.completed = body.completed;
    if (body.title !== undefined) data.title = body.title;
    if (body.assignee !== undefined) data.assignee = body.assignee;
    if (body.priority !== undefined) data.priority = body.priority;

    const updated = await prisma.todoItem.update({
      where: { id },
      data,
    });

    // If linked to a comment, sync resolved state
    if (updated.commentId && typeof body.completed === "boolean") {
      await prisma.comment.update({
        where: { id: updated.commentId },
        data: { resolved: body.completed },
      });
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/todos/[id] error:", error);
    return NextResponse.json({ error: "Error actualizando tarea" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.todoItem.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/todos/[id] error:", error);
    return NextResponse.json({ error: "Error eliminando tarea" }, { status: 500 });
  }
}
