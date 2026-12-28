import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  SUPERADMIN_EMAIL,
  createSessionToken,
  createEmailVerifyToken,
  verifyEmailVerifyToken,
  isAllowedCorporateEmail,
  getAllowedAuthDomains,
} from "@/lib/auth-session";
import { sendEmailViaGmailApi } from "@/lib/google-drive";
import { TEAM_ROLES } from "@/lib/automations";

function normalizeRole(r?: string): "ADMIN" | "OPERATIVO" | "FILMMAKER" | "CLIENTE" {
  const up = (r || "").toUpperCase();
  if (up === "ADMIN" || up === "OPERATIVO" || up === "FILMMAKER" || up === "CLIENTE") {
    return up;
  }
  return "OPERATIVO";
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "C") + (parts[1]?.[0] || parts[0]?.[1] || "R")).toUpperCase();
}

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const envUrl = process.env.NEXT_APP_URL || process.env.NEXT_PUBLIC_APP_URL;
    const origin = envUrl?.replace(/\/$/, "") || url.origin;
    const body = await request.json();
    const action = String(body.action || "CHECK_EMAIL");

    // =========================================================================
    // STEP 1: CHECK CORPORATE EMAIL (Instant entry for Superadmin & existing members)
    // =========================================================================
    if (action === "CHECK_EMAIL") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) {
        return NextResponse.json(
          { ok: false, error: "Ingresa un correo corporativo válido." },
          { status: 400 }
        );
      }

      if (!isAllowedCorporateEmail(email)) {
        const domains = getAllowedAuthDomains()
          .map((d) => `@${d}`)
          .join(" y ");
        return NextResponse.json(
          {
            ok: false,
            error: `Acceso restringido. Solo se permiten correos corporativos ${domains}.`,
          },
          { status: 403 }
        );
      }

      // 1A. Superadmin (valverde@cranealo.com) -> instant login as ADMIN without email verification!
      if (email === SUPERADMIN_EMAIL) {
        let member = await prisma.teamMember.findUnique({ where: { email } });
        if (!member) {
          member = await prisma.teamMember.create({
            data: {
              name: "Valverde (Superadmin)",
              email,
              role: "ADMIN",
              roleLabel: "Admin",
              avatarColor: "#4C2371",
              initials: "VA",
              active: true,
            },
          });
        } else if (member.role !== "ADMIN") {
          member = await prisma.teamMember.update({
            where: { id: member.id },
            data: { role: "ADMIN", roleLabel: "Admin", active: true },
          });
        }

        const token = await createSessionToken({
          email,
          name: member.name,
          role: "ADMIN",
        });

        const res = NextResponse.json({
          ok: true,
          status: "AUTHENTICATED",
          redirectTo: "/",
          user: { email, name: member.name, role: "ADMIN" },
        });
        res.cookies.set(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: "lax",
          secure: origin.startsWith("https://"),
          path: "/",
          maxAge: 7 * 24 * 60 * 60,
        });
        return res;
      }

      // 1B. Existing team member -> direct login with their assigned role
      const existing = await prisma.teamMember.findUnique({ where: { email } });
      if (existing && existing.active) {
        const role = normalizeRole(existing.role);
        const token = await createSessionToken({
          email: existing.email,
          name: existing.name,
          role,
        });

        const res = NextResponse.json({
          ok: true,
          status: "AUTHENTICATED",
          redirectTo: "/",
          user: { email: existing.email, name: existing.name, role },
        });
        res.cookies.set(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: "lax",
          secure: origin.startsWith("https://"),
          path: "/",
          maxAge: 7 * 24 * 60 * 60,
        });
        return res;
      }

      // 1C. New corporate user (@cranealo.com / @cranealo.net) -> send verification email + onboarding profile!
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const verifyToken = await createEmailVerifyToken(email, code);
      const magicVerifyUrl = `${origin}/login?verify=${encodeURIComponent(verifyToken)}`;

      const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; background: #F6F3FA; padding: 28px; border-radius: 20px;">
        <div style="background: #4C2371; color: #ffffff; padding: 22px 24px; border-radius: 16px;">
          <div style="font-size: 11px; letter-spacing: 0.08em; color: #FACC15; font-weight: 700;">CRANEALO STUDIO · VERIFICACIÓN DE ACCESO</div>
          <h1 style="margin: 8px 0 0; font-size: 22px; font-weight: 800;">Bienvenido al equipo Cranealo</h1>
        </div>
        <div style="background: #ffffff; padding: 24px; border-radius: 16px; margin-top: 14px; color: #080E12;">
          <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">
            Usa este código para verificar tu correo <strong>${email}</strong> y completar tu perfil en Cranealo Studio:
          </p>
          <div style="font-family: monospace; font-size: 30px; font-weight: 800; letter-spacing: 0.2em; color: #4C2371; background: #F6F3FA; border: 1px dashed #4C2371; padding: 14px; text-align: center; border-radius: 12px; margin: 16px 0;">
            ${code}
          </div>
          <p style="margin: 0 0 18px; font-size: 13px; color: #4E4756;">
            O haz clic directamente en el botón para completar tu perfil en 1 paso:
          </p>
          <a href="${magicVerifyUrl}" style="display: inline-block; background: #4C2371; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 999px;">
            Verificar y Completar Perfil →
          </a>
        </div>
      </div>`;

      const mailRes = await sendEmailViaGmailApi({
        to: email,
        subject: `[Cranealo Studio] Tu código de verificación: ${code}`,
        html,
      });

      return NextResponse.json({
        ok: true,
        status: "NEEDS_ONBOARDING",
        email,
        verifyToken,
        emailSent: mailRes.sent,
        emailError: mailRes.sent
          ? ""
          : mailRes.error ||
            "Gmail corporativo aún no está conectado en /settings. Pide al Superadmin (valverde@cranealo.com) conectar Google Workspace o agregarte desde Equipo y Roles.",
      });
    }

    // =========================================================================
    // STEP 2: VERIFY MAGIC LINK TOKEN (when user clicks link in email)
    // =========================================================================
    if (action === "INSPECT_TOKEN") {
      const payload = await verifyEmailVerifyToken(body.verifyToken);
      if (!payload) {
        return NextResponse.json(
          { ok: false, error: "El enlace de verificación expiró o no es válido." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        email: payload.email,
        code: payload.code,
      });
    }

    // =========================================================================
    // STEP 3: COMPLETE NEW USER PROFILE & SIGN IN
    // =========================================================================
    if (action === "COMPLETE_ONBOARDING") {
      const verifyToken = String(body.verifyToken || "");
      const code = String(body.code || "").trim();
      const name = String(body.name || "").trim();
      const requestedRole = normalizeRole(body.role);
      const fromMagicLink = Boolean(body.fromMagicLink);

      if (!name || name.length < 2) {
        return NextResponse.json(
          { ok: false, error: "Escribe tu nombre completo para crear tu perfil." },
          { status: 400 }
        );
      }

      const payload = await verifyEmailVerifyToken(verifyToken);
      if (!payload) {
        return NextResponse.json(
          {
            ok: false,
            error: "El código o enlace de verificación ha expirado. Solicita uno nuevo.",
          },
          { status: 400 }
        );
      }

      if (!fromMagicLink && code !== payload.code) {
        return NextResponse.json(
          { ok: false, error: "El código de 6 dígitos no coincide. Revisa tu correo." },
          { status: 400 }
        );
      }

      // New self-registered users can pick OPERATIVO or FILMMAKER (ADMIN reserved for Superadmin assignment)
      const safeRole = requestedRole === "FILMMAKER" ? "FILMMAKER" : "OPERATIVO";
      const roleCfg = TEAM_ROLES.find((r) => r.key === safeRole) || TEAM_ROLES[1];

      const member = await prisma.teamMember.upsert({
        where: { email: payload.email },
        update: {
          name,
          role: roleCfg.key,
          roleLabel: roleCfg.label,
          initials: makeInitials(name),
          active: true,
        },
        create: {
          name,
          email: payload.email,
          role: roleCfg.key,
          roleLabel: roleCfg.label,
          avatarColor: roleCfg.color,
          initials: makeInitials(name),
          active: true,
        },
      });

      const sessionToken = await createSessionToken({
        email: member.email,
        name: member.name,
        role: normalizeRole(member.role),
      });

      const res = NextResponse.json({
        ok: true,
        status: "AUTHENTICATED",
        redirectTo: "/",
        user: { email: member.email, name: member.name, role: member.role },
      });
      res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: origin.startsWith("https://"),
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
      return res;
    }

    return NextResponse.json({ ok: false, error: "Acción inválida" }, { status: 400 });
  } catch (error) {
    console.error("POST /api/auth/email error:", error);
    return NextResponse.json(
      { ok: false, error: "Error procesando el acceso corporativo." },
      { status: 500 }
    );
  }
}
