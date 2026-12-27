import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
import { prisma } from "@/lib/prisma";
import {
  AiConfig,
  CanvaConfig,
  EmailConfig,
  GoogleConfig,
  MetaConfig,
  MetricoolConfig,
  ProviderKey,
  WhatsAppConfig,
  getIntegrationConfig,
  saveIntegrationConfig,
} from "@/lib/integrations";
import { sendRealEmail, sendRealWhatsApp } from "@/lib/messaging";
import { getGoogleRedirectUri } from "@/lib/google-drive";
import { fetchMetricoolBrands } from "@/lib/metricool";
import { fetchMetaAccounts } from "@/lib/meta";
import { getCanvaRedirectUri } from "@/lib/canva";

function maskSecret(val?: string): string {
  if (!val) return "";
  if (val.length <= 8) return "••••••••";
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const [google, ai, email, whatsapp, metricool, meta, canva, projects] = await Promise.all([
    getIntegrationConfig<GoogleConfig>("GOOGLE"),
    getIntegrationConfig<AiConfig>("AI"),
    getIntegrationConfig<EmailConfig>("EMAIL"),
    getIntegrationConfig<WhatsAppConfig>("WHATSAPP"),
    getIntegrationConfig<MetricoolConfig>("METRICOOL"),
    getIntegrationConfig<MetaConfig>("META"),
    getIntegrationConfig<CanvaConfig>("CANVA"),
    prisma.project.findMany({ orderBy: { name: "asc" } }),
  ]);

  return NextResponse.json({
    redirectUri: getGoogleRedirectUri(origin),
    canvaRedirectUri: getCanvaRedirectUri(origin),
    google: {
      connected: Boolean(google.enabled && google.config.accessToken),
      hasCredentials: Boolean(google.config.clientId && google.config.clientSecret),
      clientId: google.config.clientId || "",
      clientSecret: google.config.clientSecret || "",
      hasClientSecret: Boolean(google.config.clientSecret),
      userEmail: google.config.userEmail || google.accountLabel || "",
    },
    ai: {
      enabled: Boolean(ai.config.geminiApiKey || ai.config.openaiApiKey),
      activeProvider: ai.config.activeProvider || "GEMINI",
      geminiModel: ai.config.geminiModel || "gemini-3.8-flash",
      openaiModel: ai.config.openaiModel || "gpt-4o-mini",
      geminiApiKey: ai.config.geminiApiKey || "",
      openaiApiKey: ai.config.openaiApiKey || "",
      hasGeminiKey: Boolean(ai.config.geminiApiKey),
      geminiKeyPreview: maskSecret(ai.config.geminiApiKey),
      hasOpenaiKey: Boolean(ai.config.openaiApiKey),
      openaiKeyPreview: maskSecret(ai.config.openaiApiKey),
    },
    email: {
      enabled: Boolean(
        (email.config.mode === "RESEND" && email.config.resendApiKey) ||
          (email.config.smtpUser && email.config.smtpPass)
      ),
      mode: email.config.mode || "SMTP",
      smtpHost: email.config.smtpHost || "smtp.gmail.com",
      smtpPort: email.config.smtpPort || 465,
      smtpUser: email.config.smtpUser || "",
      hasSmtpPass: Boolean(email.config.smtpPass),
      fromEmail: email.config.fromEmail || "",
      hasResendKey: Boolean(email.config.resendApiKey),
    },
    whatsapp: {
      enabled: Boolean(whatsapp.config.apiToken && whatsapp.config.phoneNumberId),
      apiToken: whatsapp.config.apiToken || "",
      phoneNumberId: whatsapp.config.phoneNumberId || "",
      verifyToken: whatsapp.config.verifyToken || "cranealo-webhook-verify-2026",
      hasApiToken: Boolean(whatsapp.config.apiToken),
    },
    metricool: {
      enabled: Boolean(metricool.config.apiToken),
      apiToken: metricool.config.apiToken || "",
      userId: metricool.config.userId || "",
      hasApiToken: Boolean(metricool.config.apiToken),
    },
    meta: {
      enabled: Boolean(meta.config.accessToken),
      accessToken: meta.config.accessToken || "",
      appId: meta.config.appId || "",
      hasAccessToken: Boolean(meta.config.accessToken),
    },
    canva: {
      connected: Boolean(canva.enabled && canva.config.accessToken),
      hasCredentials: Boolean(canva.config.clientId && canva.config.clientSecret),
      clientId: canva.config.clientId || "",
      clientSecret: canva.config.clientSecret || "",
      userName: canva.config.userName || "",
    },
    projects,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Assign real Google Drive folder to a client project
    if (body.action === "ASSIGN_DRIVE_FOLDER") {
      const updated = await prisma.project.update({
        where: { id: body.projectId },
        data: {
          driveFolderId: body.folderId || "",
          driveFolderName: body.folderName || "",
          driveFolderUrl: body.folderUrl || "",
        },
      });
      return NextResponse.json({ ok: true, project: updated });
    }

    // Disconnect Google
    if (body.action === "DISCONNECT_GOOGLE") {
      await saveIntegrationConfig(
        "GOOGLE",
        { accessToken: "", refreshToken: "", expiresAt: 0, userEmail: "" },
        false,
        ""
      );
      return NextResponse.json({ ok: true });
    }

    // Test Real AI Connection
    if (body.action === "TEST_AI") {
      const { config } = await getIntegrationConfig<AiConfig>("AI");
      const active = config.activeProvider || "GEMINI";
      if (active === "GEMINI") {
        const key = (config.geminiApiKey || "").replace(/[\s"']/g, "");
        if (!key) {
          return NextResponse.json(
            { ok: false, error: "No hay Gemini API Key guardada." },
            { status: 400 }
          );
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
        );
        const json = await res.json();
        if (!res.ok) {
          return NextResponse.json(
            {
              ok: false,
              error: json.error?.message || "API Key de Gemini inválida.",
            },
            { status: 400 }
          );
        }
        const count = Array.isArray(json.models) ? json.models.length : 0;
        return NextResponse.json({
          ok: true,
          message: `✓ Gemini conectado correctamente (${count} modelos disponibles).`,
        });
      } else {
        const key = (config.openaiApiKey || "").replace(/[\s"']/g, "");
        if (!key) {
          return NextResponse.json(
            { ok: false, error: "No hay OpenAI API Key guardada." },
            { status: 400 }
          );
        }
        const res = await fetch("https://api.openai.com/v1/models", {
          headers: { Authorization: `Bearer ${key}` },
        });
        const json = await res.json();
        if (!res.ok) {
          return NextResponse.json(
            { ok: false, error: json.error?.message || "API Key de OpenAI inválida." },
            { status: 400 }
          );
        }
        return NextResponse.json({
          ok: true,
          message: "✓ OpenAI conectado correctamente.",
        });
      }
    }

    // Test Real Email
    if (body.action === "TEST_EMAIL") {
      const origin = new URL(request.url).origin;
      const result = await sendRealEmail({
        to: body.testTo,
        subject: "[Cranealo Studio] Prueba de conexión de Email real ✓",
        message:
          "¡Excelente! Tu correo ya está conectado a Cranealo Studio. A partir de ahora tus clientes recibirán enlaces mágicos Zero-Login y botones de aprobación en 1 clic.",
        magicUrl: `${origin}/r/crn_reel_origen_01`,
        approveUrl: `${origin}/api/magic/apr_reel_origen_01/approve`,
        assetCode: "TEST",
      });
      return NextResponse.json(result, { status: result.sent ? 200 : 400 });
    }

    // Test Real WhatsApp
    if (body.action === "TEST_WHATSAPP") {
      const origin = new URL(request.url).origin;
      const result = await sendRealWhatsApp({
        toPhone: body.testPhone,
        message:
          "Hola 👋 Prueba exitosa de conexión real desde Cranealo Studio.",
        magicUrl: `${origin}/r/crn_reel_origen_01`,
        approveToken: "apr_reel_origen_01",
        magicToken: "crn_reel_origen_01",
      });
      return NextResponse.json(result, { status: result.sent ? 200 : 400 });
    }

    // Assign real Metricool Brand (blogId) to a client project
    if (body.action === "ASSIGN_METRICOOL_BRAND") {
      const updated = await prisma.project.update({
        where: { id: body.projectId },
        data: {
          metricoolBlogId: body.blogId || "",
          metricoolBrand: body.brandName || "",
        },
      });
      return NextResponse.json({ ok: true, project: updated });
    }

    // Test Metricool Token & Fetch Brands
    if (body.action === "TEST_METRICOOL") {
      const result = await fetchMetricoolBrands(body.apiToken, body.userId);
      if (result.ok && result.detectedUserId) {
        await saveIntegrationConfig(
          "METRICOOL",
          { userId: result.detectedUserId },
          true
        );
      }
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    }

    // Assign Meta Official Page + Instagram Business Account to a client project
    if (body.action === "ASSIGN_META_ACCOUNT") {
      const updated = await prisma.project.update({
        where: { id: body.projectId },
        data: {
          metaPageId: body.pageId || "",
          metaPageName: body.pageName || "",
          metaIgAccountId: body.igAccountId || "",
          metaIgUsername: body.igUsername || "",
        },
      });
      return NextResponse.json({ ok: true, project: updated });
    }

    // Test Meta Graph API Token & Fetch Pages + Instagram Business Accounts
    if (body.action === "TEST_META") {
      const result = await fetchMetaAccounts(body.accessToken);
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    }

    // Disconnect Canva
    if (body.action === "DISCONNECT_CANVA") {
      await saveIntegrationConfig(
        "CANVA",
        { accessToken: "", refreshToken: "", expiresAt: 0, userName: "" },
        false,
        ""
      );
      return NextResponse.json({ ok: true });
    }

    // Save provider settings
    const provider = body.provider as ProviderKey;
    if (
      !["GOOGLE", "AI", "EMAIL", "WHATSAPP", "METRICOOL", "META", "CANVA"].includes(
        provider
      )
    ) {
      return NextResponse.json({ error: "Proveedor inválido" }, { status: 400 });
    }

    // Strip empty secrets so saving other fields doesn't wipe saved keys
    const cleanConfig: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(body.config || {})) {
      if (
        (k.toLowerCase().includes("secret") ||
          k.toLowerCase().includes("key") ||
          k.toLowerCase().includes("pass") ||
          k.toLowerCase().includes("token")) &&
        v === ""
      ) {
        continue;
      }
      cleanConfig[k] = v;
    }

    await saveIntegrationConfig(provider, cleanConfig, true, body.accountLabel || "");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/integrations error:", error);
    return NextResponse.json(
      { error: "Error guardando configuración" },
      { status: 500 }
    );
  }
}

export const PUT = POST;
