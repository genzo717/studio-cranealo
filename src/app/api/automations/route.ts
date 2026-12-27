import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureTeamAndAutomationsSeeded } from "@/lib/automations";

export async function GET() {
  await ensureTeamAndAutomationsSeeded();
  const rules = await prisma.automationRule.findMany({
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(rules);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rule = await prisma.automationRule.create({
      data: {
        key: `custom_${Date.now()}`,
        name: body.name || "Nueva automatización",
        description: body.description || "",
        triggerType: body.triggerType || "ASSET_CREATED_VIDEO",
        triggerLabel: body.triggerLabel || "Al crear pieza",
        actionType: body.actionType || "CREATE_TODO",
        actionLabel: body.actionLabel || "Crear tarea automática",
        configJson: JSON.stringify(body.config || {}),
        enabled: true,
      },
    });
    return NextResponse.json(rule, { status: 201 });
  } catch (error) {
    console.error("POST /api/automations error:", error);
    return NextResponse.json(
      { error: "Error creando automatización" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const updated = await prisma.automationRule.update({
      where: { id: body.id },
      data: {
        enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/automations error:", error);
    return NextResponse.json(
      { error: "Error actualizando automatización" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });
  await prisma.automationRule.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
