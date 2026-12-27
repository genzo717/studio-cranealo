import nodemailer from "nodemailer";
import {
  EmailConfig,
  WhatsAppConfig,
  getIntegrationConfig,
} from "./integrations";
import { sendEmailViaGmailApi } from "./google-drive";

export async function sendRealEmail(params: {
  to: string;
  subject: string;
  message: string;
  magicUrl: string;
  approveUrl: string;
  assetCode?: string;
}): Promise<{ sent: boolean; provider: string; error?: string }> {
  const { config } = await getIntegrationConfig<EmailConfig>("EMAIL");

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;background:#F6F3FA;padding:24px;border-radius:20px;">
      <div style="background:#4C2371;color:#FFFFFF;padding:22px 24px;border-radius:16px 16px 0 0;">
        <div style="font-family:monospace;font-size:11px;letter-spacing:2px;color:#C07EFF;">CRANEALO STUDIO · REVISIÓN DIRECTA</div>
        <h2 style="margin:6px 0 0;font-size:20px;">${params.subject}</h2>
      </div>
      <div style="background:#FFFFFF;padding:24px;border-radius:0 0 16px 16px;border:1px solid rgba(76,35,113,0.15);">
        <p style="font-size:15px;color:#080E12;line-height:1.6;margin-top:0;">${params.message.replace(
          /\n/g,
          "<br/>"
        )}</p>
        <div style="margin:24px 0;display:flex;gap:12px;flex-wrap:wrap;">
          <a href="${params.approveUrl}" style="display:inline-block;background:#00D294;color:#080E12;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;font-size:14px;">✓ Aprobar pieza en 1 clic</a>
          <a href="${params.magicUrl}" style="display:inline-block;background:#4C2371;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;font-size:14px;">Ver y dejar notas (Sin contraseña)</a>
        </div>
        <p style="font-size:12px;color:#4E4756;border-top:1px solid #eee;padding-top:14px;margin-bottom:0;">
          También puedes <strong>responder directamente a este correo</strong> y tus comentarios se anclarán automáticamente en la pieza ${params.assetCode || ""}.
        </p>
      </div>
    </div>
  `;

  // 0) Primary: Connected Google Workspace (Gmail API via 1-Click OAuth!)
  const gmailAttempt = await sendEmailViaGmailApi({
    to: params.to,
    subject: params.subject,
    html,
  });
  if (gmailAttempt.sent) {
    return { sent: true, provider: `GMAIL (${gmailAttempt.from})` };
  }

  // 1) Resend API
  if (config.mode === "RESEND" && config.resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.fromEmail || "Cranealo Studio <onboarding@resend.dev>",
          to: [params.to],
          subject: params.subject,
          html,
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        return { sent: false, provider: "RESEND", error: err };
      }
      return { sent: true, provider: "RESEND" };
    } catch (err) {
      return { sent: false, provider: "RESEND", error: String(err) };
    }
  }

  // 2) Real SMTP (Gmail / Google Workspace / Custom SMTP)
  if (config.smtpHost && config.smtpUser && config.smtpPass) {
    try {
      const port = Number(config.smtpPort || 465);
      const transporter = nodemailer.createTransport({
        host: config.smtpHost,
        port,
        secure: port === 465,
        auth: {
          user: config.smtpUser,
          pass: config.smtpPass,
        },
      });

      await transporter.sendMail({
        from: config.fromEmail || config.smtpUser,
        to: params.to,
        subject: params.subject,
        html,
      });

      return { sent: true, provider: "SMTP" };
    } catch (err) {
      return { sent: false, provider: "SMTP", error: String(err) };
    }
  }

  return {
    sent: false,
    provider: "SIMULATOR",
    error: "Configura SMTP (Gmail) o Resend en Configuración para envío real.",
  };
}

export async function sendRealWhatsApp(params: {
  toPhone: string;
  message: string;
  magicUrl: string;
  approveToken: string;
  magicToken: string;
}): Promise<{ sent: boolean; provider: string; error?: string }> {
  const { config } = await getIntegrationConfig<WhatsAppConfig>("WHATSAPP");

  if (!config.apiToken || !config.phoneNumberId) {
    return {
      sent: false,
      provider: "SIMULATOR",
      error: "Configura Meta WhatsApp Cloud API en Configuración (o usa el botón Abrir en WhatsApp Web).",
    };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: params.toPhone.replace(/[^0-9]/g, ""),
          type: "interactive",
          interactive: {
            type: "button",
            body: {
              text: `${params.message}\n\n🔗 Enlace directo sin login:\n${params.magicUrl}`,
            },
            action: {
              buttons: [
                {
                  type: "reply",
                  reply: {
                    id: `APPROVE:${params.approveToken}`,
                    title: "✓ Aprobar pieza",
                  },
                },
                {
                  type: "reply",
                  reply: {
                    id: `REVIEW:${params.magicToken}`,
                    title: "Ver y dejar notas",
                  },
                },
              ],
            },
          },
        }),
      }
    );

    if (!res.ok) {
      const err = await res.text();
      return { sent: false, provider: "WHATSAPP_CLOUD_API", error: err };
    }

    return { sent: true, provider: "WHATSAPP_CLOUD_API" };
  } catch (err) {
    return { sent: false, provider: "WHATSAPP_CLOUD_API", error: String(err) };
  }
}
