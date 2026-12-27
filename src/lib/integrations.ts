import { prisma } from "./prisma";

export type ProviderKey =
  | "GOOGLE"
  | "AI"
  | "EMAIL"
  | "WHATSAPP"
  | "METRICOOL"
  | "META"
  | "CANVA";

export interface CanvaConfig {
  clientId?: string;
  clientSecret?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  codeVerifier?: string;
  userName?: string;
}

export interface MetaConfig {
  accessToken?: string;
  appId?: string;
  pageTokens?: Record<string, string>; // pageId -> page access_token
}

export interface MetricoolConfig {
  apiToken?: string;
  userId?: string;
}

export interface GoogleConfig {
  clientId?: string;
  clientSecret?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  userEmail?: string;
}

export interface AiConfig {
  activeProvider?: "GEMINI" | "OPENAI";
  geminiApiKey?: string;
  geminiModel?: string;
  openaiApiKey?: string;
  openaiModel?: string;
}

export interface EmailConfig {
  mode?: "SMTP" | "RESEND";
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  fromEmail?: string;
  resendApiKey?: string;
}

export interface WhatsAppConfig {
  apiToken?: string;
  phoneNumberId?: string;
  verifyToken?: string;
  businessName?: string;
}

export async function getIntegrationConfig<T>(provider: ProviderKey): Promise<{
  enabled: boolean;
  accountLabel: string;
  config: T;
}> {
  const row = await prisma.appIntegration.findUnique({ where: { provider } });
  let parsed: Record<string, unknown> = {};
  if (row?.configJson) {
    try {
      parsed = JSON.parse(row.configJson);
    } catch {
      parsed = {};
    }
  }

  // Merge .env defaults cleanly without overwriting saved UI values
  if (provider === "GOOGLE") {
    parsed = {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      ...parsed,
    };
  } else if (provider === "AI") {
    parsed = {
      activeProvider: process.env.GEMINI_API_KEY ? "GEMINI" : "OPENAI",
      geminiApiKey: process.env.GEMINI_API_KEY || "",
      geminiModel: "gemini-3.8-flash",
      openaiApiKey: process.env.OPENAI_API_KEY || "",
      openaiModel: "gpt-4o-mini",
      ...parsed,
    };
  } else if (provider === "EMAIL") {
    parsed = {
      mode: process.env.RESEND_API_KEY ? "RESEND" : "SMTP",
      smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
      smtpPort: Number(process.env.SMTP_PORT || 465),
      smtpUser: process.env.SMTP_USER || "",
      smtpPass: process.env.SMTP_PASS || "",
      fromEmail: process.env.EMAIL_FROM || "Cranealo Studio <revisiones@cranealo.com>",
      resendApiKey: process.env.RESEND_API_KEY || "",
      ...parsed,
    };
  } else if (provider === "WHATSAPP") {
    parsed = {
      apiToken: process.env.WHATSAPP_API_TOKEN || "",
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "cranealo-webhook-verify-2026",
      ...parsed,
    };
  } else if (provider === "METRICOOL") {
    parsed = {
      apiToken: process.env.METRICOOL_API_TOKEN || "",
      userId: process.env.METRICOOL_USER_ID || "",
      ...parsed,
    };
  }

  return {
    enabled: row?.enabled ?? false,
    accountLabel: row?.accountLabel ?? "",
    config: parsed as T,
  };
}

export async function saveIntegrationConfig(
  provider: ProviderKey,
  config: Record<string, unknown>,
  enabled: boolean,
  accountLabel = ""
) {
  const existing = await prisma.appIntegration.findUnique({
    where: { provider },
  });
  let prev: Record<string, unknown> = {};
  if (existing?.configJson) {
    try {
      prev = JSON.parse(existing.configJson);
    } catch {
      prev = {};
    }
  }

  const merged = { ...prev, ...config };

  return prisma.appIntegration.upsert({
    where: { provider },
    update: {
      enabled,
      accountLabel: accountLabel || existing?.accountLabel || "",
      configJson: JSON.stringify(merged),
    },
    create: {
      provider,
      enabled,
      accountLabel,
      configJson: JSON.stringify(merged),
    },
  });
}
