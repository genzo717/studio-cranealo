import { prisma } from "./prisma";

export const TEAM_ROLES = [
  { key: "ADMIN", label: "Admin", color: "#080E12" },
  { key: "OPERATIVO", label: "Operativo", color: "#4C2371" },
  { key: "FILMMAKER", label: "Filmmaker", color: "#7E4CA5" },
  { key: "CLIENTE", label: "Cliente (Solo revisar y aprobar)", color: "#00BB7F" },
];

export async function ensureTeamAndAutomationsSeeded() {
  const memberCount = await prisma.teamMember.count();
  if (memberCount === 0) {
    const members = await Promise.all([
      prisma.teamMember.create({
        data: {
          name: "Diego Morales",
          email: "diego@cranealo.com",
          role: "DIRECTOR_CREATIVO",
          roleLabel: "Director Creativo",
          avatarColor: "#4C2371",
          initials: "DM",
        },
      }),
      prisma.teamMember.create({
        data: {
          name: "Mateo Silva",
          email: "mateo@cranealo.com",
          role: "EDITOR_VIDEO",
          roleLabel: "Editor de Video",
          avatarColor: "#080E12",
          initials: "MS",
        },
      }),
      prisma.teamMember.create({
        data: {
          name: "Camila Vega",
          email: "camila@cranealo.com",
          role: "DISENADOR",
          roleLabel: "Diseñador Gráfico",
          avatarColor: "#7E4CA5",
          initials: "CV",
        },
      }),
      prisma.teamMember.create({
        data: {
          name: "Sofía Ríos",
          email: "sofia@cranealo.com",
          role: "COPYWRITER",
          roleLabel: "Copywriter & Estrategia",
          avatarColor: "#00BB7F",
          initials: "SR",
        },
      }),
    ]);

    // Assign default team members to existing assets so cards immediately show avatars
    const assets = await prisma.asset.findMany();
    for (const a of assets) {
      const primary = a.type === "VIDEO" ? members[1] : members[2];
      await prisma.assetAssignment.upsert({
        where: { assetId_memberId: { assetId: a.id, memberId: primary.id } },
        update: {},
        create: {
          assetId: a.id,
          memberId: primary.id,
          roleInAsset: primary.roleLabel,
        },
      });
      await prisma.assetAssignment.upsert({
        where: { assetId_memberId: { assetId: a.id, memberId: members[0].id } },
        update: {},
        create: {
          assetId: a.id,
          memberId: members[0].id,
          roleInAsset: members[0].roleLabel,
        },
      });
    }
  }

  const ruleCount = await prisma.automationRule.count();
  if (ruleCount === 0) {
    await prisma.automationRule.createMany({
      data: [
        {
          key: "auto_assign_video_editor",
          name: "Auto-asignar Editor en piezas de Video",
          description:
            "Cada vez que se crea un video desde el Wizard, asigna automáticamente al Editor de Video activo.",
          triggerType: "ASSET_CREATED_VIDEO",
          triggerLabel: "Al crear una pieza de Video",
          actionType: "ASSIGN_ROLE",
          actionLabel: "Asignar al Editor de Video",
          configJson: JSON.stringify({ role: "EDITOR_VIDEO" }),
          enabled: true,
        },
        {
          key: "auto_assign_graphic_designer",
          name: "Auto-asignar Diseñador en piezas Gráficas",
          description:
            "Cuando se generan piezas gráficas desde la Parrilla mensual, asigna automáticamente al Diseñador Gráfico.",
          triggerType: "ASSET_CREATED_GRAPHIC",
          triggerLabel: "Al crear una pieza Gráfica",
          actionType: "ASSIGN_ROLE",
          actionLabel: "Asignar al Diseñador Gráfico",
          configJson: JSON.stringify({ role: "DISENADOR" }),
          enabled: true,
        },
        {
          key: "storyboard_ready_create_todo",
          name: "Crear To-Do interno cuando el Storyboard está listo",
          description:
            "Apenas la IA termina de ilustrar el Storyboard, crea una tarea para validar escenas antes de grabar.",
          triggerType: "STORYBOARD_READY",
          triggerLabel: "Cuando Storyboard IA pasa a Listo",
          actionType: "CREATE_TODO",
          actionLabel: "Crear To-Do: Revisar Storyboard",
          configJson: JSON.stringify({
            todoTitle: "Validar Storyboard visual antes de pasar a grabación / edición",
            assignee: "Diego Morales",
          }),
          enabled: true,
        },
        {
          key: "stage_direction_assign_director",
          name: "Asignar Director Creativo al pasar a Dirección",
          description:
            "Al mover una tarjeta a la columna Dirección, asigna al Director Creativo y crea checklist de QA.",
          triggerType: "STAGE_DIRECTION",
          triggerLabel: "Al mover tarjeta a Dirección",
          actionType: "ASSIGN_ROLE",
          actionLabel: "Asignar Director Creativo + To-Do QA",
          configJson: JSON.stringify({
            role: "DIRECTOR_CREATIVO",
            todoTitle: "Control de calidad interno (reglas de marca y ortografía)",
          }),
          enabled: true,
        },
        {
          key: "stage_approved_create_publish_todo",
          name: "Preparar entrega al aprobar el cliente",
          description:
            "Cuando el cliente aprueba en 1 clic (WhatsApp/Email/Web), crea tarea final de programación.",
          triggerType: "STAGE_APPROVED",
          triggerLabel: "Cuando el cliente aprueba la pieza",
          actionType: "CREATE_TODO",
          actionLabel: "Crear To-Do: Programar publicación",
          configJson: JSON.stringify({
            todoTitle: "Pieza aprobada ✓ Programar publicación en canales finales",
            assignee: "Sofía Ríos",
          }),
          enabled: true,
        },
      ],
    });
  }
}

export async function runAutomationsForTrigger(
  triggerType: string,
  assetId: string
) {
  try {
    await ensureTeamAndAutomationsSeeded();
    const rules = await prisma.automationRule.findMany({
      where: { triggerType, enabled: true },
    });

    for (const rule of rules) {
      let cfg: Record<string, string> = {};
      try {
        cfg = JSON.parse(rule.configJson || "{}");
      } catch {
        cfg = {};
      }

      if (rule.actionType === "ASSIGN_ROLE" && cfg.role) {
        const member = await prisma.teamMember.findFirst({
          where: { role: cfg.role, active: true },
        });
        if (member) {
          await prisma.assetAssignment.upsert({
            where: {
              assetId_memberId: { assetId, memberId: member.id },
            },
            update: {},
            create: {
              assetId,
              memberId: member.id,
              roleInAsset: member.roleLabel,
            },
          });
        }
        if (cfg.todoTitle) {
          await prisma.todoItem.create({
            data: {
              assetId,
              title: cfg.todoTitle,
              assignee: member?.name || "Equipo Cranealo",
              priority: "MEDIUM",
            },
          });
        }
      } else if (rule.actionType === "CREATE_TODO") {
        await prisma.todoItem.create({
          data: {
            assetId,
            title: cfg.todoTitle || rule.actionLabel,
            assignee: cfg.assignee || "Equipo Cranealo",
            priority: "MEDIUM",
          },
        });
      } else if (rule.actionType === "MOVE_STAGE" && cfg.stage) {
        await prisma.asset.update({
          where: { id: assetId },
          data: { stage: cfg.stage },
        });
      }

      await prisma.automationRule.update({
        where: { id: rule.id },
        data: {
          runsCount: { increment: 1 },
          lastRunAt: new Date(),
        },
      });
    }
  } catch (err) {
    console.warn("Automation runner warning:", err);
  }
}
