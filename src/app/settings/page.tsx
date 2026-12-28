"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Sparkles,
  MessageCircle,
  CheckCircle2,
  AlertCircle,
  Save,
  Send,
  RefreshCw,
  LogOut,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  FileText,
  FileSpreadsheet,
  Mail,
  Users,
  Zap,
  Plug,
  Eye,
  EyeOff,
} from "lucide-react";
import { StudioNavbar } from "@/components/StudioNavbar";
import { TeamSettingsTab } from "@/components/settings/TeamSettingsTab";
import { AutomationsSettingsTab } from "@/components/settings/AutomationsSettingsTab";
import {
  DriveFolderPickerModal,
  SelectedDriveFolder,
} from "@/components/DriveFolderPickerModal";

interface SettingsPayload {
  redirectUri: string;
  canvaRedirectUri?: string;
  google: {
    connected: boolean;
    hasCredentials: boolean;
    clientId: string;
    clientSecret?: string;
    hasClientSecret: boolean;
    userEmail: string;
  };
  ai: {
    enabled: boolean;
    activeProvider: "GEMINI" | "OPENAI";
    geminiModel: string;
    openaiModel: string;
    geminiApiKey?: string;
    openaiApiKey?: string;
    hasGeminiKey: boolean;
    geminiKeyPreview: string;
    hasOpenaiKey: boolean;
    openaiKeyPreview: string;
  };
  whatsapp: {
    enabled: boolean;
    apiToken?: string;
    phoneNumberId: string;
    verifyToken: string;
    hasApiToken: boolean;
  };
  metricool?: {
    enabled: boolean;
    apiToken?: string;
    userId?: string;
    hasApiToken: boolean;
  };
  meta?: {
    enabled: boolean;
    accessToken?: string;
    appId?: string;
    hasAccessToken: boolean;
  };
  canva?: {
    connected: boolean;
    hasCredentials: boolean;
    clientId: string;
    clientSecret?: string;
    userName: string;
  };
  projects: Array<{
    id: string;
    name: string;
    driveFolderId: string;
    driveFolderName: string;
    driveFolderUrl: string;
    metricoolBlogId?: string;
    metricoolBrand?: string;
    metaPageId?: string;
    metaPageName?: string;
    metaIgAccountId?: string;
    metaIgUsername?: string;
  }>;
}

interface DriveFolder {
  id: string;
  name: string;
  webViewLink: string;
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<"integrations" | "team" | "automations">("integrations");
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [drivePickerProject, setDrivePickerProject] = useState<{
    id: string;
    name: string;
    driveFolderId: string;
  } | null>(null);
  const [showGoogleSetup, setShowGoogleSetup] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Google one-time OAuth app credentials
  const [gClientId, setGClientId] = useState("");
  const [gClientSecret, setGClientSecret] = useState("");
  const [testEmailTo, setTestEmailTo] = useState("");

  // AI form
  const [aiProvider, setAiProvider] = useState<"GEMINI" | "OPENAI">("GEMINI");
  const [geminiKey, setGeminiKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");
  const [showKeys, setShowKeys] = useState(false);

  // WhatsApp form
  const [waToken, setWaToken] = useState("");
  const [waPhoneId, setWaPhoneId] = useState("");
  const [waVerify, setWaVerify] = useState("cranealo-webhook-verify-2026");
  const [testWaPhone, setTestWaPhone] = useState("");

  // Metricool form
  const [mcToken, setMcToken] = useState("");
  const [mcUserId, setMcUserId] = useState("");
  const [mcBrands, setMcBrands] = useState<
    Array<{ blogId: string; label: string }>
  >([]);
  const [loadingMc, setLoadingMc] = useState(false);

  // Meta Graph API Official form
  const [metaToken, setMetaToken] = useState("");
  const [canvaClientId, setCanvaClientId] = useState("");
  const [canvaClientSecret, setCanvaClientSecret] = useState("");
  const [metaAccounts, setMetaAccounts] = useState<
    Array<{
      pageId: string;
      pageName: string;
      igAccountId?: string;
      igUsername?: string;
      igFollowers?: number;
      fanCount?: number;
    }>
  >([]);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [metaMetricsPreview, setMetaMetricsPreview] = useState<
    Record<
      string,
      {
        instagram?: {
          username: string;
          followers: number;
          mediaCount: number;
          avgEngagementRate: number;
        };
        facebook?: { pageName: string; fans: number };
      }
    >
  >({});

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5500);
  };

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/integrations", { cache: "no-store" });
    const json: SettingsPayload = await res.json();
    setData(json);
    setGClientId(json.google.clientId || "");
    setGClientSecret(json.google.clientSecret || "");
    setAiProvider(json.ai.activeProvider || "GEMINI");
    setGeminiKey(json.ai.geminiApiKey || "");
    setOpenaiKey(json.ai.openaiApiKey || "");
    setWaToken(json.whatsapp.apiToken || "");
    setWaPhoneId(json.whatsapp.phoneNumberId || "");
    setWaVerify(json.whatsapp.verifyToken || "cranealo-webhook-verify-2026");
    setMcToken(json.metricool?.apiToken || "");
    setMcUserId(json.metricool?.userId || "");
    setMetaToken(json.meta?.accessToken || "");
    setCanvaClientId(json.canva?.clientId || "");
    setCanvaClientSecret(json.canva?.clientSecret || "");
    if (!json.google.hasCredentials) {
      setShowGoogleSetup(true);
    }
  }, []);

  const loadDriveFolders = useCallback(async () => {
    setLoadingFolders(true);
    try {
      const res = await fetch("/api/integrations/google/folders");
      const json = await res.json();
      if (json.connected) {
        setFolders(json.folders || []);
      }
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    const params = new URLSearchParams(window.location.search);
    if (params.get("google") === "connected") {
      showToast(
        "ok",
        "✓ ¡Google Workspace conectado! Drive, Docs, Sheets y Gmail ya están activos."
      );
    } else if (params.get("google_error")) {
      showToast("err", `Error conectando Google: ${params.get("google_error")}`);
      setShowGoogleSetup(true);
    } else if (params.get("canva") === "connected") {
      showToast("ok", "✓ ¡Canva conectado! Ya puedes importar artes y carruseles directo en cualquier pieza.");
    } else if (params.get("canva_error")) {
      showToast("err", `Error conectando Canva: ${params.get("canva_error")}`);
    }
  }, [loadSettings]);

  useEffect(() => {
    if (data?.google.connected) {
      loadDriveFolders();
    }
  }, [data?.google.connected, loadDriveFolders]);

  const saveProvider = async (
    provider: "GOOGLE" | "AI" | "WHATSAPP" | "METRICOOL" | "META" | "CANVA",
    config: Record<string, unknown>,
    successMsg: string
  ) => {
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, config }),
    });
    if (res.ok) {
      showToast("ok", successMsg);
      await loadSettings();
    } else {
      showToast("err", "No se pudo guardar la configuración.");
    }
  };

  const assignFolder = async (projectId: string, folderId: string) => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ASSIGN_DRIVE_FOLDER",
        projectId,
        folderId: folder.id,
        folderName: `Google Drive / ${folder.name}`,
        folderUrl: folder.webViewLink,
      }),
    });
    if (res.ok) {
      showToast("ok", `Carpeta "${folder.name}" vinculada al cliente.`);
      await loadSettings();
    }
  };

  const handleTestEmail = async () => {
    if (!testEmailTo.trim()) return;
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TEST_EMAIL", testTo: testEmailTo.trim() }),
    });
    const json = await res.json();
    if (json.sent) {
      showToast("ok", `✓ Correo real enviado a ${testEmailTo} desde ${json.provider}!`);
    } else {
      showToast("err", `Error enviando Gmail: ${json.error || "Reconecta Google con permiso de Gmail"}`);
    }
  };

  const handleTestWhatsApp = async () => {
    if (!testWaPhone.trim()) return;
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TEST_WHATSAPP",
        testPhone: testWaPhone.trim(),
      }),
    });
    const json = await res.json();
    if (json.sent) {
      showToast("ok", `✓ WhatsApp real enviado a ${testWaPhone}!`);
    } else {
      showToast("err", `WhatsApp Cloud API: ${json.error || "Revisa token y Phone ID"}`);
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col">
        <StudioNavbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#4C2371] border-t-transparent animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <StudioNavbar />

      <section className="paper-grain border-b border-[#4C2371]/15">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 space-y-5">
          <div>
            <span className="font-tech text-[10px] text-[#4C2371] block mb-1">
              • CENTRO DE CONFIGURACIÓN · CRANEALO STUDIO
            </span>
            <h1 className="font-display font-extrabold text-3xl text-[#080E12]">
              Ajustes del{" "}
              <span className="font-editorial text-[#7E4CA5]">Estudio.</span>
            </h1>
            <p className="text-sm text-[#4E4756] mt-1 max-w-2xl">
              Conecta Google Workspace (Drive + Docs + Sheets + Gmail) e IA real, gestiona tu equipo con roles y activa automatizaciones internas en 1 clic.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "integrations", label: "Integraciones", icon: Plug },
              { id: "team", label: "Equipo y Roles", icon: Users },
              { id: "automations", label: "Automatizaciones", icon: Zap },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    setActiveTab(t.id as "integrations" | "team" | "automations")
                  }
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    activeTab === t.id
                      ? "bg-[#4C2371] text-white shadow-sm"
                      : "bg-white text-[#4E4756] border border-[#4C2371]/15 hover:border-[#4C2371]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {toast && (
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            className={`p-4 rounded-2xl border flex items-center gap-2.5 text-sm font-medium ${
              toast.type === "ok"
                ? "bg-[#080E12] text-white border-[#00D294]"
                : "bg-red-50 text-red-900 border-red-300"
            }`}
          >
            {toast.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-[#00D294] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {activeTab === "team" && <TeamSettingsTab onToast={showToast} />}
        {activeTab === "automations" && <AutomationsSettingsTab onToast={showToast} />}
        {activeTab === "integrations" && (
        <>
        {/* Global Eye Toggle Bar for All Secrets/Keys */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white border border-[#4C2371]/15 shadow-xs">
          <span className="text-xs text-[#4E4756]">
            Todas tus credenciales y tokens se guardan cifrados en tu base de datos.
          </span>
          <button
            type="button"
            onClick={() => setShowKeys((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-all border ${
              showKeys
                ? "bg-[#4C2371] text-white border-[#4C2371]"
                : "bg-[#F6F3FA] text-[#4C2371] border-[#4C2371]/20 hover:bg-[#4C2371]/10"
            }`}
          >
            {showKeys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>
              {showKeys ? "Ocultar todas las claves" : "Ver todas las claves y secretos"}
            </span>
          </button>
        </div>

        {/* ================================================================ */}
        {/* 1. UNIFIED GOOGLE WORKSPACE CARD (DRIVE + DOCS + SHEETS + GMAIL) */}
        {/* ================================================================ */}
        <section className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="font-tech text-[9px] px-2.5 py-0.5 rounded-full bg-[#4C2371]/10 text-[#4C2371] font-bold">
                  1 SOLO INICIO DE SESIÓN
                </span>
                {data.google.connected && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#046C4E] bg-[#00D294]/15 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {data.google.userEmail}
                  </span>
                )}
              </div>
              <h2 className="font-display font-extrabold text-xl text-[#080E12]">
                Google Workspace (Drive + Docs + Sheets + Gmail)
              </h2>
              <p className="text-xs text-[#4E4756] max-w-xl">
                Al aceptar los permisos con tu cuenta de Google Workspace, Cranealo Studio crea guiones en Docs, parrillas en Sheets dentro de cada carpeta de cliente y envía correos reales desde tu Gmail.
              </p>
            </div>

            {/* Single Prominent Google Sign-In Button */}
            <div className="flex flex-col items-end gap-2">
              <a
                href="/api/integrations/google/auth"
                className="inline-flex items-center gap-3 rounded-full bg-[#080E12] hover:bg-[#4C2371] text-white px-6 py-3 text-sm font-bold shadow-md transition-all"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.65z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z"
                  />
                </svg>
                <span>
                  {data.google.connected
                    ? "Reconectar con Google"
                    : "Continuar con Google"}
                </span>
              </a>

              {data.google.connected && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/integrations", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "DISCONNECT_GOOGLE" }),
                    });
                    await loadSettings();
                    showToast("ok", "Cuenta de Google desconectada.");
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  Desconectar cuenta
                </button>
              )}
            </div>
          </div>

          {/* 4 Permissions Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: "Google Drive", sub: "Carpetas clientes", icon: FolderOpen },
              { label: "Google Docs", sub: "Guiones de video", icon: FileText },
              { label: "Google Sheets", sub: "Parrillas 11 col.", icon: FileSpreadsheet },
              { label: "Gmail (G Suite)", sub: "Envío de correos", icon: Mail },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
                    data.google.connected
                      ? "bg-[#00D294]/10 border-[#00D294]/40"
                      : "bg-[#F6F3FA] border-[#4C2371]/10"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      data.google.connected ? "text-[#046C4E]" : "text-[#4C2371]"
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold text-[#080E12] leading-tight">
                      {item.label}
                    </div>
                    <div className="text-[10px] text-[#4E4756]">{item.sub}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Test Gmail directly when connected */}
          {data.google.connected && (
            <div className="p-3.5 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-[#080E12]">
                Probar envío real desde tu Gmail ({data.google.userEmail}):
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="destino@ejemplo.com"
                  className="rounded-full border border-[#4C2371]/20 bg-white px-3.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleTestEmail}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00D294] text-[#080E12] px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar prueba</span>
                </button>
              </div>
            </div>
          )}

          {/* Collapsible 1-time Google OAuth App Setup */}
          <div className="border-t border-[#4C2371]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowGoogleSetup((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4C2371] cursor-pointer"
            >
              {showGoogleSetup ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
              <span>
                Configuración única de app Google Cloud{" "}
                {data.google.hasCredentials ? "(✓ ya configurada)" : "(requerida 1 sola vez)"}
              </span>
            </button>

            {showGoogleSetup && (
              <div className="mt-3 p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-3">
                <p className="text-xs text-[#4E4756] leading-relaxed">
                  Por seguridad de Google, cualquier app local necesita su propio{" "}
                  <strong>Client ID</strong> y <strong>Client Secret</strong> una sola vez (habilita{" "}
                  <em>Google Drive API</em> y <em>Gmail API</em> en Google Cloud Console y agrega esta URI):{" "}
                  <code className="bg-white px-2 py-0.5 rounded text-[#4C2371] select-all">
                    {data.redirectUri}
                  </code>
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={gClientId}
                    onChange={(e) => setGClientId(e.target.value)}
                    placeholder="Google Client ID (xxxx.apps.googleusercontent.com)"
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-mono"
                  />
                  <div className="relative">
                    <input
                      type={showKeys ? "text" : "password"}
                      value={gClientSecret}
                      onChange={(e) => setGClientSecret(e.target.value)}
                      placeholder={
                        data.google.hasClientSecret
                          ? "Client Secret guardado (dejar vacío para conservar)"
                          : "Google Client Secret (GOCSPX-...)"
                      }
                      className="w-full rounded-xl border border-[#4C2371]/20 bg-white pl-3 pr-9 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeys((v) => !v)}
                      title={showKeys ? "Ocultar claves" : "Ver todas las claves"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4E4756] hover:text-[#4C2371] cursor-pointer"
                    >
                      {showKeys ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    saveProvider(
                      "GOOGLE",
                      { clientId: gClientId.trim(), clientSecret: gClientSecret.trim() },
                      "✓ App Google configurada. Ahora haz clic en 'Continuar con Google'."
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#4C2371] text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar y habilitar botón Google</span>
                </button>
              </div>
            )}
          </div>

          {/* Client Drive Folder Picker when Connected */}
          {data.google.connected && (
            <div className="pt-4 border-t border-[#4C2371]/15 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-tech text-[10px] text-[#4C2371]">
                  CARPETA REAL DE GOOGLE DRIVE POR CLIENTE
                </span>
                <button
                  type="button"
                  onClick={loadDriveFolders}
                  className="inline-flex items-center gap-1 text-xs text-[#4C2371] hover:underline cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingFolders ? "animate-spin" : ""}`} />
                  <span>Actualizar carpetas ({folders.length})</span>
                </button>
              </div>
              <div className="space-y-2">
                {data.projects.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-display font-bold text-sm text-[#080E12]">
                        {p.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#4E4756]">
                        {p.driveFolderId
                          ? `✓ ${p.driveFolderName}`
                          : "Elige una carpeta de tu Drive"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDrivePickerProject({
                          id: p.id,
                          name: p.name,
                          driveFolderId: p.driveFolderId || "",
                        })
                      }
                      className="inline-flex items-center gap-2 rounded-full border border-[#4C2371]/25 bg-white hover:bg-[#4C2371] hover:text-white px-4 py-1.5 text-xs font-semibold text-[#4C2371] transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>
                        {p.driveFolderId ? "Cambiar carpeta..." : "Explorar Drive..."}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* 2. IA REAL (GEMINI / OPENAI)                                     */}
        {/* ================================================================ */}
        <section className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FACC15]/25 text-[#080E12] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#080E12]">
                  Motor de IA Real (Guiones + Storyboard Sketch Art + Metricool PDF)
                </h2>
                <p className="text-xs text-[#4E4756]">
                  1 sola clave de{" "}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#4C2371] font-semibold underline"
                  >
                    Google AI Studio (Gemini)
                  </a>{" "}
                  activa texto real + ilustraciones Sketch Art con avatares + lectura de PDFs.
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                data.ai.enabled
                  ? "bg-[#00D294]/15 text-[#046C4E]"
                  : "bg-[#FACC15]/30 text-[#080E12]"
              }`}
            >
              {data.ai.enabled
                ? `✓ IA Real Activa (${data.ai.activeProvider})`
                : "Pendiente API Key"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {(["GEMINI", "OPENAI"] as const).map((prov) => (
              <button
                key={prov}
                type="button"
                onClick={() => setAiProvider(prov)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                  aiProvider === prov
                    ? "bg-[#4C2371] text-white border-[#4C2371]"
                    : "bg-[#F6F3FA] text-[#4E4756] border-[#4C2371]/15"
                }`}
              >
                {prov === "GEMINI" ? "Google Gemini (Recomendado)" : "OpenAI (GPT-4o + DALL·E 3)"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                GEMINI API KEY {data.ai.hasGeminiKey && `(${data.ai.geminiKeyPreview})`}
              </label>
              <input
                type={showKeys ? "text" : "password"}
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                OPENAI API KEY {data.ai.hasOpenaiKey && `(${data.ai.openaiKeyPreview})`}
              </label>
              <input
                type={showKeys ? "text" : "password"}
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder="sk-proj-..."
                className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                saveProvider(
                  "AI",
                  {
                    activeProvider: aiProvider,
                    geminiApiKey: geminiKey.replace(/[\s"']/g, ""),
                    openaiApiKey: openaiKey.replace(/[\s"']/g, ""),
                  },
                  `✓ API Key (${aiProvider}) guardada. Haz clic en 'Probar conexión IA' para validarla.`
                )
              }
              className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2 text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar API Key de IA</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const res = await fetch("/api/integrations", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "TEST_AI" }),
                });
                const json = await res.json();
                showToast(json.ok ? "ok" : "err", json.message || json.error || "Error");
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00D294] text-[#080E12] px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Probar conexión IA</span>
            </button>

            <button
              type="button"
              onClick={() => setShowKeys((v) => !v)}
              className="text-xs text-[#4C2371] hover:underline cursor-pointer"
            >
              {showKeys ? "Ocultar claves" : "Mostrar claves para revisar"}
            </button>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 3. METRICOOL API (PROGRAMACIÓN DIRECTA DE REDES SOCIALES)        */}
        {/* ================================================================ */}
        <section className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#4C2371] text-[#FACC15] flex items-center justify-center font-display font-extrabold text-sm">
                MC
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#080E12]">
                  Metricool API (Programación Directa)
                </h2>
                <p className="text-xs text-[#4E4756]">
                  Pega tu <strong>Token API de Metricool</strong> (<code>X-Mc-Auth</code>) para vincular cada cliente con su marca en Metricool y programar contenido directo al aprobarse.
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                data.metricool?.enabled
                  ? "bg-[#00D294]/15 text-[#046C4E]"
                  : "bg-[#F6F3FA] text-[#4E4756]"
              }`}
            >
              {data.metricool?.enabled ? "✓ Token Metricool Guardado" : "Pendiente Token"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                METRICOOL API TOKEN (X-MC-AUTH)
              </label>
              <input
                type={showKeys ? "text" : "password"}
                value={mcToken}
                onChange={(e) => setMcToken(e.target.value)}
                placeholder="Pega aquí tu token API de Metricool..."
                className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                USER ID (OPCIONAL — SE AUTO-DETECTA)
              </label>
              <input
                type="text"
                value={mcUserId}
                onChange={(e) => setMcUserId(e.target.value)}
                placeholder="Ej. 1234567"
                className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                saveProvider(
                  "METRICOOL",
                  {
                    apiToken: mcToken.replace(/[\s"']/g, ""),
                    userId: mcUserId.trim(),
                  },
                  "✓ Token API de Metricool guardado."
                )
              }
              className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2 text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar Metricool</span>
            </button>

            <button
              type="button"
              disabled={loadingMc}
              onClick={async () => {
                setLoadingMc(true);
                try {
                  const res = await fetch("/api/integrations", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "TEST_METRICOOL",
                      apiToken: mcToken.replace(/[\s"']/g, ""),
                      userId: mcUserId.trim(),
                    }),
                  });
                  const json = await res.json();
                  if (json.ok) {
                    setMcBrands(json.brands || []);
                    if (json.detectedUserId) setMcUserId(json.detectedUserId);
                    showToast(
                      "ok",
                      `✓ Metricool conectado: ${(json.brands || []).length} marca(s) encontrada(s).`
                    );
                  } else {
                    showToast("err", json.error || "Error conectando Metricool");
                  }
                } finally {
                  setLoadingMc(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00D294] text-[#080E12] px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingMc ? "animate-spin" : ""}`} />
              <span>Probar y cargar marcas de Metricool</span>
            </button>
          </div>

          {/* Link Metricool Brands to Clients */}
          {mcBrands.length > 0 && (
            <div className="pt-3 border-t border-[#4C2371]/15 space-y-2">
              <div className="font-tech text-[10px] text-[#4C2371]">
                VINCULAR CADA CLIENTE CON SU MARCA EN METRICOOL
              </div>
              {data.projects.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-display font-bold text-xs text-[#080E12]">
                      {p.name}
                    </div>
                    <div className="text-[10px] font-mono text-[#4E4756]">
                      {p.metricoolBlogId
                        ? `✓ Vinculado: ${p.metricoolBrand} (ID ${p.metricoolBlogId})`
                        : "Sin marca de Metricool vinculada"}
                    </div>
                  </div>
                  <select
                    value={p.metricoolBlogId || ""}
                    onChange={async (e) => {
                      const b = mcBrands.find((m) => m.blogId === e.target.value);
                      if (!b) return;
                      await fetch("/api/integrations", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "ASSIGN_METRICOOL_BRAND",
                          projectId: p.id,
                          blogId: b.blogId,
                          brandName: b.label,
                        }),
                      });
                      await loadSettings();
                      showToast("ok", `✓ ${p.name} vinculado a Metricool (${b.label}).`);
                    }}
                    className="rounded-xl border border-[#4C2371]/25 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="">Seleccionar marca Metricool...</option>
                    {mcBrands.map((b) => (
                      <option key={b.blogId} value={b.blogId}>
                        {b.label} (ID {b.blogId})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* 4. META GRAPH API OFICIAL (MÉTRICAS REALES + PUBLICACIÓN DIRECTA)*/}
        {/* ================================================================ */}
        <section className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center font-display font-extrabold text-lg">
                ∞
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#080E12]">
                  Meta Graph API Oficial (Instagram + Facebook)
                </h2>
                <p className="text-xs text-[#4E4756]">
                  Conecta tu System User Token o Access Token de Meta Business Suite para consultar <strong>métricas reales</strong> (seguidores, engagement, posts) y <strong>publicar directo</strong> Reels, Carruseles e Imágenes sin intermediarios.
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                data.meta?.enabled
                  ? "bg-[#00D294]/15 text-[#046C4E]"
                  : "bg-[#F6F3FA] text-[#4E4756]"
              }`}
            >
              {data.meta?.enabled ? "✓ Meta API Conectada" : "Opcional"}
            </span>
          </div>

          <div>
            <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
              META GRAPH API ACCESS TOKEN (PERMISOS: pages_show_list, instagram_basic, instagram_content_publish, pages_manage_posts)
            </label>
            <input
              type={showKeys ? "text" : "password"}
              value={metaToken}
              onChange={(e) => setMetaToken(e.target.value)}
              placeholder="EAAxxxx... (Token de Meta Business Suite / Graph API Explorer)"
              className="w-full rounded-xl border border-[#4C2371]/20 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                saveProvider(
                  "META",
                  { accessToken: metaToken.replace(/[\s"']/g, "") },
                  "✓ Token de Meta Graph API guardado."
                )
              }
              className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2 text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar Meta API</span>
            </button>

            <button
              type="button"
              disabled={loadingMeta}
              onClick={async () => {
                setLoadingMeta(true);
                try {
                  const res = await fetch("/api/integrations", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "TEST_META",
                      accessToken: metaToken.replace(/[\s"']/g, ""),
                    }),
                  });
                  const json = await res.json();
                  if (json.ok) {
                    setMetaAccounts(json.accounts || []);
                    await loadSettings();
                    showToast(
                      "ok",
                      `✓ Meta conectado: ${(json.accounts || []).length} página(s) encontradas.`
                    );
                  } else {
                    showToast("err", json.error || "Error conectando Meta Graph API");
                  }
                } finally {
                  setLoadingMeta(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00D294] text-[#080E12] px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingMeta ? "animate-spin" : ""}`} />
              <span>Cargar Páginas de Facebook e Instagram</span>
            </button>
          </div>

          {/* Link Meta Pages / IG Business to Clients + Live Metrics Check */}
          {(metaAccounts.length > 0 ||
            data.projects.some((p) => p.metaPageId || p.metaIgAccountId)) && (
            <div className="pt-3 border-t border-[#4C2371]/15 space-y-2">
              <div className="font-tech text-[10px] text-[#4C2371]">
                VINCULAR CADA CLIENTE CON SU PÁGINA DE FACEBOOK + INSTAGRAM BUSINESS
              </div>
              {data.projects.map((p) => {
                const metrics = metaMetricsPreview[p.id];
                return (
                  <div
                    key={p.id}
                    className="p-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-xs text-[#080E12]">
                          {p.name}
                        </div>
                        <div className="text-[10px] font-mono text-[#4E4756]">
                          {p.metaPageId
                            ? `✓ FB: ${p.metaPageName || p.metaPageId}${
                                p.metaIgUsername ? ` · IG: @${p.metaIgUsername}` : ""
                              }`
                            : "Sin cuenta de Meta vinculada"}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {metaAccounts.length > 0 && (
                          <select
                            value={p.metaPageId || ""}
                            onChange={async (e) => {
                              const acc = metaAccounts.find(
                                (a) => a.pageId === e.target.value
                              );
                              if (!acc) return;
                              await fetch("/api/integrations", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "ASSIGN_META_ACCOUNT",
                                  projectId: p.id,
                                  pageId: acc.pageId,
                                  pageName: acc.pageName,
                                  igAccountId: acc.igAccountId || "",
                                  igUsername: acc.igUsername || "",
                                }),
                              });
                              await loadSettings();
                              showToast(
                                "ok",
                                `✓ ${p.name} vinculado a Meta (${acc.pageName}).`
                              );
                            }}
                            className="rounded-xl border border-[#4C2371]/25 bg-white px-3 py-1.5 text-xs font-medium"
                          >
                            <option value="">Seleccionar Página / IG...</option>
                            {metaAccounts.map((acc) => (
                              <option key={acc.pageId} value={acc.pageId}>
                                {acc.pageName}
                                {acc.igUsername ? ` (@${acc.igUsername})` : ""}
                              </option>
                            ))}
                          </select>
                        )}

                        {(p.metaPageId || p.metaIgAccountId) && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch(
                                `/api/projects/${p.id}/meta-metrics`
                              );
                              const json = await res.json();
                              if (json.ok) {
                                setMetaMetricsPreview((prev) => ({
                                  ...prev,
                                  [p.id]: json,
                                }));
                              } else {
                                showToast("err", json.error || "Error cargando métricas");
                              }
                            }}
                            className="px-3 py-1.5 rounded-full bg-white border border-[#4C2371]/20 hover:border-[#4C2371] text-[11px] font-semibold text-[#4C2371] cursor-pointer"
                          >
                            Ver métricas en vivo
                          </button>
                        )}
                      </div>
                    </div>

                    {metrics && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {metrics.instagram && (
                          <>
                            <div className="rounded-xl bg-white p-2 border border-[#4C2371]/10">
                              <div className="text-[9px] font-tech text-[#4E4756]">
                                IG SEGUIDORES
                              </div>
                              <div className="font-mono font-bold text-sm text-[#4C2371]">
                                {metrics.instagram.followers.toLocaleString()}
                              </div>
                            </div>
                            <div className="rounded-xl bg-white p-2 border border-[#4C2371]/10">
                              <div className="text-[9px] font-tech text-[#4E4756]">
                                IG ENGAGEMENT
                              </div>
                              <div className="font-mono font-bold text-sm text-[#046C4E]">
                                {metrics.instagram.avgEngagementRate}%
                              </div>
                            </div>
                            <div className="rounded-xl bg-white p-2 border border-[#4C2371]/10">
                              <div className="text-[9px] font-tech text-[#4E4756]">
                                IG POSTS
                              </div>
                              <div className="font-mono font-bold text-sm text-[#080E12]">
                                {metrics.instagram.mediaCount}
                              </div>
                            </div>
                          </>
                        )}
                        {metrics.facebook && (
                          <div className="rounded-xl bg-white p-2 border border-[#4C2371]/10">
                            <div className="text-[9px] font-tech text-[#4E4756]">
                              FB FANS
                            </div>
                            <div className="font-mono font-bold text-sm text-[#1877F2]">
                              {metrics.facebook.fans.toLocaleString()}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* 5. CANVA CONNECT (IMPORTAR ARTES, CARRUSELES Y VIDEOS DIRECTO)   */}
        {/* ================================================================ */}
        <section className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#00C4CC] to-[#7D2AE8] text-white flex items-center justify-center font-display font-extrabold text-xl">
                C
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#080E12]">
                  Canva Connect (Importar Artes y Carruseles)
                </h2>
                <p className="text-xs text-[#4E4756] max-w-xl">
                  Conecta tu cuenta de Canva para jalar artes, carruseles multipágina y videos directamente a cualquier pieza con el botón <strong>“Importar de Canva”</strong> sin descargar archivos.
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <a
                href="/api/integrations/canva/auth"
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#00C4CC] to-[#7D2AE8] hover:opacity-95 text-white px-5 py-2.5 text-xs font-bold shadow-sm"
              >
                <span className="font-display font-extrabold">C</span>
                <span>
                  {data.canva?.connected
                    ? `Reconectar (${data.canva.userName || "Canva"})`
                    : "Conectar con Canva"}
                </span>
              </a>
              {data.canva?.connected && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/integrations", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "DISCONNECT_CANVA" }),
                    });
                    await loadSettings();
                    showToast("ok", "Cuenta de Canva desconectada.");
                  }}
                  className="text-[11px] text-red-600 hover:underline cursor-pointer"
                >
                  Desconectar Canva
                </button>
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-3">
            <p className="text-[11px] text-[#4E4756]">
              Configuración única de app en <strong>canva.dev</strong> (Canva Connect API → OAuth Redirect URI:{" "}
              <code className="px-1.5 py-0.5 rounded bg-white text-[#4C2371] font-mono">
                {data.canvaRedirectUri || "http://127.0.0.1:3000/api/integrations/canva/callback"}
              </code>
              ):
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={canvaClientId}
                onChange={(e) => setCanvaClientId(e.target.value)}
                placeholder="Canva Client ID (OC-...)"
                className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-mono"
              />
              <input
                type={showKeys ? "text" : "password"}
                value={canvaClientSecret}
                onChange={(e) => setCanvaClientSecret(e.target.value)}
                placeholder="Canva Client Secret (cnvca...)"
                className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                saveProvider(
                  "CANVA",
                  {
                    clientId: canvaClientId.trim(),
                    clientSecret: canvaClientSecret.trim(),
                  },
                  "✓ Credenciales de Canva Connect guardadas. Ya puedes dar clic en 'Conectar con Canva'."
                )
              }
              className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2 text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar credenciales Canva</span>
            </button>
          </div>
        </section>

        {/* ================================================================ */}
        {/* 6. WHATSAPP DIRECTO (INICIO DE CHAT CON LINK ZERO-LOGIN)         */}
        {/* ================================================================ */}
        <section className="bg-white rounded-[28px] border border-[#4C2371]/20 p-6 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#25D366]/20 text-[#046C4E] flex items-center justify-center">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#080E12]">
                  WhatsApp Directo (Inicio de Chat con Link Zero-Login)
                </h2>
                <p className="text-xs text-[#4E4756] max-w-xl">
                  Sin configuraciones ni tokens: en cada pieza el equipo solo da clic en <strong>“Enviar por WhatsApp”</strong> y se abre el chat del cliente (<code>wa.me</code>) con el mensaje listo y su <strong>enlace Zero-Login</strong> para revisar y aprobar.
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#00D294]/15 text-[#046C4E]">
              ✓ Activo sin API Key
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/10 text-xs text-[#4E4756]">
            💡 <strong>Tip:</strong> Guarda el número de WhatsApp de cada cliente en la pestaña <strong>Clientes</strong> (<code>/clients</code>) para que el botón abra directamente su chat. Si el cliente no tiene número guardado, WhatsApp te dejará elegir el chat o grupo al instante.
          </div>
        </section>
        </>
        )}
      </main>

      {drivePickerProject && (
        <DriveFolderPickerModal
          clientName={drivePickerProject.name}
          initialSelectedId={drivePickerProject.driveFolderId}
          onClose={() => setDrivePickerProject(null)}
          onSelect={async (folder: SelectedDriveFolder) => {
            await fetch("/api/integrations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "ASSIGN_DRIVE_FOLDER",
                projectId: drivePickerProject.id,
                folderId: folder.id,
                folderName: `Google Drive / ${folder.name}`,
                folderUrl: folder.webViewLink,
              }),
            });
            setDrivePickerProject(null);
            await loadSettings();
            showToast(
              "ok",
              `✓ Carpeta "${folder.name}" vinculada a ${drivePickerProject.name}.`
            );
          }}
        />
      )}
    </div>
  );
}
