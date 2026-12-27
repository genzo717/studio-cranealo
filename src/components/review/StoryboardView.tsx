"use client";

import React, { useState } from "react";
import {
  Sparkles,
  GripVertical,
  Plus,
  Clock,
  Camera,
  ListTodo,
  Check,
  FileText,
  ExternalLink,
  RefreshCw,
  Pencil,
  AlertCircle,
  FileDown,
  Link2,
  Save,
} from "lucide-react";
import { StoryboardSketchSvg } from "./StoryboardSketchSvg";

function normalizeStoryboardUrl(url?: string): string {
  if (!url) return "";
  if (url.startsWith("/storyboards/")) {
    return url.replace("/storyboards/", "/api/storyboards/");
  }
  return url;
}

export interface StoryboardFrameItem {
  id: string;
  orderIndex: number;
  sceneLabel: string;
  section?: string;
  title: string;
  visualPrompt: string;
  visualType?: string;
  imageUrl?: string;
  onScreenText?: string;
  scriptText: string;
  durationSec: number;
  cameraNote: string;
  accentColor: string;
  notes: string;
}

interface StoryboardViewProps {
  assetId: string;
  frames: StoryboardFrameItem[];
  googleDocUrl?: string;
  scriptReferences?: string;
  onRefresh: () => Promise<void>;
}

export function StoryboardView({
  assetId,
  frames,
  googleDocUrl,
  scriptReferences,
  onRefresh,
}: StoryboardViewProps) {
  const [aiBrief, setAiBrief] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sketchingAll, setSketchingAll] = useState(false);
  const [sketchingFrameId, setSketchingFrameId] = useState<string | null>(null);
  const [aiError, setAiError] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [convertedIds, setConvertedIds] = useState<Record<string, boolean>>({});
  const [addingManual, setAddingManual] = useState(false);

  // Editable Reference URL
  const [refUrl, setRefUrl] = useState(scriptReferences || "");
  const [savingRef, setSavingRef] = useState(false);
  const [savedRefToast, setSavedRefToast] = useState(false);

  React.useEffect(() => {
    setRefUrl(scriptReferences || "");
  }, [scriptReferences]);

  const handleSaveReference = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRef(true);
    try {
      const res = await fetch(`/api/assets/${assetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scriptReferences: refUrl.trim() }),
      });
      if (res.ok) {
        setSavedRefToast(true);
        setTimeout(() => setSavedRefToast(false), 2000);
        await onRefresh();
      }
    } finally {
      setSavingRef(false);
    }
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setAiError("");
    try {
      const res = await fetch(`/api/assets/${assetId}/storyboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "AI_GENERATE",
          brief: aiBrief.trim(),
          referenceUrl: refUrl.trim(),
          replaceExisting,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAiError(json.error || "Error generando escenas con IA.");
        return;
      }
      if (json.suggestedReferenceUrl && !refUrl.trim()) {
        setRefUrl(json.suggestedReferenceUrl);
      }
      setAiBrief("");
      await onRefresh();
    } catch (err) {
      setAiError(String(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateSketches = async (frameId?: string) => {
    setAiError("");
    if (frameId) {
      setSketchingFrameId(frameId);
    } else {
      setSketchingAll(true);
    }
    try {
      const res = await fetch(`/api/assets/${assetId}/storyboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "REGENERATE_SKETCHES",
          ...(frameId ? { frameId } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAiError(json.error || "No se pudo ilustrar el bosquejo con IA.");
        return;
      }
      await onRefresh();
    } catch (err) {
      setAiError(String(err));
    } finally {
      setSketchingAll(false);
      setSketchingFrameId(null);
    }
  };

  const handleAddScene = async () => {
    setAddingManual(true);
    try {
      await fetch(`/api/assets/${assetId}/storyboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `Nueva Escena #${frames.length + 1}`,
          visualPrompt: "Describe el encuadre, acción o recurso visual...",
          scriptText: "Texto de locución o subtítulo principal.",
          durationSec: 3,
          cameraNote: "Plano Medio · 35mm",
        }),
      });
      await onRefresh();
    } finally {
      setAddingManual(false);
    }
  };

  const handleDropReorder = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const list = [...frames];
    const fromIdx = list.findIndex((f) => f.id === draggedId);
    const toIdx = list.findIndex((f) => f.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDraggedId(null);

    await fetch(`/api/assets/${assetId}/storyboard`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: list.map((f) => f.id) }),
    });
    await onRefresh();
  };

  const handleConvertToTodo = async (frame: StoryboardFrameItem) => {
    await fetch(`/api/assets/${assetId}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `[${frame.sceneLabel}] ${frame.title}: ${
          frame.notes || frame.visualPrompt.slice(0, 60)
        }`,
        assignee: "Sofía (Motion)",
        priority: "MEDIUM",
      }),
    });
    setConvertedIds((prev) => ({ ...prev, [frame.id]: true }));
    await onRefresh();
  };

  const totalSec = frames.reduce((s, f) => s + f.durationSec, 0);

  return (
    <div className="space-y-5">
      {/* Reference URL (Always visible, AI-suggested + Editable) & Google Doc Strip */}
      <div className="p-4 rounded-[22px] bg-white border border-[#4C2371]/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#4C2371]/10 text-[#4C2371] flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div>
              <div className="font-tech text-[9px] text-[#4C2371]">
                REFERENCIA VISUAL DE RODAJE (SUGERIDA POR IA · EDITABLE)
              </div>
              <div className="text-xs text-[#4E4756]">
                Visible para el cliente, el filmmaker y en el PDF exportado del storyboard.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {googleDocUrl && (
              <a
                href={googleDocUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F3FA] hover:bg-[#4C2371] text-[#4C2371] hover:text-white px-3.5 py-1.5 text-xs font-semibold transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Abrir Guion (Google Doc)</span>
              </a>
            )}
            <a
              href={`/api/assets/${assetId}/storyboard/pdf`}
              download
              className="inline-flex items-center gap-1.5 rounded-full bg-[#080E12] hover:bg-[#4C2371] text-[#FACC15] hover:text-white px-4 py-1.5 text-xs font-bold transition-colors shadow-sm"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Descargar PDF</span>
            </a>
          </div>
        </div>

        <form onSubmit={handleSaveReference} className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={refUrl}
            onChange={(e) => setRefUrl(e.target.value)}
            placeholder="https://vt.tiktok.com/... o https://www.instagram.com/reel/..."
            className="flex-1 min-w-[240px] rounded-xl border border-[#4C2371]/20 bg-[#F6F3FA]/70 px-3.5 py-2 text-xs font-mono text-[#080E12] focus:outline-none focus:border-[#4C2371]"
          />
          <button
            type="submit"
            disabled={savingRef}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            {savedRefToast ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#00D294]" />
                <span>Guardado</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>{savingRef ? "Guardando..." : "Guardar URL"}</span>
              </>
            )}
          </button>
          {refUrl.trim().startsWith("http") && (
            <a
              href={refUrl.trim()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#4C2371]/20 bg-white hover:bg-[#F6F3FA] text-[#080E12] px-3.5 py-2 text-xs font-medium"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Referencia</span>
            </a>
          )}
        </form>
      </div>

      {/* AI Assisted Storyboard Bar */}
      <form
        onSubmit={handleAiGenerate}
        className="brand-surface rounded-[24px] p-5 text-white space-y-3"
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <Sparkles className="w-4 h-4 text-[#FACC15]" />
              <span className="font-tech text-[10px] text-[#C07EFF]">
                TOMA AUTOMÁTICAMENTE EL CONTENIDO PROPUESTO + PERFIL DEL CLIENTE + REFERENCIA URL
              </span>
            </div>
            <input
              type="text"
              value={aiBrief}
              onChange={(e) => setAiBrief(e.target.value)}
              placeholder="(Opcional) Enriquecer dirección: ej. 'planos detalle de manos', 'ritmo más ágil', 'mostrar antes y después'..."
              className="w-full mt-1 rounded-xl bg-white/10 border border-white/20 px-4 py-2.5 text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-[#FACC15]"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FACC15] hover:bg-[#eab308] disabled:opacity-50 text-[#080E12] px-5 py-2.5 text-sm font-bold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{generating ? "Creando Storyboard..." : "Generar Storyboard IA"}</span>
            </button>
            <button
              type="button"
              onClick={handleAddScene}
              disabled={addingManual}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-4 py-2.5 text-sm font-medium cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Escena</span>
            </button>
          </div>
        </div>
        {frames.length > 0 && (
          <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="rounded accent-[#FACC15]"
            />
            <span>Reemplazar escenas actuales con el nuevo storyboard completo</span>
          </label>
        )}
      </form>

      {aiError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {/* Summary Strip + Regenerate Sketches Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#4E4756] px-1">
        <span className="font-editorial text-base text-[#4E4756]">
          Arrastra las claquetas para reordenar la secuencia. Cada escena se dibuja en estilo bosquejo a lápiz y tinta.
        </span>
        <div className="flex items-center gap-2">
          {frames.length > 0 && (
            <button
              type="button"
              onClick={() => handleRegenerateSketches()}
              disabled={sketchingAll || generating}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer shadow-sm"
            >
              <Pencil className={`w-3.5 h-3.5 ${sketchingAll ? "animate-spin" : ""}`} />
              <span>
                {sketchingAll
                  ? "Dibujando bosquejos IA..."
                  : "Ilustrar todos los bosquejos IA"}
              </span>
            </button>
          )}
          <span className="font-mono px-3 py-1 rounded-full bg-white border border-[#4C2371]/15 text-[#4C2371] font-semibold">
            {frames.length} ESCENAS · DURACIÓN EST. {totalSec}s
          </span>
        </div>
      </div>

      {/* Drag & Drop Uniform Visual Storyboard Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {frames.map((frame, index) => {
          const sketchUrl = normalizeStoryboardUrl(frame.imageUrl);
          const isSketchingThis = sketchingAll || sketchingFrameId === frame.id;
          return (
          <div
            key={frame.id}
            draggable
            onDragStart={() => setDraggedId(frame.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDropReorder(frame.id)}
            className="bg-white rounded-[24px] border border-[#4C2371]/20 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col cursor-grab active:cursor-grabbing"
          >
            {/* Claqueta Cranealo Header */}
            <div className="bg-[#080E12] text-white px-4 py-2.5 flex items-center justify-between border-b-2 border-[#4C2371]">
              <div className="flex items-center gap-2">
                <GripVertical className="w-4 h-4 text-white/40" />
                <span className="font-tech text-[10px] text-[#C07EFF]">
                  {frame.sceneLabel}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-white/75">
                  <Clock className="w-3 h-3" />
                  {frame.durationSec}s
                </span>
                <span className="font-editorial text-xl text-[#FACC15] leading-none">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
            </div>

            {/* Uniform Cranealo Vertical Social Storyboard Frame */}
            <div className="aspect-[4/5] border-b border-[#4C2371]/15 bg-[#FBF9F4] overflow-hidden relative flex items-center justify-center group">
              {isSketchingThis ? (
                <div className="flex flex-col items-center justify-center gap-2 p-6 text-center">
                  <RefreshCw className="w-7 h-7 text-[#4C2371] animate-spin" />
                  <span className="font-tech text-[10px] text-[#4C2371]">
                    DIBUJANDO BOSQUEJO IA...
                  </span>
                  <span className="text-[11px] text-[#4E4756]">
                    Lápiz y tinta 9:16
                  </span>
                </div>
              ) : sketchUrl ? (
                <>
                  <img
                    src={sketchUrl}
                    alt={frame.title}
                    className="w-full h-full object-cover bg-[#FBF9F4]"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#080E12]/80 text-[#FACC15] font-mono text-[9px] font-bold">
                    {frame.section || "ESCENA"} · BOSQUEJO IA
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRegenerateSketches(frame.id);
                    }}
                    title="Re-dibujar bosquejo de esta escena"
                    className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#080E12]/85 hover:bg-[#4C2371] text-white text-[10px] font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Re-dibujar</span>
                  </button>
                </>
              ) : (
                <div className="w-full h-full relative">
                  <StoryboardSketchSvg
                    visualType={frame.visualType || "PRESENTER"}
                    section={frame.section || "CUERPO"}
                    onScreenText={frame.onScreenText || frame.title}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRegenerateSketches(frame.id);
                    }}
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white text-[11px] font-semibold shadow-md cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Dibujar bosquejo IA</span>
                  </button>
                </div>
              )}
            </div>

            {/* Script, Visual Action & Camera */}
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1 text-[10px] font-mono text-[#4C2371] bg-[#F6F3FA] px-2 py-0.5 rounded-full">
                  <Camera className="w-3 h-3" />
                  <span>{frame.cameraNote}</span>
                </div>

                <h4 className="font-display font-bold text-sm text-[#080E12] leading-snug">
                  {frame.title}
                </h4>

                <p className="text-[11px] text-[#4E4756] leading-snug">
                  <strong className="text-[#080E12]">Qué se graba:</strong>{" "}
                  {frame.visualPrompt}
                </p>

                {frame.scriptText && (
                  <p className="text-xs text-[#080E12] italic bg-[#F6F3FA] p-2.5 rounded-xl border border-[#4C2371]/10 leading-relaxed">
                    “{frame.scriptText}”
                  </p>
                )}

                {frame.notes && (
                  <p className="text-[10px] text-[#4E4756] leading-snug">
                    <strong className="text-[#4C2371]">Nota Filmmaker:</strong>{" "}
                    {frame.notes}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleConvertToTodo(frame)}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  convertedIds[frame.id]
                    ? "bg-[#00D294]/15 text-[#046C4E]"
                    : "bg-[#F6F3FA] hover:bg-[#4C2371] text-[#4C2371] hover:text-white"
                }`}
              >
                {convertedIds[frame.id] ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Convertido a To-Do</span>
                  </>
                ) : (
                  <>
                    <ListTodo className="w-3.5 h-3.5" />
                    <span>Convertir nota en To-Do</span>
                  </>
                )}
              </button>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
