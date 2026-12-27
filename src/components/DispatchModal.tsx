"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  X,
  Send,
  MessageCircle,
  Mail,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
} from "lucide-react";

interface DispatchModalProps {
  asset: {
    id: string;
    code: string;
    title: string;
    magicToken: string;
    approveToken: string;
    project?: {
      clientName: string;
      clientEmail: string;
      clientPhone: string;
    };
    versions?: Array<{ versionNumber: number }>;
  };
  onClose: () => void;
  onDispatched?: () => void;
}

export function DispatchModal({
  asset,
  onClose,
  onDispatched,
}: DispatchModalProps) {
  const latestV = asset.versions?.[0]?.versionNumber ?? 1;
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);
  const [phone, setPhone] = useState(
    asset.project?.clientPhone || "+507 6812 4401"
  );
  const [email, setEmail] = useState(
    asset.project?.clientEmail || "cliente@empresa.com"
  );
  const [message, setMessage] = useState(
    `Hola ${
      asset.project?.clientName?.split(" ")[0] || ""
    } 👋 Ya está lista la v${latestV} de "${asset.title}" (${
      asset.code
    }). Puedes aprobarla en 1 clic aquí mismo o abrir el visualizador sin contraseñas.`
  );
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [waDirectUrl, setWaDirectUrl] = useState("");
  const [deliverySummary, setDeliverySummary] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";
  const magicLink = `${origin}/r/${asset.magicToken}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(magicLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const channels: string[] = [];
    if (sendWhatsApp) channels.push("WHATSAPP");
    if (sendEmail) channels.push("EMAIL");
    if (channels.length === 0) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/assets/${asset.id}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels,
          phone,
          email,
          message,
          moveToClientReview: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setWaDirectUrl(data.waDirectUrl || "");
        const parts: string[] = [];
        if (data.deliveryResults?.email) {
          parts.push(
            data.deliveryResults.email.sent
              ? `Email real enviado vía ${data.deliveryResults.email.provider}`
              : `Email registrado en simulador (${data.deliveryResults.email.provider})`
          );
        }
        if (data.deliveryResults?.whatsapp) {
          parts.push(
            data.deliveryResults.whatsapp.sent
              ? "WhatsApp real enviado vía Cloud API"
              : "WhatsApp listo para enviar con 1 clic en WhatsApp Web o Simulador"
          );
        }
        setDeliverySummary(parts.join(" · "));
        setSent(true);
        onDispatched?.();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E12]/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl paper-grain rounded-[28px] border border-[#4C2371]/20 shadow-2xl overflow-hidden">
        <div className="brand-surface px-6 py-5 text-white flex items-center justify-between">
          <div>
            <span className="font-tech text-[10px] text-[#C07EFF] block">
              • INTERFAZ INVISIBLE · 10% CARA AL CLIENTE
            </span>
            <h3 className="font-display font-extrabold text-xl mt-0.5">
              Despachar {asset.code} (v{latestV}) al cliente
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sent ? (
          <div className="p-6 space-y-5">
            <div className="p-4 rounded-2xl bg-[#00D294]/10 border border-[#00D294]/40 flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[#00D294] text-[#080E12] flex items-center justify-center shrink-0">
                <Check className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-display font-bold text-[#080E12]">
                  ¡Despachado con éxito!
                </h4>
                <p className="text-sm text-[#4E4756] mt-0.5">
                  La pieza pasó a <strong>Revisión Cliente</strong>.{" "}
                  {deliverySummary || "Ya puedes abrir el enlace Zero-Login o el Simulador."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {waDirectUrl && (
                <a
                  href={waDirectUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#00D294] hover:bg-[#00BB7F] text-[#080E12] px-5 py-3 text-sm font-bold"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Enviar ahora en WhatsApp Web</span>
                </a>
              )}
              <Link
                href="/bridge"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-5 py-3 text-sm font-medium"
              >
                <Sparkles className="w-4 h-4" />
                <span>Simulador</span>
              </Link>
              <Link
                href={`/r/${asset.magicToken}`}
                target="_blank"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#4C2371]/25 bg-white hover:bg-[#F6F3FA] text-[#4C2371] px-5 py-3 text-sm font-medium"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Zero-Login</span>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleDispatch} className="p-6 space-y-4">
            {/* Magic Link Copy */}
            <div className="p-3.5 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-tech text-[10px] text-[#4C2371]">
                  ENLACE MÁGICO ZERO-LOGIN (SIN CONTRASEÑA)
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#4C2371] hover:underline cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#00BB7F]" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar link
                    </>
                  )}
                </button>
              </div>
              <div className="text-xs font-mono text-[#4E4756] truncate bg-white px-3 py-2 rounded-xl border border-[#4C2371]/10">
                {magicLink}
              </div>
            </div>

            {/* Channels */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  sendWhatsApp
                    ? "bg-[#00D294]/10 border-[#00D294]"
                    : "bg-white border-[#4C2371]/15 opacity-70"
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="checkbox"
                    checked={sendWhatsApp}
                    onChange={(e) => setSendWhatsApp(e.target.checked)}
                    className="accent-[#4C2371]"
                  />
                  <MessageCircle className="w-4 h-4 text-[#046C4E]" />
                  <span className="font-semibold text-sm">WhatsApp Botones</span>
                </div>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full text-xs px-2.5 py-1.5 rounded-lg bg-white border border-[#4C2371]/15 focus:outline-none focus:border-[#4C2371]"
                  placeholder="+507 ..."
                />
              </label>

              <label
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  sendEmail
                    ? "bg-[#C07EFF]/15 border-[#7E4CA5]"
                    : "bg-white border-[#4C2371]/15 opacity-70"
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="accent-[#4C2371]"
                  />
                  <Mail className="w-4 h-4 text-[#4C2371]" />
                  <span className="font-semibold text-sm">Email Reply-To</span>
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full text-xs px-2.5 py-1.5 rounded-lg bg-white border border-[#4C2371]/15 focus:outline-none focus:border-[#4C2371]"
                  placeholder="cliente@empresa.com"
                />
              </label>
            </div>

            <div>
              <label className="font-tech text-[10px] text-[#4E4756] block mb-1.5">
                MENSAJE ENRIQUECIDO (INCLUYE BOTÓN "APROBAR EN 1 CLIC" Y "VER NOTAS")
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-2xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#4C2371]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full text-sm text-[#4E4756] hover:bg-[#F6F3FA] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading || (!sendWhatsApp && !sendEmail)}
                className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white px-6 py-2.5 text-sm font-medium cursor-pointer shadow-sm"
              >
                <Send className="w-4 h-4" />
                <span>{loading ? "Enviando..." : "Enviar al Cliente Ahora"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
