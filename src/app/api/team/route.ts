import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  TEAM_ROLES,
  ensureTeamAndAutomationsSeeded,
} from "@/lib/automations";
import { sendEmailViaGmailApi } from "@/lib/google-drive";

async function sendTeamInviteEmail(params: {
  origin: string;
  memberId: string;
  name: string;
  email: string;
  role: string;
  roleLabel: string;
}) {
  const inviteUrl = `${params.origin}/?member=${encodeURIComponent(
    params.memberId
  )}&role=${encodeURIComponent(params.role)}&name=${encodeURIComponent(
    params.name
  )}`;

  const roleNotes: Record<string, string> = {
    ADMIN:
      "Tienes acceso completo a todo Cranealo Studio: tablero, clientes, integraciones, equipo y publicación.",
    OPERATIVO:
      "Puedes gestionar el tablero, clientes, parrillas, inbox de revisión, envíos a clientes y programación.",
    FILMMAKER:
      "Puedes consultar guiones, descargar storyboards en PDF, ver referencias visuales, subir videos/versiones y resolver To-Dos.",
    CLIENTE:
      "Puedes revisar piezas en formato social media, dibujar anotaciones y aprobar en 1 clic sin contraseña.",
  };

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #F6F3FA; padding: 28px; border-radius: 20px;">
    <div style="background: #4C2371; color: #ffffff; padding: 22px 24px; border-radius: 16px;">
      <div style="font-size: 11px; letter-spacing: 0.08em; color: #FACC15; font-weight: 700;">CRANEALO STUDIO · INVITACIÓN DE EQUIPO</div>
      <h1 style="margin: 8px 0 0; font-size: 22px; font-weight: 800;">¡Hola ${params.name}!</h1>
    </div>
    <div style="background: #ffffff; padding: 24px; border-radius: 16px; margin-top: 14px; color: #080E12;">
      <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">
        Has sido invitado a colaborar en <strong>Cranealo Studio</strong> con el rol de:
      </p>
      <div style="display: inline-block; background: #F6F3FA; border: 1px solid #4C2371; color: #4C2371; font-weight: 700; font-size: 13px; padding: 6px 14px; border-radius: 999px; margin-bottom: 14px;">
        ${params.roleLabel}
      </div>
      <p style="margin: 0 0 20px; font-size: 13px; color: #4E4756; line-height: 1.5;">
        ${roleNotes[params.role] || roleNotes.OPERATIVO}
      </p>
      <a href="${inviteUrl}" style="display: inline-block; background: #4C2371; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 999px;">
        Entrar a Cranealo Studio →
      </a>
      <p style="margin: 18px 0 0; font-size: 11px; color: #4E4756; word-break: break-all;">
        Enlace directo: ${inviteUrl}
      </p>
    </div>
  </div>`;

  const sent = await sendEmailViaGmailApi({
    to: params.email,
    subject: `Invitación a Cranealo Studio — Rol: ${params.roleLabel}`,
    html,
  });

  return {
    inviteUrl,
    inviteSent: sent.sent,
    inviteFrom: sent.from || "",
    inviteError: sent.error || "",
  };
}

export async function GET() {
  await ensureTeamAndAutomationsSeeded();
  const members = await prisma.teamMember.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      _count: { select: { assignments: true } },
    },
  });
  return NextResponse.json({ members, roles: TEAM_ROLES });
}

export async function POST(request: Request) {
  try {
    const origin = new URL(request.url).origin;
    const body = await request.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "OPERATIVO");

    if (!name || !email) {
      return NextResponse.json(
        { error: "Nombre y correo son requeridos" },
        { status: 400 }
      );
    }

    const roleCfg = TEAM_ROLES.find((r) => r.key === role) || TEAM_ROLES[0];
    const parts = name.split(/\s+/);
    const initials = (
      (parts[0]?.[0] || "C") + (parts[1]?.[0] || parts[0]?.[1] || "R")
    ).toUpperCase();

    const member = await prisma.teamMember.create({
      data: {
        name,
        email,
        role: roleCfg.key,
        roleLabel: roleCfg.label,
        avatarColor: body.avatarColor || roleCfg.color,
        initials,
      },
    });

    const invite = await sendTeamInviteEmail({
      origin,
      memberId: member.id,
      name: member.name,
      email: member.email,
      role: member.role,
      roleLabel: member.roleLabel,
    });

    return NextResponse.json({ ...member, ...invite }, { status: 201 });
  } catch (error) {
    console.error("POST /api/team error:", error);
    return NextResponse.json(
      { error: "No se pudo crear el usuario (verifica que el correo no esté repetido)" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const origin = new URL(request.url).origin;
    const body = await request.json();

    // Resend real invitation email to an existing member
    if (body.action === "RESEND_INVITE" && body.id) {
      const member = await prisma.teamMember.findUnique({
        where: { id: String(body.id) },
      });
      if (!member) {
        return NextResponse.json({ error: "Miembro no encontrado" }, { status: 404 });
      }
      const invite = await sendTeamInviteEmail({
        origin,
        memberId: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        roleLabel: member.roleLabel,
      });
      return NextResponse.json({ ok: invite.inviteSent, ...invite });
    }

    const roleCfg = body.role
      ? TEAM_ROLES.find((r) => r.key === body.role)
      : undefined;

    const updated = await prisma.teamMember.update({
      where: { id: body.id },
      data: {
        active: typeof body.active === "boolean" ? body.active : undefined,
        role: roleCfg?.key,
        roleLabel: roleCfg?.label,
        avatarColor: roleCfg?.color,
      },
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/team error:", error);
    return NextResponse.json({ error: "Error actualizando usuario" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });
  await prisma.teamMember.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
