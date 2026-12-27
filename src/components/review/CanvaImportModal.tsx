"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  X,
  Search,
  Download,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  Sparkles,
  Settings,
} from "lucide-react";

interface CanvaDesign {
  id: string;
  title: string;
  thumbnailUrl?: string;
  pageCount?: number;
  editUrl?: string;
}

interface CanvaImportModalProps {
  assetId: string;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function CanvaImportModal({
  assetId,
  onClose,
  onImported,
}: CanvaImportModalProps) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [userName, setUserName] = useState("");
  const [designs, setDesigns] = useState<CanvaDesign[]>([]);
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState<"png" | "jpg" | "mp4">("png");
  const [loading, setLoading] = useState(true);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadDesigns = useCallback(async (q = "") => {
    setLoading(true);
    setError("");
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/integrations/canva/designs${qs}`, {
        cache: "no-store",
      });
      const json = await res.json();
      setConnected(Boolean(json.connected));
      setUserName(json.userName || "");
      setDesigns(Array.isArray(json.designs) ? json.designs : []);
      if (json.error) setError(json.error);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDesigns("");
  }, [loadDesigns]);

  const handleImport = async (design: CanvaDesign) => {
    setImportingId(design.id);
    setError("");
    try {
      const res = await fetch(`/api/assets/${assetId}/import-canva`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designId: design.id,
          designTitle: design.title,
          format,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "No se pudo importar el diseño de Canva.");
        return;
      }
      await onImported();
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white rounded-[28px] border border-[#4C2371]/25 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="bg-[#080E12] text-white px-6 py-4 flex items-center justify-between border-b-2 border-[#00C4CC]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#00C4CC] to-[#7D2AE8] flex items-center justify-center font-display font-extrabold text-white text-sm">
              C
            </div>
            <div>
              <h3 className="font-display font-bold text-base">
                Importar arte directo desde Canva
              </h3>
              <p className="text-[11px] text-white/70">
                {connected
                  ? `Conectado como ${userName || "Canva"} · Los diseños multipágina se importan como Carrusel.`
                  : "Conecta tu cuenta de Canva para jalar artes, carruseles y videos sin descargar."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-[#4C2371]">
              <RefreshCw className="w-6 h-6 animate-spin" />
              <span className="text-xs font-mono">Cargando tus diseños de Canva...</span>
            </div>
          ) : !connected ? (
            <div className="py-10 px-6 text-center space-y-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#00C4CC] to-[#7D2AE8] text-white flex items-center justify-center font-display font-extrabold text-2xl shadow-md">
                C
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h4 className="font-display font-bold text-lg text-[#080E12]">
                  Conecta Canva Connect en 1 paso
                </h4>
                <p className="text-xs text-[#4E4756]">
                  Activa tu cuenta de Canva en Integraciones para ver aquí todos tus diseños y jalar imágenes, carruseles multipágina o videos directamente a esta pieza.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <a
                  href="/api/integrations/canva/auth"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#00C4CC] to-[#7D2AE8] text-white px-5 py-2.5 text-xs font-bold shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Conectar con Canva</span>
                </a>
                <Link
                  href="/settings"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#4C2371]/20 px-4 py-2.5 text-xs font-semibold text-[#4C2371]"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configurar en Integraciones</span>
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Search + Format Selector */}
              <div className="flex flex-wrap items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadDesigns(query);
                  }}
                  className="flex-1 min-w-[200px] relative"
                >
                  <Search className="w-4 h-4 text-[#4E4756] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar diseño en Canva..."
                    className="w-full rounded-full border border-[#4C2371]/20 bg-[#F6F3FA] pl-9 pr-4 py-2 text-xs focus:outline-none focus:border-[#4C2371]"
                  />
                </form>

                <div className="inline-flex rounded-full bg-[#F6F3FA] p-1 border border-[#4C2371]/15 text-[10px] font-bold">
                  {(
                    [
                      { id: "png", label: "PNG (Artes / Carrusel)" },
                      { id: "jpg", label: "JPG" },
                      { id: "mp4", label: "MP4 (Video)" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormat(f.id)}
                      className={`px-2.5 py-1 rounded-full cursor-pointer ${
                        format === f.id
                          ? "bg-[#4C2371] text-white"
                          : "text-[#4E4756]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Designs Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {designs.map((d) => {
                  const isBusy = importingId === d.id;
                  return (
                    <div
                      key={d.id}
                      className="rounded-2xl border border-[#4C2371]/15 bg-[#F6F3FA]/50 overflow-hidden flex flex-col justify-between hover:border-[#4C2371]/40 transition-all"
                    >
                      <div className="aspect-[4/5] bg-[#080E12] relative overflow-hidden flex items-center justify-center">
                        {d.thumbnailUrl ? (
                          <img
                            src={d.thumbnailUrl}
                            alt={d.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs text-white/50">Sin preview</span>
                        )}
                        {d.pageCount && d.pageCount > 1 && (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/80 text-[#FACC15] font-mono text-[9px] font-bold">
                            {d.pageCount} págs · Carrusel
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 space-y-2">
                        <div className="text-xs font-bold text-[#080E12] line-clamp-1">
                          {d.title}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={Boolean(importingId)}
                            onClick={() => handleImport(d)}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white py-1.5 text-[11px] font-semibold cursor-pointer"
                          >
                            {isBusy ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                <span>Importando...</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3 h-3" />
                                <span>Importar</span>
                              </>
                            )}
                          </button>
                          {d.editUrl && (
                            <a
                              href={d.editUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="Abrir en Canva"
                              className="p-1.5 rounded-full bg-white border border-[#4C2371]/15 text-[#4C2371] hover:bg-[#4C2371]/10"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {designs.length === 0 && (
                <div className="py-10 text-center text-xs text-[#4E4756]">
                  No se encontraron diseños en tu cuenta de Canva con ese filtro.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
