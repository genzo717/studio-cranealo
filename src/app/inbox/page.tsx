"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Mic,
  MessageCircle,
  Mail,
  CheckCircle2,
  ArrowRight,
  Play,
  Square,
  ListTodo,
  RefreshCw,
  Building2,
  AlertCircle,
  KeyRound,
  Copy,
  Check,
} from "lucide-react";
import { StudioNavbar } from "@/components/StudioNavbar";

interface InboundItem {
  id: string;
  channel: string;
  senderName: string;
  senderContact: string;
  subject: string | null;
  rawContent: string;
  audioDuration: number | null;
  transcript: string | null;
  status: string;
  createdAt: string;
  assetId: string | null;
  asset: {
    id: string;
    code: string;
    title: string;
    versions: Array<{ versionNumber: number }>;
  } | null;
}

interface SimpleAsset {
  id: string;
  code: string;
  title: string;
}

interface GmailStatus {
  connected: boolean;
  corporateValid: boolean;
  userEmail: string;
  hasCredentials: boolean;
  redirectUri: string;
}

const PERSONAL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "icloud.com",
]);

export default function InboxPage() {
  const [messages, setMessages] = useState<InboundItem[]>([]);
  const [assets, setAssets] = useState<SimpleAsset[]>([]);
  const [selectedAssetMap, setSelectedAssetMap] = useState<Record<string, string>>({});
  const [assigneeMap, setAssigneeMap] = useState<Record<string, string>>({});
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  // Corporate Gmail state
  const [gmailStatus, setGmailStatus] = useState<GmailStatus | null>(null);
  const [corporateEmailInput, setCorporateEmailInput] = useState("");
  const [syncingGmail, setSyncingGmail] = useState(false);
  const [gmailNotice, setGmailNotice] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Inline OAuth setup drawer when Google Client ID/Secret are missing
  const [showOAuthSetup, setShowOAuthSetup] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleClientSecret, setGoogleClientSecret] = useState("");
  const [savingOAuth, setSavingOAuth] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  const loadInbox = useCallback(async () => {
    const [inRes, asRes, gmRes] = await Promise.all([
      fetch("/api/inbox"),
      fetch("/api/assets"),
      fetch("/api/inbox/sync-gmail"),
    ]);
    const [inData, asData, gmData] = await Promise.all([
      inRes.json(),
      asRes.json(),
      gmRes.json(),
    ]);
    setMessages(Array.isArray(inData) ? inData : []);
    setAssets(Array.isArray(asData) ? asData : []);
    setGmailStatus(gmData);

    const defaults: Record<string, string> = {};
    for (const m of Array.isArray(inData) ? inData : []) {
      defaults[m.id] = m.assetId || asData[0]?.id || "";
    }
    setSelectedAssetMap(defaults);
  }, []);

  const handleSyncGmail = useCallback(async () => {
    setSyncingGmail(true);
    setGmailNotice(null);
    try {
      const res = await fetch("/api/inbox/sync-gmail", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setGmailNotice({
          type: "error",
          text: data.error || "No se pudo sincronizar Gmail.",
        });
        return;
      }
      setGmailNotice({
        type: "ok",
        text:
          data.importedCount > 0
            ? `✓ ${data.importedCount} correo(s) nuevo(s) importado(s) desde ${data.accountEmail}.`
            : `✓ Bandeja al día (${data.totalChecked} correos revisados en ${data.accountEmail}).`,
      });
      await loadInbox();
    } catch (err) {
      setGmailNotice({ type: "error", text: String(err) });
    } finally {
      setSyncingGmail(false);
    }
  }, [loadInbox]);

  useEffect(() => {
    loadInbox();
    // Handle OAuth redirect feedback
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const err = params.get("google_error");
      const ok = params.get("google");
      if (err) {
        if (err === "missing_credentials") {
          setShowOAuthSetup(true);
          setGmailNotice({
            type: "error",
            text: "Falta guardar el Google Client ID y Client Secret (OAuth) una sola vez para habilitar el botón de conectar Gmail.",
          });
        } else {
          setGmailNotice({ type: "error", text: decodeURIComponent(err) });
        }
        window.history.replaceState({}, "", "/inbox");
      } else if (ok === "connected") {
        setGmailNotice({
          type: "ok",
          text: "✓ Cuenta de Gmail corporativo conectada. Sincronizando bandeja...",
        });
        window.history.replaceState({}, "", "/inbox");
        handleSyncGmail();
      }
    }
  }, [loadInbox, handleSyncGmail]);

  const handleConnectCorporateGmail = () => {
    setGmailNotice(null);
    const trimmed = corporateEmailInput.trim().toLowerCase();
    if (trimmed) {
      if (!trimmed.includes("@")) {
        setGmailNotice({
          type: "error",
          text: "Ingresa un correo corporativo válido (ej. tu@empresa.com).",
        });
        return;
      }
      const domain = trimmed.split("@")[1] || "";
      if (PERSONAL_DOMAINS.has(domain)) {
        setGmailNotice({
          type: "error",
          text: `El dominio @${domain} es personal. Solo se permiten correos de Gmail con dominio de empresa (Google Workspace).`,
        });
        return;
      }
    }

    if (gmailStatus && !gmailStatus.hasCredentials) {
      setShowOAuthSetup(true);
      setGmailNotice({
        type: "error",
        text: "Primero guarda tu Google Client ID y Client Secret abajo para activar el inicio de sesión con Google Workspace.",
      });
      return;
    }

    const qs = new URLSearchParams({
      returnTo: "/inbox",
      corporateOnly: "1",
      ...(trimmed ? { email: trimmed } : {}),
    });
    window.location.href = `/api/integrations/google/auth?${qs.toString()}`;
  };

  const handleSaveOAuthAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleClientId.trim() || !googleClientSecret.trim()) return;
    setSavingOAuth(true);
    setGmailNotice(null);
    try {
      const res = await fetch("/api/integrations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "GOOGLE",
          config: {
            clientId: googleClientId.trim(),
            clientSecret: googleClientSecret.trim(),
          },
        }),
      });
      if (!res.ok) {
        setGmailNotice({
          type: "error",
          text: "No se pudieron guardar las credenciales OAuth de Google.",
        });
        return;
      }
      const qs = new URLSearchParams({
        returnTo: "/inbox",
        corporateOnly: "1",
        ...(corporateEmailInput.trim() ? { email: corporateEmailInput.trim() } : {}),
      });
      window.location.href = `/api/integrations/google/auth?${qs.toString()}`;
    } finally {
      setSavingOAuth(false);
    }
  };

  const handleCopyRedirectUri = () => {
    if (!gmailStatus?.redirectUri) return;
    navigator.clipboard.writeText(gmailStatus.redirectUri);
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 1800);
  };

  const handleConvert = async (msg: InboundItem) => {
    const assetId = selectedAssetMap[msg.id] || msg.assetId;
    if (!assetId) return;
    setConvertingId(msg.id);
    try {
      const res = await fetch(`/api/inbox/${msg.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId,
          assignee: assigneeMap[msg.id] || "Mateo (Editor)",
        }),
      });
      if (res.ok) {
        await loadInbox();
      }
    } finally {
      setConvertingId(null);
    }
  };

  const togglePlayAudio = (id: string) => {
    if (playingAudioId === id) {
      setPlayingAudioId(null);
    } else {
      setPlayingAudioId(id);
      setTimeout(() => {
        setPlayingAudioId((curr) => (curr === id ? null : curr));
      }, 3500);
    }
  };

  const unprocessedCount = messages.filter((m) => m.status === "UNPROCESSED").length;

  return (
    <div className="min-h-screen flex flex-col">
      <StudioNavbar unprocessedCount={unprocessedCount} />

      <section className="paper-grain border-b border-[#4C2371]/15">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="font-tech text-[10px] text-[#4C2371] block mb-1.5">
                • GMAIL CORPORATIVO (GOOGLE WORKSPACE) &amp; INBOX DE REVISIÓN
              </span>
              <h1 className="font-display font-extrabold text-3xl text-[#080E12]">
                Inbox de{" "}
                <span className="font-editorial text-[#7E4CA5]">Revisión.</span>
              </h1>
              <p className="text-sm text-[#4E4756] mt-1.5 max-w-xl">
                Conecta cualquier cuenta de Gmail con dominio de empresa para
                recibir correos de clientes aquí y convertirlos en comentarios y
                tareas (To-Dos) en un clic.
              </p>
            </div>
          </div>

          {/* Corporate Gmail Connection Bar */}
          <div className="rounded-[24px] bg-white border border-[#4C2371]/20 p-4 shadow-sm space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    gmailStatus?.corporateValid
                      ? "bg-[#00D294]/15 text-[#046C4E]"
                      : "bg-[#4C2371]/10 text-[#4C2371]"
                  }`}
                >
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-bold text-sm text-[#080E12]">
                      Conexión Gmail Corporativo
                    </span>
                    {gmailStatus?.corporateValid ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#00D294]/15 text-[#046C4E] font-mono text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        {gmailStatus.userEmail}
                      </span>
                    ) : (
                      <span className="font-tech text-[9px] px-2 py-0.5 rounded-full bg-[#F6F3FA] text-[#4C2371]">
                        SOLO DOMINIO DE EMPRESA (NO @GMAIL.COM)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#4E4756] mt-0.5">
                    {gmailStatus?.corporateValid
                      ? "Sincroniza correos reales de esta bandeja corporativa o cambia a otro correo de empresa."
                      : "El usuario puede conectar el correo de Google Workspace que elija (ej. equipo@cranealo.com)."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  value={corporateEmailInput}
                  onChange={(e) => setCorporateEmailInput(e.target.value)}
                  placeholder="tu@empresa.com (opcional)"
                  className="rounded-full border border-[#4C2371]/20 bg-[#F6F3FA]/60 px-3.5 py-2 text-xs text-[#080E12] placeholder:text-[#4E4756]/60 focus:outline-none focus:border-[#4C2371] w-52"
                />

                {gmailStatus?.corporateValid && (
                  <button
                    type="button"
                    onClick={handleSyncGmail}
                    disabled={syncingGmail}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#00D294] hover:bg-[#00BB7F] disabled:opacity-50 text-[#080E12] px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncingGmail ? "animate-spin" : ""}`}
                    />
                    <span>
                      {syncingGmail ? "Sincronizando..." : "Sincronizar Gmail"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleConnectCorporateGmail}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-4 py-2 text-xs font-semibold cursor-pointer shadow-sm"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>
                    {gmailStatus?.corporateValid
                      ? "Cambiar correo corporativo"
                      : "Conectar Gmail Corporativo"}
                  </span>
                </button>
              </div>
            </div>

            {gmailNotice && (
              <div
                className={`p-3 rounded-2xl text-xs flex items-center gap-2 ${
                  gmailNotice.type === "ok"
                    ? "bg-[#00D294]/15 border border-[#00D294]/35 text-[#046C4E]"
                    : "bg-red-50 border border-red-200 text-red-800"
                }`}
              >
                {gmailNotice.type === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{gmailNotice.text}</span>
              </div>
            )}

            {/* Inline 1-time Google OAuth Credentials Drawer (avoids dead-end missing_credentials) */}
            {showOAuthSetup && (
              <form
                onSubmit={handleSaveOAuthAndConnect}
                className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/20 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#4C2371]" />
                    <span className="font-display font-bold text-xs text-[#080E12]">
                      Configuración única de App Google Cloud (OAuth)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOAuthSetup(false)}
                    className="text-[11px] text-[#4E4756] hover:text-[#080E12] cursor-pointer"
                  >
                    Ocultar
                  </button>
                </div>
                <p className="text-[11px] text-[#4E4756]">
                  En Google Cloud Console → Credenciales → OAuth 2.0 (Web App), agrega
                  esta URI de redirección autorizada y pega tu Client ID y Client Secret:
                </p>
                {gmailStatus?.redirectUri && (
                  <div className="flex items-center gap-2 bg-white rounded-xl border border-[#4C2371]/15 px-3 py-1.5">
                    <code className="text-[11px] font-mono text-[#4C2371] flex-1 truncate">
                      {gmailStatus.redirectUri}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyRedirectUri}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#4C2371] hover:underline cursor-pointer"
                    >
                      {copiedUri ? (
                        <>
                          <Check className="w-3 h-3" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copiar URI
                        </>
                      )}
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={googleClientId}
                    onChange={(e) => setGoogleClientId(e.target.value)}
                    placeholder="Google Client ID (xxx.apps.googleusercontent.com)"
                    className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-mono"
                  />
                  <input
                    type="password"
                    required
                    value={googleClientSecret}
                    onChange={(e) => setGoogleClientSecret(e.target.value)}
                    placeholder="Google Client Secret (GOCSPX-...)"
                    className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingOAuth}
                    className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>
                      {savingOAuth
                        ? "Guardando..."
                        : "Guardar y Conectar Gmail Corporativo"}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-4">
        {messages.map((msg) => {
          const isAudio = msg.channel === "WHATSAPP_AUDIO";
          const isEmail = msg.channel === "EMAIL_REPLY";
          const isConverted = msg.status === "CONVERTED";

          return (
            <div
              key={msg.id}
              className={`rounded-[24px] p-5 border transition-all ${
                isConverted
                  ? "bg-white/60 border-[#00D294]/35"
                  : "bg-white border-[#4C2371]/20 shadow-sm"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                      isAudio
                        ? "bg-[#00D294]/15 text-[#046C4E]"
                        : isEmail
                        ? "bg-[#C07EFF]/20 text-[#4C2371]"
                        : "bg-[#4C2371]/10 text-[#4C2371]"
                    }`}
                  >
                    {isAudio ? (
                      <Mic className="w-5 h-5" />
                    ) : isEmail ? (
                      <Mail className="w-5 h-5" />
                    ) : (
                      <MessageCircle className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-base text-[#080E12]">
                        {msg.senderName}
                      </span>
                      <span className="font-tech text-[9px] px-2 py-0.5 rounded-full bg-[#F6F3FA] text-[#4C2371]">
                        {isAudio
                          ? "WHATSAPP AUDIO · TRANSCRITO"
                          : isEmail
                          ? "GMAIL CORPORATIVO"
                          : "WHATSAPP TEXTO"}
                      </span>
                    </div>
                    <div className="text-xs text-[#4E4756] font-mono mt-0.5">
                      {msg.senderContact}
                      {msg.subject ? ` · ${msg.subject}` : ""}
                    </div>
                  </div>
                </div>

                {isConverted ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00D294]/15 text-[#046C4E] text-xs font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Convertido a Comentario + To-Do
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FACC15]/30 text-[#080E12] text-xs font-semibold">
                    Pendiente de asignar
                  </span>
                )}
              </div>

              {/* Audio Waveform Bar */}
              {isAudio && (
                <div className="mb-3 p-3 rounded-2xl bg-[#080E12] text-white flex items-center gap-3">
                  <button
                    onClick={() => togglePlayAudio(msg.id)}
                    className="w-8 h-8 rounded-full bg-[#00D294] text-[#080E12] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {playingAudioId === msg.id ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </button>
                  <div className="flex-1 flex items-center gap-1 h-6">
                    {[14, 24, 18, 32, 22, 12, 28, 34, 20, 16, 30, 22, 18, 26, 14, 24, 28, 16].map(
                      (h, idx) => (
                        <div
                          key={idx}
                          className={`flex-1 rounded-full transition-all ${
                            playingAudioId === msg.id
                              ? "bg-[#00D294] animate-pulse"
                              : "bg-white/35"
                          }`}
                          style={{ height: `${Math.min(100, h * 3)}%` }}
                        />
                      )
                    )}
                  </div>
                  <span className="font-mono text-xs text-[#C07EFF]">
                    0:{String(msg.audioDuration || 15).padStart(2, "0")}
                  </span>
                </div>
              )}

              {/* Message / Transcript Content */}
              <div className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/10 text-sm text-[#080E12] leading-relaxed">
                {isAudio && (
                  <div className="font-tech text-[9px] text-[#7E4CA5] mb-1">
                    TRANSCRIPCIÓN AUTOMÁTICA IA
                  </div>
                )}
                “{msg.transcript || msg.rawContent}”
              </div>

              {/* Action Controls */}
              <div className="mt-4 pt-3 border-t border-[#4C2371]/10 flex flex-wrap items-center justify-between gap-3">
                {isConverted && msg.asset ? (
                  <Link
                    href={`/assets/${msg.asset.id}`}
                    className="inline-flex items-center gap-2 text-sm font-medium text-[#4C2371] hover:underline"
                  >
                    <span>
                      Anclado en {msg.asset.code} — {msg.asset.title}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <select
                        value={selectedAssetMap[msg.id] || ""}
                        onChange={(e) =>
                          setSelectedAssetMap((prev) => ({
                            ...prev,
                            [msg.id]: e.target.value,
                          }))
                        }
                        className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs font-medium text-[#080E12] focus:outline-none focus:border-[#4C2371]"
                      >
                        {assets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} — {a.title}
                          </option>
                        ))}
                      </select>

                      <select
                        value={assigneeMap[msg.id] || "Mateo (Editor)"}
                        onChange={(e) =>
                          setAssigneeMap((prev) => ({
                            ...prev,
                            [msg.id]: e.target.value,
                          }))
                        }
                        className="rounded-xl border border-[#4C2371]/20 bg-white px-3 py-2 text-xs text-[#4E4756]"
                      >
                        <option value="Mateo (Editor)">Mateo (Editor)</option>
                        <option value="Sofía (Motion)">Sofía (Motion)</option>
                        <option value="Camila (Diseño)">Camila (Diseño)</option>
                        <option value="Diego (Dir. Creativo)">
                          Diego (Dir. Creativo)
                        </option>
                      </select>
                    </div>

                    <button
                      onClick={() => handleConvert(msg)}
                      disabled={convertingId === msg.id}
                      className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-4 py-2 text-xs font-medium cursor-pointer shadow-sm"
                    >
                      <ListTodo className="w-3.5 h-3.5" />
                      <span>
                        {convertingId === msg.id
                          ? "Convirtiendo..."
                          : "Anclar y Crear To-Do"}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {messages.length === 0 && (
          <div className="p-12 text-center rounded-[28px] bg-white border border-[#4C2371]/15">
            <p className="font-editorial text-xl text-[#4E4756]">
              No hay mensajes entrantes todavía. Conecta tu Gmail corporativo arriba para sincronizar correos.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
