"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  MessageCircle,
  Mail,
  CheckCircle2,
  ExternalLink,
  Mic,
  Send,
  ArrowRight,
  Webhook,
  Sparkles,
  Check,
} from "lucide-react";
import { StudioNavbar } from "@/components/StudioNavbar";

interface NotificationItem {
  id: string;
  assetId: string;
  channel: string;
  recipient: string;
  subject: string | null;
  messagePreview: string;
  magicUrl: string;
  approveUrl: string;
  status: string;
  createdAt: string;
  asset: {
    id: string;
    code: string;
    title: string;
    stage: string;
    magicToken: string;
    approveToken: string;
    project: {
      name: string;
      clientName: string;
      clientEmail: string;
      clientPhone: string;
    };
    versions: Array<{ versionNumber: number }>;
  };
}

export default function BridgeSimulatorPage() {
  const [logs, setLogs] = useState<NotificationItem[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState<string>("");
  const [waText, setWaText] = useState("");
  const [waAudioText, setWaAudioText] = useState(
    "Hola equipo, me gusta mucho el ritmo de la v2! Solo cambiemos el texto final para que diga 'Comenta ORIGEN' en amarillo más brillante."
  );
  const [showAudioComposer, setShowAudioComposer] = useState(false);
  const [emailReply, setEmailReply] = useState(
    "Hola Cranealo, revisé el correo y me encanta la dirección. ¿Podemos subir 10% el tamaño del logo en el cierre? Gracias!"
  );
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadLogs = useCallback(async () => {
    const res = await fetch("/api/notifications");
    const data: NotificationItem[] = await res.json();
    setLogs(data);
    if (data.length > 0 && !selectedAssetId) {
      setSelectedAssetId(data[0].assetId);
    }
  }, [selectedAssetId]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const waLog =
    logs.find((l) => l.channel === "WHATSAPP" && l.assetId === selectedAssetId) ||
    logs.find((l) => l.channel === "WHATSAPP") ||
    logs[0];

  const emailLog =
    logs.find((l) => l.channel === "EMAIL" && l.assetId === selectedAssetId) ||
    logs.find((l) => l.channel === "EMAIL") ||
    logs[0];

  const uniqueAssets = Array.from(
    new Map(logs.map((l) => [l.assetId, l.asset])).values()
  );

  const handleWaOneClickApprove = async (log: NotificationItem) => {
    setBusy(true);
    try {
      const res = await fetch("/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "button",
          buttonReplyId: `APPROVE:${log.asset.approveToken}`,
          senderName: log.asset.project.clientName,
          senderContact: log.asset.project.clientPhone,
        }),
      });
      if (res.ok) {
        notify(
          `✓ ¡${log.asset.code} aprobada en 1 clic desde WhatsApp! Movida a APROBADO.`
        );
        await loadLogs();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleWaSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waText.trim() || !waLog) return;
    setBusy(true);
    try {
      const res = await fetch("/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "text",
          text: waText.trim(),
          assetId: waLog.assetId,
          senderName: waLog.asset.project.clientName,
          senderContact: waLog.asset.project.clientPhone,
        }),
      });
      if (res.ok) {
        setWaText("");
        notify("Mensaje de WhatsApp enviado al Inbox de Revisión.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleWaSendAudio = async () => {
    if (!waLog || !waAudioText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "audio",
          audioDuration: 16,
          transcript: waAudioText.trim(),
          assetId: waLog.assetId,
          senderName: waLog.asset.project.clientName,
          senderContact: waLog.asset.project.clientPhone,
        }),
      });
      if (res.ok) {
        setShowAudioComposer(false);
        notify(
          "🎙️ Nota de voz transcrita automáticamente y enviada al Inbox de Revisión."
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailOneClickApprove = async (log: NotificationItem) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/magic/${log.asset.approveToken}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "EMAIL" }),
      });
      if (res.ok) {
        notify(`✓ ¡${log.asset.code} aprobada en 1 clic desde Email!`);
        await loadLogs();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailReply.trim() || !emailLog) return;
    setBusy(true);
    try {
      const res = await fetch("/api/webhooks/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId: emailLog.assetId,
          senderName: emailLog.asset.project.clientName,
          senderContact: emailLog.asset.project.clientEmail,
          subject: `Re: ${emailLog.subject || emailLog.asset.title}`,
          text: `${emailReply.trim()}\n\n> El 30 nov 2026, Cranealo escribió:\n> ${emailLog.messagePreview}`,
          autoAnchor: true,
        }),
      });
      if (res.ok) {
        setEmailReply("");
        notify(
          "✉️ Respuesta de Email procesada: anclada automáticamente al hilo de comentarios + To-Do creado."
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <StudioNavbar />

      {/* Header */}
      <section className="paper-grain border-b border-[#4C2371]/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="font-tech text-[10px] text-[#4C2371] block mb-1.5">
              • EL 10% CARA AL CLIENTE · LA INTERFAZ INVISIBLE
            </span>
            <h1 className="font-display font-extrabold text-3xl text-[#080E12]">
              Simulador del{" "}
              <span className="font-editorial text-[#7E4CA5]">
                Puente Inteligente.
              </span>
            </h1>
            <p className="text-sm text-[#4E4756] mt-1.5 max-w-2xl">
              Prueba en vivo cómo tu cliente recibe notificaciones por WhatsApp y
              Email, aprueba con 1 clic sin abrir el navegador o responde con
              texto/audio directo hacia tu Inbox y To-Dos.
            </p>
          </div>

          {uniqueAssets.length > 0 && (
            <div>
              <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                PIEZA ACTIVA EN SIMULADOR
              </label>
              <select
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="rounded-full border border-[#4C2371]/25 bg-white px-4 py-2 text-xs font-semibold text-[#4C2371]"
              >
                {uniqueAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Toast */}
      {toast && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-4 rounded-2xl bg-[#080E12] text-white border border-[#00D294] flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <Sparkles className="w-4 h-4 text-[#00D294] shrink-0" />
              <span>{toast}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                href="/inbox"
                className="text-xs text-[#FACC15] hover:underline font-semibold"
              >
                Ver Inbox →
              </Link>
              <Link
                href="/"
                className="text-xs text-[#C07EFF] hover:underline font-semibold"
              >
                Ver Tablero →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Simulator: WhatsApp Phone + Email Client */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT: WhatsApp Mobile Simulator */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <div className="w-full max-w-[390px] rounded-[40px] bg-[#080E12] p-3 shadow-2xl border border-[#4C2371]/30">
            <div className="rounded-[30px] overflow-hidden bg-[#ECE5DD] flex flex-col h-[640px]">
              {/* WhatsApp Header */}
              <div className="bg-[#075E54] text-white px-4 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#4C2371] border border-white/30 flex items-center justify-center font-display font-extrabold text-sm">
                    C
                  </div>
                  <div>
                    <div className="text-sm font-bold leading-tight">
                      Cranealo Studio ✓
                    </div>
                    <div className="text-[10px] text-emerald-200">
                      Cuenta Oficial · Bot Activo
                    </div>
                  </div>
                </div>
                <MessageCircle className="w-5 h-5 text-white/80" />
              </div>

              {/* Chat Body */}
              <div className="flex-1 p-3.5 space-y-3 overflow-y-auto">
                {waLog ? (
                  <div className="bg-white rounded-2xl rounded-tl-none p-3 shadow-sm space-y-2.5 max-w-[92%]">
                    <div className="rounded-xl brand-surface p-3 text-white">
                      <div className="font-tech text-[9px] text-[#C07EFF]">
                        {waLog.asset.code} · v
                        {waLog.asset.versions[0]?.versionNumber ?? 1}
                      </div>
                      <div className="font-display font-bold text-sm mt-0.5">
                        {waLog.asset.title}
                      </div>
                    </div>

                    <p className="text-xs text-[#080E12] leading-relaxed">
                      {waLog.messagePreview}
                    </p>

                    <div className="text-[10px] text-gray-400 text-right">
                      16:05 ✓✓
                    </div>

                    {/* Interactive WhatsApp Buttons */}
                    <div className="pt-2 border-t border-gray-100 space-y-1.5">
                      {waLog.asset.stage === "APPROVED" ||
                      waLog.asset.stage === "PUBLISHED" ? (
                        <div className="w-full py-2 rounded-xl bg-[#00D294]/15 text-[#046C4E] text-xs font-bold flex items-center justify-center gap-1.5">
                          <Check className="w-4 h-4" />
                          <span>Pieza ya aprobada</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleWaOneClickApprove(waLog)}
                          disabled={busy}
                          className="w-full py-2 rounded-xl bg-[#00D294]/15 hover:bg-[#00D294] text-[#046C4E] hover:text-[#080E12] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>✓ Aprobar pieza (1 clic)</span>
                        </button>
                      )}

                      <Link
                        href={waLog.magicUrl}
                        target="_blank"
                        className="w-full py-2 rounded-xl bg-[#F6F3FA] hover:bg-[#4C2371] text-[#4C2371] hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Ver y dejar notas (Sin login)</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-center text-gray-500 mt-10">
                    Envía una pieza desde el tablero para verla aquí.
                  </p>
                )}

                {showAudioComposer && (
                  <div className="bg-[#DCF8C6] rounded-2xl p-3 ml-auto max-w-[92%] space-y-2 border border-emerald-300 shadow-sm">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#075E54]">
                      <Mic className="w-3.5 h-3.5" />
                      <span>SIMULAR NOTA DE VOZ DEL CLIENTE (WHISPER)</span>
                    </div>
                    <textarea
                      rows={3}
                      value={waAudioText}
                      onChange={(e) => setWaAudioText(e.target.value)}
                      className="w-full rounded-xl bg-white p-2 text-xs text-[#080E12] border border-emerald-200 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAudioComposer(false)}
                        className="text-[11px] text-gray-600 px-2 py-1 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleWaSendAudio}
                        disabled={busy}
                        className="px-3 py-1 rounded-full bg-[#075E54] text-white text-xs font-semibold cursor-pointer"
                      >
                        Enviar Audio
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Client Reply Bar */}
              <form
                onSubmit={handleWaSendText}
                className="p-2.5 bg-[#F0F0F0] flex items-center gap-2 border-t border-gray-200"
              >
                <button
                  type="button"
                  onClick={() => setShowAudioComposer((v) => !v)}
                  title="Simular nota de voz de WhatsApp"
                  className="w-9 h-9 rounded-full bg-[#075E54] hover:bg-[#064e46] text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={waText}
                  onChange={(e) => setWaText(e.target.value)}
                  placeholder="Responder como cliente..."
                  className="flex-1 rounded-full bg-white px-3.5 py-2 text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !waText.trim()}
                  className="w-9 h-9 rounded-full bg-[#4C2371] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* RIGHT: Email Client Simulator + Real Webhook Config */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-[28px] border border-[#4C2371]/20 overflow-hidden shadow-sm">
            <div className="px-6 py-4 bg-[#F6F3FA] border-b border-[#4C2371]/15 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Mail className="w-5 h-5 text-[#4C2371]" />
                <div>
                  <div className="font-display font-bold text-sm text-[#080E12]">
                    Simulador de Correo (Inbound Reply-To)
                  </div>
                  <div className="text-[11px] text-[#4E4756]">
                    {emailLog?.recipient || "valeria@cafeorigen.pa"}
                  </div>
                </div>
              </div>
              <span className="font-tech text-[9px] px-2.5 py-1 rounded-full bg-white border border-[#4C2371]/15 text-[#4C2371]">
                AUTO-ANCHOR ACTIVO
              </span>
            </div>

            {emailLog && (
              <div className="p-6 space-y-5">
                <div className="border-b border-[#4C2371]/10 pb-4">
                  <div className="text-xs text-[#4E4756]">
                    De: <strong>Cranealo Studio</strong>{" "}
                    &lt;revisiones@cranealo.com&gt;
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#080E12] mt-1">
                    {emailLog.subject ||
                      `[Cranealo] Revisión ${emailLog.asset.code}: ${emailLog.asset.title}`}
                  </h3>
                </div>

                <p className="text-sm text-[#4E4756] leading-relaxed">
                  {emailLog.messagePreview}
                </p>

                {/* 1-Click Email Action Buttons */}
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => handleEmailOneClickApprove(emailLog)}
                    disabled={
                      busy ||
                      emailLog.asset.stage === "APPROVED" ||
                      emailLog.asset.stage === "PUBLISHED"
                    }
                    className="inline-flex items-center gap-2 rounded-full bg-[#00D294] hover:bg-[#00BB7F] disabled:opacity-50 text-[#080E12] px-5 py-2.5 text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {emailLog.asset.stage === "APPROVED" ||
                      emailLog.asset.stage === "PUBLISHED"
                        ? "✓ Ya aprobada"
                        : "✓ Aprobar pieza en 1 clic"}
                    </span>
                  </button>

                  <Link
                    href={emailLog.magicUrl}
                    target="_blank"
                    className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-2.5 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ver y dejar notas (Sin login)</span>
                  </Link>
                </div>

                {/* Reply-To Box */}
                <form
                  onSubmit={handleEmailReply}
                  className="pt-4 border-t border-[#4C2371]/10 space-y-3"
                >
                  <label className="font-tech text-[10px] text-[#4C2371] block">
                    RESPONDER DIRECTAMENTE AL CORREO (REPLY-TO INBOUND PARSING)
                  </label>
                  <textarea
                    rows={3}
                    value={emailReply}
                    onChange={(e) => setEmailReply(e.target.value)}
                    className="w-full rounded-2xl border border-[#4C2371]/20 bg-[#F6F3FA]/50 p-3.5 text-sm focus:outline-none focus:border-[#4C2371]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#4E4756]">
                      Se limpiará la cita del correo y se anclará directo a la
                      versión + To-Do.
                    </span>
                    <button
                      type="submit"
                      disabled={busy || !emailReply.trim()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#080E12] hover:bg-[#4C2371] text-white px-4 py-2 text-xs font-semibold cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Enviar Respuesta</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Production Real Webhooks Card */}
          <div className="rounded-[28px] ink-surface text-white p-6 border border-[#4C2371]/40 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Webhook className="w-5 h-5 text-[#C07EFF]" />
                <h3 className="font-display font-bold text-lg">
                  Webhooks Reales Listos para Producción
                </h3>
              </div>
              <span className="font-tech text-[9px] px-2.5 py-1 rounded-full bg-[#00D294]/15 text-[#00D294]">
                MODO HÍBRIDO ACTIVO
              </span>
            </div>
            <p className="text-xs text-white/75 leading-relaxed">
              Estos endpoints ya están operando en tu servidor. Solo agrega tus
              claves en <code className="text-[#FACC15]">.env</code>{" "}
              (<code>WHATSAPP_API_TOKEN</code>, <code>RESEND_API_KEY</code>,{" "}
              <code>OPENAI_API_KEY</code>) para conectar tráfico real de Meta
              WhatsApp Cloud API y correo entrante.
            </p>
            <div className="space-y-2 font-mono text-xs">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                <span className="text-[#00D294]">POST /api/webhooks/whatsapp</span>
                <span className="text-[10px] text-white/50">
                  Meta Cloud API + Botones + Audio
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                <span className="text-[#C07EFF]">POST /api/webhooks/email</span>
                <span className="text-[10px] text-white/50">
                  Resend / Postmark Reply-To
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                <span className="text-[#FACC15]">
                  GET /api/magic/[token]/approve
                </span>
                <span className="text-[10px] text-white/50">
                  Aprobación 1-Clic Email / Chat
                </span>
              </div>
            </div>
            <div className="pt-1">
              <Link
                href="/inbox"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FACC15] hover:underline"
              >
                <span>Ir al Inbox de Revisión para ver mensajes entrantes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
