"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Film,
  LayoutGrid,
  FolderOpen,
  Sparkles,
  FileText,
  FileSpreadsheet,
  Upload,
  Check,
  ArrowRight,
  ArrowLeft,
  Calendar,
  BarChart3,
  Plus,
  Trash2,
} from "lucide-react";
import {
  EPHEMERIS_CATALOG,
  EphemerisItem,
  GridRow,
  ParsedVideoScript,
  parseVideoScriptDoc,
} from "@/lib/wizard-engines";

interface WizardProject {
  id: string;
  name: string;
  clientName: string;
  driveFolderName?: string;
  driveFolderUrl?: string;
  industry?: string;
  monthlyPieceCount?: number;
  defaultCadence?: string;
  pieceMix?: string;
  strategicFocus?: string;
  brandManualUrl?: string;
  brandContext?: string;
  brandGuidelines?: string;
  metricoolBlogId?: string;
  metricoolBrand?: string;
  metricoolReports?: Array<{
    id: string;
    fileName: string;
    topInsights: string;
    summaryJson: string;
  }>;
  contentGrids?: Array<{
    id: string;
    title: string;
    monthLabel: string;
    googleSheetName: string;
  }>;
}

interface CreationWizardModalProps {
  onClose: () => void;
  onCompleted: (info: {
    mode: "VIDEO" | "GRAPHIC";
    count: number;
    message: string;
  }) => void;
}

const SAMPLE_RADAR_SCRIPT = `VIDEO 1 - ACABADO
HOOK
Un buen acabado no comienza con la pintura, comienza con la preparación de la pared.
CUERPO
Antes de aplicar la pintura, hay varios pasos que hacen la diferencia. Primero, revisamos la superficie, corregimos las imperfecciones y realizamos los resanes necesarios.
Después, viene el lijado y la preparación de la pared para conseguir una base uniforme que permita lograr un mejor resultado.
CTA
En Radar Corporation cuidamos cada etapa de tu proyecto para lograr resultados que marquen la diferencia. Contáctanos y solicita tu cotización.
REFERENCIAS: https://vt.tiktok.com/ZSgpQftCq/

VIDEO 2 - ILUMINACIÓN
HOOK
¿Sabías que la iluminación puede hacer que un espacio se vea completamente diferente sin cambiar todos sus elementos?
CUERPO
La iluminación es una parte importante de cualquier proyecto de remodelación. Una buena distribución de las luces puede resaltar los acabados y aportar profundidad.
En una sala puedes usar luz cálida acogedora, mientras que en una cocina es clave contar con buena iluminación en las áreas de trabajo.
CTA
En Radar Corporation te ayudamos a transformar tus espacios cuidando cada detalle. Escríbenos y conversemos sobre tu próximo proyecto.`;

async function parseJsonSafe(res: Response): Promise<Record<string, any>> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return {
      error:
        res.status === 504
          ? "La IA tardó más de lo esperado (504 Timeout). Intenta de nuevo o reduce temporalmente la cantidad de piezas."
          : `Error del servidor (${res.status}): ${text.slice(0, 160)}`,
    };
  }
}

export function CreationWizardModal({
  onClose,
  onCompleted,
}: CreationWizardModalProps) {
  const [projects, setProjects] = useState<WizardProject[]>([]);
  const [projectId, setProjectId] = useState<string>("");
  const [cadence, setCadence] = useState<"MENSUAL" | "BISEMANAL" | "SEMANAL">("MENSUAL");
  const [branch, setBranch] = useState<"NONE" | "VIDEO" | "GRAPHIC">("NONE");
  const [step, setStep] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  // ================= VIDEO BRANCH STATE =================
  const [vMonth, setVMonth] = useState("Diciembre 2026");
  const [vCampaign, setVCampaign] = useState("Campaña Mensual de Reels");
  const [vPlatform, setVPlatform] = useState("IG_REELS");
  const [vCount, setVCount] = useState(2);
  const [vVideos, setVVideos] = useState<ParsedVideoScript[]>([
    {
      number: 1,
      title: "VIDEO 1 - TEMA PRINCIPAL",
      hook: "",
      body: "",
      cta: "",
      references: "",
    },
    {
      number: 2,
      title: "VIDEO 2 - DEMOSTRACIÓN / PROCESO",
      hook: "",
      body: "",
      cta: "",
      references: "",
    },
  ]);
  const [vPasteMode, setVPasteMode] = useState(false);
  const [vRawPaste, setVRawPaste] = useState("");
  const [vDraftingAi, setVDraftingAi] = useState(false);
  const [aiStatusNote, setAiStatusNote] = useState("");
  const [aiError, setAiError] = useState<{ code?: string; message: string } | null>(null);

  // ================= GRAPHIC / MIXED BRANCH STATE =================
  const [gMonth, setGMonth] = useState("Diciembre 2026");
  const [gHorizon, setGHorizon] = useState<30 | 15 | 7>(30);
  const [gTargetCount, setGTargetCount] = useState(10);
  const [gMetricoolInsights, setGMetricoolInsights] = useState("");
  const [gMetricoolFileName, setGMetricoolFileName] = useState("");
  const [gMetricoolAutoBadge, setGMetricoolAutoBadge] = useState("");
  const [gAnalyzingMetricool, setGAnalyzingMetricool] = useState(false);
  const [gClientTopics, setGClientTopics] = useState("");
  const [gCreativeNotes, setGCreativeNotes] = useState("");
  const [gGeneratingPillars, setGGeneratingPillars] = useState(false);
  const [gPillarsForKey, setGPillarsForKey] = useState("");
  const [gPillarsSources, setGPillarsSources] = useState<{
    profile?: boolean;
    website?: boolean;
    metricool?: boolean;
    drive?: boolean;
  } | null>(null);
  const [gSelectedEphemeris, setGSelectedEphemeris] = useState<EphemerisItem[]>(
    EPHEMERIS_CATALOG["Diciembre 2026"].slice(0, 4)
  );
  const [gRows, setGRows] = useState<GridRow[]>([]);
  const [gObjective, setGObjective] = useState("");
  const [gCreateBoardCount, setGCreateBoardCount] = useState(3);

  const applyProjectDefaults = (p?: WizardProject) => {
    if (!p) return;
    const cad = (p.defaultCadence || "MENSUAL").toUpperCase();
    if (cad === "SEMANAL" || cad === "BISEMANAL" || cad === "MENSUAL") {
      setCadence(cad);
      setGHorizon(cad === "SEMANAL" ? 7 : cad === "BISEMANAL" ? 15 : 30);
    }
    if (p.monthlyPieceCount && p.monthlyPieceCount > 0) {
      setGTargetCount(p.monthlyPieceCount);
    }
    if (p.metricoolReports?.[0]) {
      setGMetricoolInsights(p.metricoolReports[0].topInsights);
      setGMetricoolFileName(p.metricoolReports[0].fileName);
    } else {
      setGMetricoolInsights("");
      setGMetricoolFileName("");
    }
    setGMetricoolAutoBadge("");
    setGClientTopics("");
    setGCreativeNotes("");
    setGPillarsForKey("");
    setGPillarsSources(null);

    // Auto-pull (or reuse monthly cache of) previous month's real Metricool data in the background!
    if (p.metricoolBlogId) {
      setGMetricoolAutoBadge("Sincronizando Metricool del mes anterior...");
      fetch(`/api/projects/${p.id}/metricool-sync`)
        .then((r) => r.json())
        .then((mc) => {
          if (mc?.ok && mc.topInsights) {
            setGMetricoolInsights(mc.topInsights);
            setGMetricoolFileName(`Metricool Auto (${mc.monthLabel})`);
            setGMetricoolAutoBadge(
              `✓ Metricool ${mc.monthLabel} (${mc.totalPosts} posts · ${
                mc.cached ? "caché del mes" : "recién actualizado"
              })`
            );
          } else {
            setGMetricoolAutoBadge("");
    setGClientTopics("");
    setGCreativeNotes("");
    setGPillarsForKey("");
    setGPillarsSources(null);
          }
        })
        .catch(() => setGMetricoolAutoBadge(""));
    }
  };

  useEffect(() => {
    fetch("/api/library")
      .then((r) => r.json())
      .then((data) => {
        const list: WizardProject[] = data.projects || [];
        setProjects(list);
        if (list.length > 0) {
          setProjectId(list[0].id);
          applyProjectDefaults(list[0]);
        }
      });
  }, []);

  const activeProject = projects.find((p) => p.id === projectId) || projects[0];

  const handleSelectProject = (id: string) => {
    setProjectId(id);
    const p = projects.find((item) => item.id === id);
    applyProjectDefaults(p);
  };

  // Sync video count to array
  const handleVideoCountChange = (count: number) => {
    const safe = Math.max(1, Math.min(8, count));
    setVCount(safe);
    setVVideos((prev) => {
      const next = [...prev];
      while (next.length < safe) {
        next.push({
          number: next.length + 1,
          title: `VIDEO ${next.length + 1} - NUEVO TEMA`,
          hook: "",
          body: "",
          cta: "",
          references: "",
        });
      }
      return next.slice(0, safe);
    });
  };

  const handleParseRawScript = (text: string) => {
    const parsed = parseVideoScriptDoc(text);
    if (parsed.length > 0) {
      setVVideos(parsed);
      setVCount(parsed.length);
      setVPasteMode(false);
    }
  };

  const handleDraftVideoScriptsWithAI = async () => {
    if (!activeProject) return;
    setVDraftingAi(true);
    setAiStatusNote("");
    setAiError(null);
    try {
      const res = await fetch("/api/wizard/video/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: activeProject.id,
          campaignName: vCampaign,
          monthLabel: vMonth,
          platform: vPlatform,
          topics: vVideos.map((v) => v.title),
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setAiError({ code: data.code, message: data.error || "Error con la IA" });
        return;
      }
      if (Array.isArray(data.videos) && data.videos.length > 0) {
        setVVideos(data.videos);
        setAiStatusNote(
          `✓ Guiones redactados con IA real (${data.provider}) para ${activeProject.name}.`
        );
        setStep(2);
      }
    } finally {
      setVDraftingAi(false);
    }
  };

  const handleSubmitVideoWizard = async () => {
    if (!activeProject) return;
    setBusy(true);
    try {
      const res = await fetch("/api/wizard/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: activeProject.id,
          campaignName: vCampaign,
          monthLabel: vMonth,
          cadence,
          platform: vPlatform,
          videosInput: vVideos,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onCompleted({
          mode: "VIDEO",
          count: data.assets?.length || vVideos.length,
          message: `Guion guardado en Google Docs (${activeProject.driveFolderName || activeProject.name}). Generando ${vVideos.length} storyboard(s) en tiempo real...`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUploadMetricool = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeProject) return;
    setGAnalyzingMetricool(true);
    setAiError(null);
    try {
      const fd = new FormData();
      fd.append("projectId", activeProject.id);
      fd.append("file", file);
      const res = await fetch("/api/wizard/metricool", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError({ code: data.code, message: data.error || "Error analizando Metricool" });
        return;
      }
      setGMetricoolFileName(file.name);
      setGMetricoolInsights(data.topInsights || "");
    } finally {
      setGAnalyzingMetricool(false);
    }
  };

  const toggleEphemeris = (item: EphemerisItem) => {
    setGSelectedEphemeris((prev) => {
      const exists = prev.some((e) => e.evento === item.evento);
      if (exists) return prev.filter((e) => e.evento !== item.evento);
      return [...prev, item];
    });
  };

  const handleGeneratePillarsWithAI = async (force = false) => {
    if (!activeProject) return;
    const key = `${activeProject.id}|${gMonth}|${cadence}`;
    if (!force && gPillarsForKey === key && (gClientTopics.trim() || gCreativeNotes.trim())) {
      return;
    }
    setGGeneratingPillars(true);
    setAiError(null);
    try {
      const res = await fetch("/api/wizard/pillars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: activeProject.id,
          monthLabel: gMonth,
          cadence,
          targetCount: gTargetCount,
          metricoolInsights: gMetricoolInsights,
          selectedEphemeris: gSelectedEphemeris,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setAiError({
          code: data.code,
          message: data.error || "Error generando pilares estratégicos con IA",
        });
        return;
      }
      if (data.clientTopics) setGClientTopics(data.clientTopics);
      if (data.creativeNotes) setGCreativeNotes(data.creativeNotes);
      setGPillarsSources(data.usedSources || null);
      setGPillarsForKey(key);
    } finally {
      setGGeneratingPillars(false);
    }
  };

  // Auto-generate personalized AI pillars whenever entering Step 2 of the Graphic/Mixed Wizard
  useEffect(() => {
    if (branch === "GRAPHIC" && step === 2 && activeProject) {
      handleGeneratePillarsWithAI(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branch, step, activeProject?.id, gMonth]);

  const handleProposeGraphicGrid = async () => {
    if (!activeProject) return;
    setBusy(true);
    setAiError(null);
    try {
      const res = await fetch("/api/wizard/graphic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PROPOSE",
          projectId: activeProject.id,
          monthLabel: gMonth,
          horizonDays: gHorizon,
          targetCount: gTargetCount,
          clientTopics: gClientTopics,
          selectedEphemeris: gSelectedEphemeris,
          creativeNotes: gCreativeNotes,
          metricoolInsights: gMetricoolInsights,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setAiError({ code: data.code, message: data.error || "Error generando parrilla con IA" });
        return;
      }
      const nextRows = data.rows || [];
      setGRows(nextRows);
      setGCreateBoardCount(nextRows.length);
      setGObjective(data.objective || "");
      setStep(3);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGraphicGrid = async () => {
    if (!activeProject) return;
    setBusy(true);
    setAiError(null);
    try {
      const res = await fetch("/api/wizard/graphic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE",
          projectId: activeProject.id,
          monthLabel: gMonth,
          horizonDays: gHorizon,
          cadence,
          objective: gObjective,
          metricoolLearnings: gMetricoolInsights,
          clientRequests: gClientTopics,
          brandFeedbackRules: activeProject.brandGuidelines || "",
          rows: gRows,
          ephemeris: gSelectedEphemeris,
          createBoardCount: gCreateBoardCount,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setAiError({
          code: data.code,
          message: data.error || "Error guardando la parrilla y creando la card",
        });
        return;
      }
      onCompleted({
        mode: "GRAPHIC",
        count: data.createdAssets?.length || 0,
        message: `Parrilla de ${gRows.length} piezas guardada en Google Sheets y agrupada en 1 sola card desplegable (${data.createdAssets?.length || 0} contenidos) en el tablero.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const monthEphemeris =
    EPHEMERIS_CATALOG[gMonth] || EPHEMERIS_CATALOG["Diciembre 2026"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080E12]/65 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-5xl paper-grain rounded-[30px] border border-[#4C2371]/25 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Wizard Header */}
        <div className="brand-surface px-6 py-5 text-white flex items-center justify-between shrink-0">
          <div>
            <span className="font-tech text-[10px] text-[#C07EFF] block">
              • WIZARD INTELIGENTE CRANEALO · ORGANIZADO POR CLIENTE &amp; DRIVE
            </span>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl mt-0.5">
              {branch === "NONE"
                ? "Crear Contenido o Campaña"
                : branch === "VIDEO"
                ? `Proceso Video · Paso ${step} de 2 (Google Docs → Storyboard IA)`
                : `Proceso Gráfico · Paso ${step} de 3 (Metricool → Google Sheet)`}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Wizard Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Active Client Pill on Steps > 0 so user always sees exact client & AI context */}
          {step > 0 && activeProject && (
            <div className="px-4 py-2.5 rounded-2xl bg-[#080E12] text-white text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Cliente seleccionado:{" "}
                  <strong className="text-[#FACC15]">{activeProject.name}</strong>
                  {activeProject.industry ? ` · ${activeProject.industry}` : ""}
                </span>
                <span className="font-mono text-[10px] text-[#C07EFF]">
                  {activeProject.driveFolderName || "Sin carpeta Drive vinculada"}
                </span>
              </div>
              {(activeProject.pieceMix || activeProject.strategicFocus) && (
                <div className="text-[11px] text-white/75 flex flex-wrap gap-x-3 gap-y-0.5">
                  {activeProject.pieceMix && (
                    <span>
                      <strong className="text-[#00D294]">Mix:</strong> {activeProject.pieceMix}
                    </span>
                  )}
                  {activeProject.strategicFocus && (
                    <span>
                      <strong className="text-[#00D294]">Enfoque:</strong>{" "}
                      {activeProject.strategicFocus}
                    </span>
                  )}
                  {gMetricoolAutoBadge && (
                    <span className="text-[#FACC15] font-mono">
                      {gMetricoolAutoBadge}
                    </span>
                  )}
                </div>
              )}
              {!activeProject.pieceMix && !activeProject.strategicFocus && gMetricoolAutoBadge && (
                <div className="text-[11px] text-[#FACC15] font-mono">
                  {gMetricoolAutoBadge}
                </div>
              )}
            </div>
          )}

          {/* Actionable AI Key Error Banner (Zero silent dummy data) */}
          {aiError && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-300 text-red-900 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs leading-relaxed">
                <strong>IA Real requerida:</strong> {aiError.message}
              </div>
              <a
                href="/settings"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#4C2371] text-white px-4 py-1.5 text-xs font-bold shrink-0"
              >
                Configurar API Key ahora →
              </a>
            </div>
          )}
          {/* ============================================================== */}
          {/* STEP 0: CLIENTE + SELECCIÓN DE RAMA (VIDEO VS GRÁFICO)         */}
          {/* ============================================================== */}
          {step === 0 && (
            <div className="space-y-6">
              {/* Client Selector with Drive Folder */}
              <div className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-tech text-[10px] text-[#4C2371]">
                    1. SELECCIONA EL CLIENTE (CARPETA GOOGLE DRIVE)
                  </label>
                  {activeProject?.driveFolderName && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#046C4E] bg-[#00D294]/15 px-2.5 py-0.5 rounded-full">
                      <FolderOpen className="w-3.5 h-3.5" />
                      {activeProject.driveFolderName}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProject(p.id)}
                      className={`p-3.5 rounded-2xl text-left border transition-all cursor-pointer ${
                        projectId === p.id
                          ? "bg-[#4C2371] text-white border-[#4C2371] shadow-sm"
                          : "bg-white text-[#080E12] border-[#4C2371]/15 hover:border-[#4C2371]"
                      }`}
                    >
                      <div className="font-display font-bold text-sm truncate">
                        {p.name}
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 truncate ${
                          projectId === p.id ? "text-white/80" : "text-[#4E4756]"
                        }`}
                      >
                        {p.clientName}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Cadence Selector: Mensual / Bisemanal / Semanal */}
              <div className="p-4 rounded-2xl bg-white border border-[#4C2371]/15 space-y-2.5">
                <div className="font-tech text-[10px] text-[#4C2371]">
                  2. FRECUENCIA / CADENCIA DE ESTA ENTREGA
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: "MENSUAL", label: "Mensual", sub: "30 días · Parrilla completa", days: 30 as const, count: 12 },
                    { id: "BISEMANAL", label: "Bisemanal", sub: "15 días · Quincena", days: 15 as const, count: 6 },
                    { id: "SEMANAL", label: "Semanal", sub: "7 días · Sprint semanal", days: 7 as const, count: 4 },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCadence(opt.id as "MENSUAL" | "BISEMANAL" | "SEMANAL");
                        setGHorizon(opt.days);
                        setGTargetCount(opt.count);
                        setGCreateBoardCount(opt.count);
                      }}
                      className={`p-3 rounded-2xl text-left border transition-all cursor-pointer ${
                        cadence === opt.id
                          ? "bg-[#080E12] text-white border-[#080E12] shadow-sm"
                          : "bg-[#F6F3FA]/60 text-[#080E12] border-[#4C2371]/15 hover:border-[#4C2371]"
                      }`}
                    >
                      <div className="font-display font-bold text-sm">{opt.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          cadence === opt.id ? "text-[#FACC15]" : "text-[#4E4756]"
                        }`}
                      >
                        {opt.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Branch Selection */}
              <div className="space-y-3">
                <div className="font-tech text-[10px] text-[#4C2371]">
                  3. ¿QUÉ TIPO DE ENTREGA VAS A CREAR? (SE AGRUPA EN 1 CARD DESPLEGABLE)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Branch 1: VIDEO */}
                  <button
                    type="button"
                    onClick={() => {
                      setBranch("VIDEO");
                      setStep(1);
                    }}
                    className="group text-left p-6 rounded-[24px] bg-white border-2 border-[#4C2371]/15 hover:border-[#4C2371] hover:shadow-lg transition-all cursor-pointer space-y-3"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#4C2371] text-[#FACC15] flex items-center justify-center">
                      <Film className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="font-tech text-[9px] text-[#7E4CA5]">
                        PROCESO 1 · AUDIOVISUAL
                      </span>
                      <h3 className="font-display font-extrabold text-xl text-[#080E12] mt-0.5 group-hover:text-[#4C2371]">
                        Producción de Video (Reels / TikTok)
                      </h3>
                    </div>
                    <p className="text-xs text-[#4E4756] leading-relaxed">
                      Define temas y cantidad del mes → redacta o sube el guion en formato{" "}
                      <strong>HOOK / CUERPO / CTA / REFERENCIAS</strong> (se guarda en{" "}
                      <strong>Google Docs</strong> en la carpeta del cliente) → el sistema crea el{" "}
                      <strong>Storyboard visual uniforme automáticamente</strong> y avisa en vivo en la tarjeta.
                    </p>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C2371] pt-1">
                      <span>Iniciar Wizard de Video</span>
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </button>

                  {/* Branch 2: GRAPHIC */}
                  <button
                    type="button"
                    onClick={() => {
                      setBranch("GRAPHIC");
                      setStep(1);
                    }}
                    className="group text-left p-6 rounded-[24px] bg-white border-2 border-[#4C2371]/15 hover:border-[#00D294] hover:shadow-lg transition-all cursor-pointer space-y-3"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#080E12] text-[#00D294] flex items-center justify-center">
                      <LayoutGrid className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="font-tech text-[9px] text-[#046C4E]">
                        PROCESO 2 · PARRILLA MIXTA (ESTÁTICOS + CARRUSELES + VIDEOS)
                      </span>
                      <h3 className="font-display font-extrabold text-xl text-[#080E12] mt-0.5 group-hover:text-[#046C4E]">
                        Parrilla Mixta ({cadence.toLowerCase()})
                      </h3>
                    </div>
                    <p className="text-xs text-[#4E4756] leading-relaxed">
                      Sube reporte de <strong>Metricool</strong> + lee historial de Drive del cliente → combina{" "}
                      <strong>cliente + efemérides + propuestas Cranealo</strong> → genera la parrilla asistida en{" "}
                      <strong>Google Sheets (11 columnas)</strong> y crea las piezas semanales listas para marcar visualmente.
                    </p>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#046C4E] pt-1">
                      <span>Iniciar Wizard Gráfico</span>
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* VIDEO BRANCH — STEP 1: TEMAS Y CANTIDAD                        */}
          {/* ============================================================== */}
          {branch === "VIDEO" && step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    NOMBRE DE CAMPAÑA
                  </label>
                  <input
                    type="text"
                    value={vCampaign}
                    onChange={(e) => setVCampaign(e.target.value)}
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    MES / PERIODO
                  </label>
                  <input
                    type="text"
                    value={vMonth}
                    onChange={(e) => setVMonth(e.target.value)}
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    CANTIDAD DE VIDEOS
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={vCount}
                    onChange={(e) => handleVideoCountChange(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm font-bold text-[#4C2371]"
                  />
                </div>
              </div>

              <div>
                <label className="font-tech text-[9px] text-[#4E4756] block mb-1.5">
                  TEMAS DE LOS {vCount} VIDEOS A DESARROLLAR
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {vVideos.map((vid, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[#4C2371]/15"
                    >
                      <span className="font-mono text-xs font-bold px-2 py-1 rounded-lg bg-[#F6F3FA] text-[#4C2371]">
                        #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={vid.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setVVideos((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, title: val } : item
                            )
                          );
                        }}
                        className="flex-1 text-sm focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setVVideos(parseVideoScriptDoc(SAMPLE_RADAR_SCRIPT));
                    setVCount(2);
                    setVCampaign("Remodelaciones & Acabados");
                    setStep(2);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4E4756] bg-[#F6F3FA] hover:bg-[#4C2371]/15 px-3.5 py-2 rounded-full transition-colors cursor-pointer"
                >
                  <span>Ejemplo Radar Corp</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBranch("NONE");
                      setStep(0);
                    }}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs text-[#4E4756] hover:bg-[#F6F3FA] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Atrás
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#4C2371]/25 bg-white hover:bg-[#F6F3FA] text-[#4C2371] px-4 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    <span>Escribir manual</span>
                  </button>
                  <button
                    type="button"
                    disabled={vDraftingAi}
                    onClick={handleDraftVideoScriptsWithAI}
                    className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white px-5 py-2.5 text-sm font-bold cursor-pointer shadow-sm"
                  >
                    <Sparkles className="w-4 h-4 text-[#FACC15]" />
                    <span>
                      {vDraftingAi
                        ? "Redactando guiones con IA..."
                        : "Redactar Guiones con IA →"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* VIDEO BRANCH — STEP 2: GUION ESTRUCTURADO GOOGLE DOCS          */}
          {/* ============================================================== */}
          {branch === "VIDEO" && step === 2 && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[#080E12]">
                  <FileText className="w-4 h-4 text-[#4C2371]" />
                  <span>
                    Se guardará como <strong>Google Doc</strong> en:{" "}
                    <strong className="text-[#4C2371]">
                      {activeProject?.driveFolderName || activeProject?.name}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={vDraftingAi}
                    onClick={handleDraftVideoScriptsWithAI}
                    className="inline-flex items-center gap-1 text-xs font-semibold bg-[#FACC15] text-[#080E12] px-3 py-1 rounded-full cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{vDraftingAi ? "Redactando..." : "Re-redactar con IA"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVPasteMode((p) => !p)}
                    className="text-xs font-semibold text-[#4C2371] bg-white border border-[#4C2371]/25 px-3 py-1 rounded-full cursor-pointer"
                  >
                    {vPasteMode
                      ? "Volver al editor por bloques"
                      : "Pegar guion completo (Auto-Parse)"}
                  </button>
                </div>
              </div>
              {aiStatusNote && (
                <div className="text-xs px-3.5 py-2 rounded-xl bg-[#00D294]/10 border border-[#00D294]/35 text-[#046C4E] font-medium">
                  {aiStatusNote}
                </div>
              )}

              {vPasteMode ? (
                <div className="space-y-3">
                  <textarea
                    rows={10}
                    value={vRawPaste}
                    onChange={(e) => setVRawPaste(e.target.value)}
                    placeholder={`Pega aquí tu guion en formato:\nVIDEO 1 - ACABADO\nHOOK\n...\nCUERPO\n...\nCTA\n...\nREFERENCIAS: https://...`}
                    className="w-full rounded-2xl border border-[#4C2371]/25 bg-white p-4 text-xs font-mono focus:outline-none focus:border-[#4C2371]"
                  />
                  <button
                    type="button"
                    onClick={() => handleParseRawScript(vRawPaste)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#080E12] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>Estructurar automáticamente en bloques HOOK / CUERPO / CTA</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {vVideos.map((vid, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-white border border-[#4C2371]/20 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[#4C2371]/10 pb-2">
                        <input
                          type="text"
                          value={vid.title}
                          onChange={(e) =>
                            setVVideos((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              )
                            )
                          }
                          className="font-display font-bold text-base text-[#856404] underline flex-1 focus:outline-none"
                        />
                        <span className="font-tech text-[9px] text-[#4C2371] bg-[#F6F3FA] px-2.5 py-1 rounded-full">
                          GOOGLE DOC BLOQUE #{idx + 1}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="font-tech text-[9px] text-[#4C2371] block mb-1">
                            HOOK (PRIMEROS 3 SEGUNDOS)
                          </label>
                          <textarea
                            rows={2}
                            value={vid.hook}
                            onChange={(e) =>
                              setVVideos((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, hook: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Frase gancho que detiene el scroll..."
                            className="w-full rounded-xl border border-[#4C2371]/15 bg-[#F6F3FA]/40 p-2.5 text-xs focus:outline-none focus:border-[#4C2371]"
                          />
                        </div>

                        <div>
                          <label className="font-tech text-[9px] text-[#4C2371] block mb-1">
                            CTA (LLAMADO A LA ACCIÓN) + REFERENCIA
                          </label>
                          <textarea
                            rows={2}
                            value={vid.cta}
                            onChange={(e) =>
                              setVVideos((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, cta: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Contáctanos y solicita tu cotización..."
                            className="w-full rounded-xl border border-[#4C2371]/15 bg-[#F6F3FA]/40 p-2.5 text-xs focus:outline-none focus:border-[#4C2371]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="font-tech text-[9px] text-[#4C2371] block mb-1">
                          CUERPO (DESARROLLO VISUAL Y LOCUCIÓN)
                        </label>
                        <textarea
                          rows={3}
                          value={vid.body}
                          onChange={(e) =>
                            setVVideos((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, body: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Describe paso a paso lo que se explica y se muestra en el video..."
                          className="w-full rounded-xl border border-[#4C2371]/15 bg-[#F6F3FA]/40 p-2.5 text-xs focus:outline-none focus:border-[#4C2371]"
                        />
                      </div>

                      <input
                        type="text"
                        value={vid.references}
                        onChange={(e) =>
                          setVVideos((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, references: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="REFERENCIAS: https://vt.tiktok.com/..."
                        className="w-full rounded-xl border border-[#4C2371]/15 bg-white px-3 py-1.5 text-xs font-mono text-[#4E4756]"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs text-[#4E4756] hover:bg-[#F6F3FA] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Atrás
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSubmitVideoWizard}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white px-6 py-3 text-sm font-bold cursor-pointer shadow-md"
                >
                  <Sparkles className="w-4 h-4 text-[#FACC15]" />
                  <span>
                    {busy
                      ? "Guardando Google Doc..."
                      : `Guardar en Google Docs y Crear ${vVideos.length} Storyboard(s) Automáticos`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* GRAPHIC BRANCH — STEP 1: METRICOOL + HISTORIAL DRIVE           */}
          {/* ============================================================== */}
          {branch === "GRAPHIC" && step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    MES A PLANIFICAR
                  </label>
                  <select
                    value={gMonth}
                    onChange={(e) => {
                      setGMonth(e.target.value);
                      setGSelectedEphemeris(
                        (EPHEMERIS_CATALOG[e.target.value] || []).slice(0, 4)
                      );
                    }}
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm font-semibold"
                  >
                    {Object.keys(EPHEMERIS_CATALOG).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    HORIZONTE DE PLANIFICACIÓN
                  </label>
                  <select
                    value={gHorizon}
                    onChange={(e) => {
                      const d = Number(e.target.value) as 30 | 15 | 7;
                      setGHorizon(d);
                      setCadence(d === 7 ? "SEMANAL" : d === 15 ? "BISEMANAL" : "MENSUAL");
                    }}
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm"
                  >
                    <option value={30}>Mensual (30 días)</option>
                    <option value={15}>Bisemanal (15 días)</option>
                    <option value={7}>Semanal (7 días)</option>
                  </select>
                </div>

                <div>
                  <label className="font-tech text-[9px] text-[#4E4756] block mb-1">
                    CANTIDAD DE IDEAS / PIEZAS
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={35}
                    value={gTargetCount}
                    onChange={(e) => setGTargetCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm font-bold text-[#4C2371]"
                  />
                </div>
              </div>

              {/* Metricool Upload + Insights Card */}
              <div className="p-5 rounded-2xl bg-white border border-[#4C2371]/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-[#4C2371]" />
                    <div>
                      <div className="font-display font-bold text-sm text-[#080E12]">
                        Punto de partida: Reporte de Metricool
                      </div>
                      <div className="text-[11px] text-[#4E4756]">
                        Sube el PDF o CSV de Metricool para extraer qué formatos y redes funcionan mejor.
                      </div>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 rounded-full bg-[#080E12] hover:bg-[#4C2371] text-white px-4 py-2 text-xs font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>
                      {gAnalyzingMetricool
                        ? "Analizando Metricool..."
                        : "Subir Reporte Metricool"}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.csv,.txt"
                      onChange={handleUploadMetricool}
                      className="hidden"
                    />
                  </label>
                </div>

                {gMetricoolFileName && (
                  <div className="text-[11px] font-mono text-[#046C4E] bg-[#00D294]/10 px-3 py-1.5 rounded-xl border border-[#00D294]/30">
                    ✓ Informe cargado: {gMetricoolFileName}
                  </div>
                )}

                <textarea
                  rows={4}
                  value={gMetricoolInsights}
                  onChange={(e) => setGMetricoolInsights(e.target.value)}
                  placeholder="Los aprendizajes clave de Metricool aparecerán aquí (o puedes editarlos libremente)..."
                  className="w-full rounded-xl border border-[#4C2371]/15 bg-[#F6F3FA]/50 p-3 text-xs leading-relaxed focus:outline-none focus:border-[#4C2371]"
                />
              </div>

              {/* Historical Drive Context & Brand Feedback Rules */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-2">
                  <div className="font-tech text-[9px] text-[#4C2371]">
                    HISTORIAL EN GOOGLE DRIVE DEL CLIENTE
                  </div>
                  {activeProject?.contentGrids?.length ? (
                    activeProject.contentGrids.map((g) => (
                      <div
                        key={g.id}
                        className="p-2.5 rounded-xl bg-white border border-[#4C2371]/10 text-xs flex items-center justify-between"
                      >
                        <span className="font-medium truncate">{g.googleSheetName}</span>
                        <span className="font-mono text-[10px] text-[#7E4CA5]">
                          {g.monthLabel}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#4E4756]">
                      Aún no hay parrillas previas guardadas para este cliente.
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-[#FBF9F4] border border-[#FACC15]/60 space-y-1.5">
                  <div className="font-tech text-[9px] text-[#080E12]">
                    REGLAS &amp; FEEDBACK DEL CLIENTE A RESPETAR SIEMPRE
                  </div>
                  <p className="text-xs text-[#4E4756] leading-relaxed">
                    {activeProject?.brandGuidelines ||
                      "Respetar identidad visual oficial, zonas seguras y tono de marca."}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setBranch("NONE");
                    setStep(0);
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs text-[#4E4756] hover:bg-[#F6F3FA] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Atrás
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-6 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  <span>Siguiente: Mix Estratégico (3 Pilares)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* GRAPHIC BRANCH — STEP 2: EL MIX (CLIENTE + EFEMÉRIDES + CRANEALO) */}
          {/* ============================================================== */}
          {branch === "GRAPHIC" && step === 2 && (
            <div className="space-y-5">
              {/* AI Dynamic Pillars Status Bar */}
              <div className="p-3.5 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Sparkles
                    className={`w-4 h-4 text-[#4C2371] ${
                      gGeneratingPillars ? "animate-spin" : ""
                    }`}
                  />
                  <span className="font-semibold text-[#080E12]">
                    {gGeneratingPillars
                      ? `IA generando pilares únicos para ${activeProject?.name || "este cliente"} (Perfil + Web + Top 8 Metricool)...`
                      : "Pilares generados con IA para este cliente"}
                  </span>
                  {gPillarsSources && !gGeneratingPillars && (
                    <div className="flex flex-wrap items-center gap-1">
                      {gPillarsSources.profile && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#4C2371]/20 text-[10px] font-mono text-[#4C2371]">
                          ✓ Perfil
                        </span>
                      )}
                      {gPillarsSources.website && (
                        <span className="px-2 py-0.5 rounded-full bg-[#00D294]/15 border border-[#00D294]/40 text-[10px] font-mono text-[#046C4E]">
                          ✓ Web
                        </span>
                      )}
                      {gPillarsSources.metricool && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FACC15]/25 border border-[#FACC15]/60 text-[10px] font-mono text-[#080E12]">
                          ✓ Metricool Top 8
                        </span>
                      )}
                      {gPillarsSources.drive && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#4C2371]/20 text-[10px] font-mono text-[#4C2371]">
                          ✓ Drive
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={gGeneratingPillars}
                  onClick={() => handleGeneratePillarsWithAI(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#080E12] hover:bg-[#4C2371] disabled:opacity-50 text-[#FACC15] hover:text-white px-3.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>
                    {gGeneratingPillars ? "Generando..." : "Regenerar Pilares con IA"}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-white border border-[#4C2371]/15 space-y-2">
                  <label className="font-tech text-[9px] text-[#4C2371] block">
                    PILAR 1: ¿QUÉ QUIERE COMUNICAR EL CLIENTE? (1 POR LÍNEA)
                  </label>
                  <textarea
                    rows={5}
                    value={gClientTopics}
                    onChange={(e) => setGClientTopics(e.target.value)}
                    placeholder={
                      gGeneratingPillars
                        ? "Analizando perfil, sitio web y Metricool del cliente..."
                        : "Temas específicos del cliente generados por IA (puedes editarlos libremente)..."
                    }
                    className="w-full rounded-xl border border-[#4C2371]/15 bg-[#F6F3FA]/40 p-3 text-xs focus:outline-none focus:border-[#4C2371]"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-white border border-[#4C2371]/15 space-y-2">
                  <label className="font-tech text-[9px] text-[#046C4E] block">
                    PILAR 3: PROPUESTAS CREATIVAS DE CRANEALO
                  </label>
                  <textarea
                    rows={5}
                    value={gCreativeNotes}
                    onChange={(e) => setGCreativeNotes(e.target.value)}
                    placeholder={
                      gGeneratingPillars
                        ? "Creando propuestas basadas en el Top 8 de Metricool del mes anterior..."
                        : "Propuestas creativas de Cranealo basadas en Metricool Top 8, web y perfil..."
                    }
                    className="w-full rounded-xl border border-[#4C2371]/15 bg-[#F6F3FA]/40 p-3 text-xs focus:outline-none focus:border-[#4C2371]"
                  />
                </div>
              </div>

              {/* Ephemerides Picker */}
              <div className="p-4 rounded-2xl bg-white border border-[#4C2371]/15 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#4C2371]" />
                    <span className="font-tech text-[10px] text-[#4C2371]">
                      PILAR 2: EFEMÉRIDES Y FECHAS CLAVE DE {gMonth.toUpperCase()}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-[#4E4756]">
                    {gSelectedEphemeris.length} seleccionadas
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {monthEphemeris.map((eph) => {
                    const checked = gSelectedEphemeris.some(
                      (s) => s.evento === eph.evento
                    );
                    return (
                      <button
                        key={eph.evento}
                        type="button"
                        onClick={() => toggleEphemeris(eph)}
                        className={`p-3 rounded-xl text-left border text-xs transition-all cursor-pointer ${
                          checked
                            ? "bg-[#4C2371]/10 border-[#4C2371] text-[#080E12]"
                            : "bg-[#F6F3FA]/40 border-[#4C2371]/10 text-[#4E4756]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-[#4C2371] font-bold">
                          <span>{eph.fecha}</span>
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="font-semibold text-[#080E12] mt-0.5">
                          {eph.evento}
                        </div>
                        <div className="text-[11px] text-[#4E4756] mt-0.5 line-clamp-1">
                          {eph.idea}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs text-[#4E4756] hover:bg-[#F6F3FA] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Atrás
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleProposeGraphicGrid}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-6 py-2.5 text-sm font-bold cursor-pointer shadow-sm"
                >
                  <Sparkles className="w-4 h-4 text-[#FACC15]" />
                  <span>
                    {busy
                      ? "Generando Parrilla..."
                      : "Generar Parrilla Asistida (Formato 11 Columnas)"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* GRAPHIC BRANCH — STEP 3: PARRILLA EXACTA 11 COLUMNAS + SHEET   */}
          {/* ============================================================== */}
          {branch === "GRAPHIC" && step === 3 && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#00D294]/10 border border-[#00D294]/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[#080E12]">
                  <FileSpreadsheet className="w-4 h-4 text-[#046C4E]" />
                  <span>
                    Formato oficial respetado (<strong>11 columnas PROMED</strong>). Se guardará en{" "}
                    <strong>Google Sheets</strong> dentro de{" "}
                    <strong>{activeProject?.driveFolderName || activeProject?.name}</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGRows((prev) => [
                      ...prev,
                      {
                        n: prev.length + 1,
                        fecha: "2026-12-28",
                        dia: "Lunes",
                        pilar: "Propuesta Creativa Cranealo",
                        formato: "Post Estático",
                        canales: "IG, FB, LI",
                        tema: "Nueva idea adicional",
                        copy: "Escribe aquí el copy sugerido...",
                        hashtags: "#Cranealo",
                        cta: "Escríbenos para más info.",
                        estado: "Pendiente",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold bg-white text-[#046C4E] border border-[#00D294]/40 px-3 py-1 rounded-full cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Añadir Fila
                </button>
              </div>

              {/* Editable 11-Column Grid Preview */}
              <div className="overflow-x-auto rounded-2xl border border-[#4C2371]/20 bg-white max-h-[340px]">
                <table className="w-full text-left border-collapse text-xs min-w-[980px]">
                  <thead className="bg-[#080E12] text-white sticky top-0 z-10">
                    <tr>
                      <th className="p-2.5 font-mono text-[10px]">N°</th>
                      <th className="p-2.5 font-mono text-[10px]">FECHA / DÍA</th>
                      <th className="p-2.5 font-mono text-[10px]">PILAR</th>
                      <th className="p-2.5 font-mono text-[10px]">FORMATO</th>
                      <th className="p-2.5 font-mono text-[10px]">CANALES</th>
                      <th className="p-2.5 font-mono text-[10px]">TEMA / TITULAR</th>
                      <th className="p-2.5 font-mono text-[10px]">COPY SUGERIDO</th>
                      <th className="p-2.5 font-mono text-[10px]">CTA</th>
                      <th className="p-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#4C2371]/10">
                    {gRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#F6F3FA]/60">
                        <td className="p-2 font-mono font-bold text-[#4C2371]">
                          {row.n}
                        </td>
                        <td className="p-2 whitespace-nowrap font-mono text-[11px]">
                          {row.fecha}
                          <div className="text-[10px] text-[#4E4756]">{row.dia}</div>
                        </td>
                        <td className="p-2">
                          <span className="px-2 py-0.5 rounded-full bg-[#F6F3FA] text-[#4C2371] text-[10px] font-medium">
                            {row.pilar}
                          </span>
                        </td>
                        <td className="p-2">
                          <select
                            value={row.formato}
                            onChange={(e) =>
                              setGRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, formato: e.target.value } : r
                                )
                              )
                            }
                            className="rounded-lg border border-[#4C2371]/15 px-1.5 py-1 text-[11px]"
                          >
                            <option>Post Estático</option>
                            <option>Carrusel</option>
                            <option>Video / Reel</option>
                            <option>Stories</option>
                          </select>
                        </td>
                        <td className="p-2 font-mono text-[11px]">{row.canales}</td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={row.tema}
                            onChange={(e) =>
                              setGRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, tema: e.target.value } : r
                                )
                              )
                            }
                            className="w-full min-w-[180px] bg-transparent border-b border-transparent focus:border-[#4C2371] focus:outline-none font-medium"
                          />
                        </td>
                        <td className="p-2 max-w-[220px]">
                          <input
                            type="text"
                            value={row.copy}
                            onChange={(e) =>
                              setGRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, copy: e.target.value } : r
                                )
                              )
                            }
                            className="w-full bg-transparent border-b border-transparent focus:border-[#4C2371] focus:outline-none text-[#4E4756]"
                          />
                        </td>
                        <td className="p-2 max-w-[150px] truncate text-[#4E4756]">
                          {row.cta}
                        </td>
                        <td className="p-2">
                          <button
                            type="button"
                            onClick={() =>
                              setGRows((prev) =>
                                prev
                                  .filter((_, i) => i !== idx)
                                  .map((r, i) => ({ ...r, n: i + 1 }))
                              )
                            }
                            className="text-red-500/70 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#080E12]">
                  <span>
                    Se creará <strong>1 sola card agrupada</strong> en el tablero con:
                  </span>
                  <select
                    value={gCreateBoardCount}
                    onChange={(e) => setGCreateBoardCount(Number(e.target.value))}
                    className="rounded-full bg-white border border-[#4C2371]/25 px-3 py-1 text-xs font-bold text-[#4C2371]"
                  >
                    <option value={gRows.length}>
                      Todas las {gRows.length} piezas (en 1 card)
                    </option>
                    <option value={5}>Primeras 5 piezas (en 1 card)</option>
                    <option value={3}>Primeras 3 piezas (en 1 card)</option>
                    <option value={0}>Solo guardar Parrilla Sheet (sin card)</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs text-[#4E4756] hover:bg-white cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Atrás
                  </button>
                  <button
                    type="button"
                    disabled={busy || gRows.length === 0}
                    onClick={handleSaveGraphicGrid}
                    className="inline-flex items-center gap-2 rounded-full bg-[#00D294] hover:bg-[#00BB7F] disabled:opacity-50 text-[#080E12] px-6 py-2.5 text-sm font-bold cursor-pointer shadow-md"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>
                      {busy
                        ? "Guardando Google Sheet..."
                        : "Guardar Google Sheet en Drive y Crear Piezas"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
