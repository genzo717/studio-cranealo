"use client";

import React, { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Printer, ArrowLeft, ExternalLink, Camera, Clock } from "lucide-react";

interface PdfFrame {
  id: string;
  orderIndex: number;
  sceneLabel: string;
  section?: string;
  title: string;
  visualPrompt: string;
  imageUrl?: string;
  scriptText: string;
  durationSec: number;
  cameraNote: string;
  notes: string;
}

interface PdfAsset {
  id: string;
  code: string;
  title: string;
  platform: string;
  scriptReferences?: string;
  googleDocUrl?: string;
  project: {
    name: string;
    clientName: string;
  };
  storyboardFrames: PdfFrame[];
}

function normalizeSketch(url?: string): string {
  if (!url) return "";
  if (url.startsWith("/storyboards/")) {
    return url.replace("/storyboards/", "/api/storyboards/");
  }
  return url;
}

export default function StoryboardPdfPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const [asset, setAsset] = useState<PdfAsset | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/assets/${params.id}`)
      .then((r) => r.json())
      .then((data) => {
        setAsset(data);
        setLoading(false);
        if (searchParams.get("autoprint") === "1") {
          setTimeout(() => {
            window.print();
          }, 800);
        }
      })
      .catch(() => setLoading(false));
  }, [params.id, searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F3FA] text-[#4C2371] font-mono text-sm">
        Preparando Storyboard PDF...
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F3FA] text-[#080E12]">
        Pieza no encontrada.
      </div>
    );
  }

  const frames = [...(asset.storyboardFrames || [])].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );
  const totalSec = frames.reduce((sum, f) => sum + (f.durationSec || 0), 0);

  const hookFrames = frames.filter((f) => (f.section || "").toUpperCase() === "HOOK");
  const ctaFrames = frames.filter((f) => (f.section || "").toUpperCase() === "CTA");
  const bodyFrames = frames.filter(
    (f) =>
      (f.section || "").toUpperCase() !== "HOOK" &&
      (f.section || "").toUpperCase() !== "CTA"
  );

  return (
    <div className="min-h-screen bg-[#F6F3FA] print:bg-white text-[#080E12]">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            background: white !important;
          }
        }
      `}</style>

      {/* Non-print Action Bar */}
      <div className="print:hidden sticky top-0 z-20 bg-[#080E12] text-white px-6 py-3 flex items-center justify-between border-b border-[#4C2371]">
        <Link
          href={`/assets/${asset.id}`}
          className="inline-flex items-center gap-2 text-xs text-white/80 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a la pieza</span>
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-xs text-white/60 hidden sm:inline">
            En el diálogo de impresión elige &ldquo;Guardar como PDF&rdquo;
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full bg-[#FACC15] hover:bg-[#eab308] text-[#080E12] px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Guardar / Exportar PDF</span>
          </button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <div className="max-w-4xl mx-auto my-6 print:my-0 bg-white rounded-[24px] print:rounded-none shadow-sm print:shadow-none border border-[#4C2371]/15 print:border-0 p-8 print:p-0 space-y-6">
        {/* Document Header */}
        <header className="border-b-2 border-[#4C2371] pb-5 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#4C2371] text-white font-mono text-[10px] font-bold tracking-wider">
                CRANEALO STUDIO · STORYBOARD DE PRODUCCIÓN
              </span>
              <span className="font-mono text-[10px] text-[#4E4756]">
                {asset.code} · {asset.platform}
              </span>
            </div>
            <h1 className="font-display font-extrabold text-2xl text-[#080E12] pt-1">
              {asset.title}
            </h1>
            <p className="text-sm text-[#4E4756]">
              Cliente: <strong className="text-[#080E12]">{asset.project.clientName}</strong> ·{" "}
              {asset.project.name}
            </p>
          </div>

          <div className="text-right space-y-1">
            <div className="font-mono text-xs font-bold text-[#4C2371] bg-[#F6F3FA] px-3 py-1 rounded-full inline-block">
              {frames.length} ESCENAS · {totalSec}s EST.
            </div>
            <div className="text-[11px] text-[#4E4756]">
              Fecha: {new Date().toLocaleDateString("es-PA")}
            </div>
          </div>
        </header>

        {/* Reference URL Block */}
        <section className="rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/20 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] font-bold text-[#4C2371] uppercase tracking-wider mb-0.5">
              REFERENCIA VISUAL (URL)
            </div>
            {asset.scriptReferences ? (
              <a
                href={asset.scriptReferences}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono text-[#4C2371] underline break-all inline-flex items-center gap-1"
              >
                <span>{asset.scriptReferences}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            ) : (
              <span className="text-xs text-[#4E4756]">
                Sin enlace de referencia asignado.
              </span>
            )}
          </div>
        </section>

        {/* Full Script Overview (HOOK / CUERPO / CTA) */}
        <section className="rounded-2xl border border-[#4C2371]/15 p-5 space-y-3 bg-[#FBF9F4]">
          <h2 className="font-display font-bold text-sm text-[#4C2371] uppercase tracking-wider">
            Guion Completo (Para Cliente y Filmmaker)
          </h2>

          {hookFrames.length > 0 && (
            <div>
              <div className="font-mono text-[10px] font-bold text-[#4C2371] mb-1">
                HOOK
              </div>
              {hookFrames.map((f) => (
                <p key={f.id} className="text-sm text-[#080E12] leading-relaxed">
                  {f.scriptText}
                </p>
              ))}
            </div>
          )}

          {bodyFrames.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] font-bold text-[#4C2371]">
                CUERPO
              </div>
              {bodyFrames.map((f) => (
                <p key={f.id} className="text-sm text-[#080E12] leading-relaxed">
                  {f.scriptText}
                </p>
              ))}
            </div>
          )}

          {ctaFrames.length > 0 && (
            <div>
              <div className="font-mono text-[10px] font-bold text-[#4C2371] mb-1">
                CTA
              </div>
              {ctaFrames.map((f) => (
                <p key={f.id} className="text-sm text-[#080E12] leading-relaxed">
                  {f.scriptText}
                </p>
              ))}
            </div>
          )}
        </section>

        {/* Visual Storyboard Grid (2 columns per page row, clean print page breaks) */}
        <section className="space-y-3">
          <h2 className="font-display font-bold text-sm text-[#4C2371] uppercase tracking-wider">
            Storyboard Visual &amp; Plan de Grabación
          </h2>

          <div className="grid grid-cols-2 gap-4">
            {frames.map((frame, index) => {
              const sketchUrl = normalizeSketch(frame.imageUrl);
              return (
                <article
                  key={frame.id}
                  className="break-inside-avoid rounded-2xl border border-[#4C2371]/25 overflow-hidden bg-white flex flex-col"
                >
                  {/* Claqueta Header */}
                  <div className="bg-[#080E12] text-white px-3.5 py-2 flex items-center justify-between border-b-2 border-[#4C2371]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#C07EFF]">
                        {frame.sceneLabel}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/15 text-[9px] font-mono font-bold text-[#FACC15]">
                        {frame.section || "ESCENA"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-white/80">
                      <Clock className="w-3 h-3" />
                      <span>{frame.durationSec}s</span>
                      <span className="text-[#FACC15] font-bold ml-1">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </div>
                  </div>

                  {/* Sketch Visual */}
                  <div className="aspect-[4/5] bg-[#FBF9F4] border-b border-[#4C2371]/15 overflow-hidden flex items-center justify-center">
                    {sketchUrl ? (
                      <img
                        src={sketchUrl}
                        alt={frame.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="p-6 text-center text-xs text-[#4E4756]">
                        Sin bosquejo ilustrado todavía
                      </div>
                    )}
                  </div>

                  {/* Scene Text Details */}
                  <div className="p-3.5 space-y-2 text-xs flex-1">
                    <div className="inline-flex items-center gap-1 text-[10px] font-mono text-[#4C2371] bg-[#F6F3FA] px-2 py-0.5 rounded-full">
                      <Camera className="w-3 h-3" />
                      <span>{frame.cameraNote}</span>
                    </div>

                    <h3 className="font-display font-bold text-sm text-[#080E12]">
                      {frame.title}
                    </h3>

                    <p className="text-[11px] text-[#4E4756] leading-snug">
                      <strong className="text-[#080E12]">Qué se graba:</strong>{" "}
                      {frame.visualPrompt}
                    </p>

                    {frame.scriptText && (
                      <div className="p-2.5 rounded-xl bg-[#F6F3FA] border border-[#4C2371]/10 text-[11px] text-[#080E12] leading-relaxed">
                        <strong className="text-[#4C2371] font-mono text-[9px] block mb-0.5">
                          GUION / LOCUCIÓN:
                        </strong>
                        “{frame.scriptText}”
                      </div>
                    )}

                    {frame.notes && (
                      <p className="text-[10px] text-[#4E4756] italic">
                        <strong>Nota Filmmaker:</strong> {frame.notes}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
