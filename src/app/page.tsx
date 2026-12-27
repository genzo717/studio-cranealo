"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Send,
  ExternalLink,
  MessageSquare,
  Lock,
  CheckSquare,
  Film,
  Image as ImageIcon,
  FileText,
  Sparkles,
  ArrowRight,
  GripVertical,
  Clapperboard,
  Loader2,
  CheckCircle2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";
import { StudioNavbar } from "@/components/StudioNavbar";
import { DispatchModal } from "@/components/DispatchModal";
import { CreationWizardModal } from "@/components/CreationWizardModal";
import {
  TeamAssignPopover,
  TeamMemberBrief,
  AssignmentBrief,
} from "@/components/TeamAssignPopover";
import { STAGES, PLATFORMS, StageKey } from "@/lib/constants";

interface Project {
  id: string;
  name: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  brandColor: string;
}

interface AssetCard {
  id: string;
  projectId: string;
  code: string;
  title: string;
  description: string;
  type: string;
  platform: string;
  stage: StageKey;
  storyboardStatus?: string;
  batchId?: string | null;
  batchName?: string;
  cadence?: string;
  magicToken: string;
  approveToken: string;
  project: Project;
  versions: Array<{
    id: string;
    versionNumber: number;
    fileUrl: string;
    thumbnailUrl: string;
  }>;
  comments: Array<{
    id: string;
    visibility: string;
    resolved: boolean;
  }>;
  todos: Array<{ id: string; completed: boolean }>;
  assignments?: AssignmentBrief[];
  _count: { storyboardFrames: number; inboundMessages: number };
}

type ColumnItem =
  | { kind: "SINGLE"; asset: AssetCard }
  | {
      kind: "BATCH";
      batchId: string;
      batchName: string;
      cadence: string;
      project: Project;
      assets: AssetCard[];
    };

export default function StudioBoardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [assets, setAssets] = useState<AssetCard[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberBrief[]>([]);
  const [unprocessedInbox, setUnprocessedInbox] = useState(0);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [draggedTarget, setDraggedTarget] = useState<{
    kind: "SINGLE" | "BATCH";
    id: string;
  } | null>(null);
  const [dragOverStage, setDragOverStage] = useState<StageKey | null>(null);
  const [expandedBatches, setExpandedBatches] = useState<Record<string, boolean>>({});
  const [dispatchAsset, setDispatchAsset] = useState<AssetCard | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);

  const prevGeneratingIds = useRef<Set<string>>(new Set());

  const showNotice = useCallback((msg: string) => {
    setLiveToast(msg);
    setTimeout(() => {
      setLiveToast((curr) => (curr === msg ? null : curr));
    }, 5500);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [projRes, assetRes, inboxRes, teamRes] = await Promise.all([
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/assets", { cache: "no-store" }),
        fetch("/api/inbox", { cache: "no-store" }),
        fetch("/api/team", { cache: "no-store" }),
      ]);
      const [projData, assetData, inboxData, teamData] = await Promise.all([
        projRes.json(),
        assetRes.json(),
        inboxRes.json(),
        teamRes.json(),
      ]);

      const newlyReady = (assetData as AssetCard[]).filter(
        (a) =>
          a.storyboardStatus === "READY" && prevGeneratingIds.current.has(a.id)
      );
      if (newlyReady.length > 0) {
        showNotice(
          `✨ ¡Storyboard listo en tiempo real para ${newlyReady
            .map((a) => `${a.code} (${a.title})`)
            .join(", ")}!`
        );
      }

      prevGeneratingIds.current = new Set(
        (assetData as AssetCard[])
          .filter((a) => a.storyboardStatus === "GENERATING")
          .map((a) => a.id)
      );

      setProjects(projData);
      setAssets(assetData);
      setTeamMembers(teamData.members || []);
      setUnprocessedInbox(
        Array.isArray(inboxData)
          ? inboxData.filter((m: { status: string }) => m.status === "UNPROCESSED")
              .length
          : 0
      );
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const hasGenerating = assets.some((a) => a.storyboardStatus === "GENERATING");
  useEffect(() => {
    if (!hasGenerating) return;
    const interval = setInterval(() => {
      loadData();
    }, 2000);
    return () => clearInterval(interval);
  }, [hasGenerating, loadData]);

  const filteredAssets =
    selectedProjectId === "ALL"
      ? assets
      : assets.filter((a) => a.projectId === selectedProjectId);

  const handleDropStage = async (targetStage: StageKey) => {
    setDragOverStage(null);
    if (!draggedTarget) return;

    if (draggedTarget.kind === "SINGLE") {
      const current = assets.find((a) => a.id === draggedTarget.id);
      setDraggedTarget(null);
      if (!current || current.stage === targetStage) return;

      setAssets((prev) =>
        prev.map((a) =>
          a.id === current.id ? { ...a, stage: targetStage } : a
        )
      );
      await fetch(`/api/assets/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: targetStage }),
      });
    } else {
      const bId = draggedTarget.id;
      setDraggedTarget(null);
      setAssets((prev) =>
        prev.map((a) => (a.batchId === bId ? { ...a, stage: targetStage } : a))
      );
      await fetch(`/api/batches/${bId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: targetStage }),
      });
    }
    await loadData();
  };

  const handleDeleteAsset = async (asset: AssetCard) => {
    if (!confirm(`¿Borrar la pieza "${asset.title}"?`)) return;
    setAssets((prev) => prev.filter((a) => a.id !== asset.id));
    await fetch(`/api/assets/${asset.id}`, { method: "DELETE" });
    showNotice(`Pieza ${asset.code} eliminada.`);
  };

  const handleDeleteBatch = async (batchId: string, batchName: string, count: number) => {
    if (
      !confirm(
        `¿Borrar el paquete completo "${batchName}" y sus ${count} piezas?`
      )
    )
      return;
    setAssets((prev) => prev.filter((a) => a.batchId !== batchId));
    await fetch(`/api/batches/${batchId}`, { method: "DELETE" });
    showNotice(`Paquete "${batchName}" eliminado.`);
  };

  // Group assets inside a stage into Single cards + Batch Package cards
  const buildColumnItems = (colAssets: AssetCard[]): ColumnItem[] => {
    const items: ColumnItem[] = [];
    const batchMap = new Map<string, AssetCard[]>();

    for (const a of colAssets) {
      if (a.batchId) {
        const list = batchMap.get(a.batchId) || [];
        list.push(a);
        batchMap.set(a.batchId, list);
      } else {
        items.push({ kind: "SINGLE", asset: a });
      }
    }

    for (const [batchId, group] of batchMap.entries()) {
      if (group.length === 1) {
        items.push({ kind: "SINGLE", asset: group[0] });
      } else {
        items.unshift({
          kind: "BATCH",
          batchId,
          batchName: group[0].batchName || `Entrega Agrupada (${group.length})`,
          cadence: group[0].cadence || "MENSUAL",
          project: group[0].project,
          assets: group,
        });
      }
    }

    return items;
  };

  const stats = {
    inClientReview: assets.filter((a) => a.stage === "CLIENT_REVIEW").length,
    approved: assets.filter(
      (a) => a.stage === "APPROVED" || a.stage === "PUBLISHED"
    ).length,
    openTodos: assets.reduce(
      (sum, a) => sum + a.todos.filter((t) => !t.completed).length,
      0
    ),
  };

  return (
    <div className="min-h-screen flex flex-col">
      <StudioNavbar
        unprocessedCount={unprocessedInbox}
        onNewAsset={() => setShowWizard(true)}
      />

      {liveToast && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="p-3.5 rounded-2xl bg-[#080E12] text-white border border-[#00D294] flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
              <Sparkles className="w-4 h-4 text-[#FACC15] shrink-0" />
              <span>{liveToast}</span>
            </div>
            <button
              onClick={() => setLiveToast(null)}
              className="text-xs text-white/60 hover:text-white cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Editorial Hero Strip */}
      <section className="paper-grain border-b border-[#4C2371]/15">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full bg-[#4C2371]" />
              <span className="font-tech text-[10px] text-[#4C2371]">
                CRANEALO STUDIO — PARRILLAS MIXTAS &amp; FLUJO CREATIVO
              </span>
            </div>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#080E12] leading-[1.02]">
              Piezas que se aprueban{" "}
              <span className="font-editorial text-[#7E4CA5] text-[1.08em]">
                sin fricción.
              </span>
            </h1>
            <p className="text-sm text-[#4E4756] mt-2 max-w-2xl">
              Agrupa entregas mensuales, bisemanales o semanales (videos y
              estáticos juntos) en un solo card desplegable con equipo asignado y
              storyboards IA en tiempo real.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="px-4 py-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15">
              <div className="font-tech text-[9px] text-[#4E4756]">
                EN REVISIÓN CLIENTE
              </div>
              <div className="font-display font-extrabold text-2xl text-[#4C2371] mt-0.5">
                {stats.inClientReview}
              </div>
            </div>
            <div className="px-4 py-3 rounded-2xl bg-[#00D294]/10 border border-[#00D294]/35">
              <div className="font-tech text-[9px] text-[#046C4E]">
                APROBADAS / LISTAS
              </div>
              <div className="font-display font-extrabold text-2xl text-[#046C4E] mt-0.5">
                {stats.approved}
              </div>
            </div>
            <div className="px-4 py-3 rounded-2xl bg-white border border-[#4C2371]/15">
              <div className="font-tech text-[9px] text-[#4E4756]">
                TO-DOS ACTIVOS
              </div>
              <div className="font-display font-extrabold text-2xl text-[#080E12] mt-0.5">
                {stats.openTodos}
              </div>
            </div>
            <Link
              href="/inbox"
              className="px-4 py-3 rounded-2xl bg-[#080E12] text-white border border-[#4C2371]/30 hover:bg-[#191026] transition-colors"
            >
              <div className="font-tech text-[9px] text-[#C07EFF]">
                INBOX WHATSAPP/MAIL
              </div>
              <div className="font-display font-extrabold text-2xl text-[#FACC15] mt-0.5 flex items-center justify-between">
                <span>{unprocessedInbox}</span>
                <ArrowRight className="w-4 h-4 text-white/70" />
              </div>
            </Link>
          </div>
        </div>

        {/* Client Dropdown Filter */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="font-tech text-[10px] text-[#4E4756]">
              FILTRAR POR CLIENTE:
            </span>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="rounded-full border border-[#4C2371]/25 bg-white hover:border-[#4C2371] px-4 py-2 text-xs font-semibold text-[#080E12] shadow-xs cursor-pointer focus:outline-none focus:border-[#4C2371]"
            >
              <option value="ALL">
                Todos los Clientes ({assets.length} piezas)
              </option>
              {projects.map((p) => {
                const count = assets.filter((a) => a.projectId === p.id).length;
                return (
                  <option key={p.id} value={p.id}>
                    {p.name} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/clients"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#080E12] bg-white hover:bg-[#F6F3FA] px-3.5 py-1.5 rounded-full border border-[#4C2371]/20 transition-all"
            >
              <span>Perfiles de Clientes</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Kanban Approval Columns */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 overflow-x-auto">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {STAGES.map((s) => (
              <div
                key={s.key}
                className="h-96 rounded-[24px] bg-white/60 border border-[#4C2371]/10 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 min-w-[1180px]">
            {STAGES.map((stage) => {
              const colAssets = filteredAssets.filter(
                (a) => a.stage === stage.key
              );
              const colItems = buildColumnItems(colAssets);
              const isOver = dragOverStage === stage.key;

              return (
                <div
                  key={stage.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStage(stage.key);
                  }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={() => handleDropStage(stage.key)}
                  className={`flex flex-col rounded-[24px] p-3 border transition-all min-h-[540px] ${
                    isOver
                      ? "bg-[#4C2371]/10 border-[#4C2371] ring-2 ring-[#4C2371]/25"
                      : "bg-white/75 border-[#4C2371]/15"
                  }`}
                >
                  {/* Column Header */}
                  <div className="flex items-center justify-between px-1.5 pb-3 mb-2 border-b border-[#4C2371]/10">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: stage.dotColor }}
                      />
                      <h2 className="font-display font-bold text-sm text-[#080E12]">
                        {stage.label}
                      </h2>
                    </div>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-[#F6F3FA] text-[#4C2371] font-semibold">
                      {colAssets.length}
                    </span>
                  </div>

                  {/* Cards (Grouped Packages + Single Assets) */}
                  <div className="space-y-3 flex-1">
                    {colItems.map((item) => {
                      // ======================================================
                      // 1. GROUPED MIXED PACKAGE CARD (EXPANDABLE ACCORDION)
                      // ======================================================
                      if (item.kind === "BATCH") {
                        const isExpanded = Boolean(expandedBatches[item.batchId]);
                        const videoCount = item.assets.filter(
                          (a) => a.type === "VIDEO"
                        ).length;
                        const staticCount = item.assets.length - videoCount;
                        const anyGenerating = item.assets.some(
                          (a) => a.storyboardStatus === "GENERATING"
                        );
                        const readyCount = item.assets.filter(
                          (a) => a.storyboardStatus === "READY"
                        ).length;
                        const totalTodos = item.assets.reduce(
                          (s, a) => s + a.todos.length,
                          0
                        );
                        const doneTodos = item.assets.reduce(
                          (s, a) =>
                            s + a.todos.filter((t) => t.completed).length,
                          0
                        );
                        // Unique assigned members across batch
                        const uniqueAssignments = Array.from(
                          new Map(
                            item.assets
                              .flatMap((a) => a.assignments || [])
                              .map((asg) => [asg.memberId, asg])
                          ).values()
                        );

                        return (
                          <div
                            key={item.batchId}
                            draggable
                            onDragStart={() =>
                              setDraggedTarget({
                                kind: "BATCH",
                                id: item.batchId,
                              })
                            }
                            onDragEnd={() => {
                              setDraggedTarget(null);
                              setDragOverStage(null);
                            }}
                            className="bg-white rounded-[22px] p-3 border-2 border-[#4C2371]/30 hover:border-[#4C2371] shadow-sm hover:shadow-md transition-all cursor-grab active:cursor-grabbing space-y-2.5"
                          >
                            {/* Top Package Meta */}
                            <div className="flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 text-[#4C2371]" />
                                <span className="font-tech text-[8px] px-2 py-0.5 rounded-full bg-[#4C2371] text-white font-bold">
                                  {item.cadence}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteBatch(
                                    item.batchId,
                                    item.batchName,
                                    item.assets.length
                                  )
                                }
                                title="Eliminar paquete completo"
                                className="p-1 rounded-full text-[#4E4756]/50 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Package Title & Mix Count — Clickable to open Studio just like all cards! */}
                            <Link
                              href={`/assets/${item.assets[0].id}`}
                              className="block group"
                            >
                              <h3 className="font-display font-extrabold text-sm text-[#080E12] group-hover:text-[#4C2371] transition-colors leading-snug">
                                {item.batchName}
                              </h3>
                              <p className="text-[11px] text-[#4E4756] mt-0.5 truncate">
                                {item.project.name}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                {videoCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#080E12] text-[#FACC15]">
                                    <Film className="w-2.5 h-2.5" />
                                    {videoCount} Video{videoCount > 1 ? "s" : ""}
                                  </span>
                                )}
                                {staticCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#F6F3FA] text-[#4C2371] font-semibold">
                                    <ImageIcon className="w-2.5 h-2.5" />
                                    {staticCount} Estático
                                    {staticCount > 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>
                            </Link>

                            {anyGenerating && (
                              <div className="px-2.5 py-1.5 rounded-xl bg-[#080E12] text-[#FACC15] flex items-center gap-2 text-[10px] font-mono animate-pulse">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>Ilustrando Storyboards IA...</span>
                              </div>
                            )}
                            {!anyGenerating && readyCount > 0 && (
                              <div className="px-2.5 py-1 rounded-xl bg-[#00D294]/15 text-[#046C4E] text-[10px] font-bold flex items-center gap-1.5">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  {readyCount} Storyboard(s) listos
                                </span>
                              </div>
                            )}

                            {/* Team + Global To-Dos */}
                            <div className="flex items-center justify-between pt-1">
                              <TeamAssignPopover
                                assetId={item.assets[0].id}
                                assignments={uniqueAssignments}
                                allMembers={teamMembers}
                                onChanged={loadData}
                              />
                              {totalTodos > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-[#FACC15]/25 text-[#080E12]">
                                  <CheckSquare className="w-2.5 h-2.5" />
                                  {doneTodos}/{totalTodos}
                                </span>
                              )}
                            </div>

                            {/* Open Studio + Expand / Collapse Accordion Buttons */}
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/assets/${item.assets[0].id}`}
                                className="flex-1 py-2 px-3 rounded-xl bg-[#4C2371] hover:bg-[#3c1a5b] text-white text-xs font-bold text-center transition-colors"
                              >
                                Abrir ({item.assets.length})
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedBatches((prev) => ({
                                    ...prev,
                                    [item.batchId]: !prev[item.batchId],
                                  }))
                                }
                                title="Desplegar piezas aquí"
                                className="py-2 px-2.5 rounded-xl bg-[#F6F3FA] hover:bg-[#4C2371]/15 text-[#4C2371] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <span>{isExpanded ? "Ocultar" : "Lista"}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>

                            {/* Expanded Nested Pieces List (Videos + Statics together!) */}
                            {isExpanded && (
                              <div className="space-y-2 pt-2 border-t border-[#4C2371]/15">
                                {item.assets.map((sub) => (
                                  <div
                                    key={sub.id}
                                    className="p-2.5 rounded-xl bg-[#F6F3FA]/70 border border-[#4C2371]/15 space-y-1.5"
                                  >
                                    <div className="flex items-start justify-between gap-1.5">
                                      <Link
                                        href={`/assets/${sub.id}`}
                                        className="flex items-start gap-1.5 min-w-0 flex-1 group"
                                      >
                                        {sub.type === "VIDEO" ? (
                                          <Film className="w-3.5 h-3.5 text-[#4C2371] shrink-0 mt-0.5" />
                                        ) : (
                                          <ImageIcon className="w-3.5 h-3.5 text-[#046C4E] shrink-0 mt-0.5" />
                                        )}
                                        <div className="min-w-0">
                                          <div className="font-mono text-[9px] text-[#7E4CA5]">
                                            {sub.code}
                                          </div>
                                          <div className="text-xs font-bold text-[#080E12] group-hover:text-[#4C2371] line-clamp-2 leading-tight">
                                            {sub.title}
                                          </div>
                                        </div>
                                      </Link>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteAsset(sub)}
                                        title="Borrar esta pieza"
                                        className="p-1 text-[#4E4756]/50 hover:text-red-600 cursor-pointer shrink-0"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>

                                    <div className="flex items-center justify-between gap-1 pt-1">
                                      <Link
                                        href={`/assets/${sub.id}`}
                                        className="text-[10px] font-semibold text-[#4C2371] hover:underline"
                                      >
                                        Abrir Estudio →
                                      </Link>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => setDispatchAsset(sub)}
                                          className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#4C2371]/20 text-[#4C2371] hover:bg-[#4C2371] hover:text-white cursor-pointer"
                                        >
                                          Enviar
                                        </button>
                                        <Link
                                          href={`/r/${sub.magicToken}`}
                                          target="_blank"
                                          className="p-1 rounded-full bg-white border border-[#4C2371]/15 text-[#4E4756]"
                                        >
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </Link>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      }

                      // ======================================================
                      // 2. SINGLE ASSET CARD (WITH DELETE BUTTON)
                      // ======================================================
                      const asset = item.asset;
                      const latestV = asset.versions[0]?.versionNumber ?? 1;
                      const internalCount = asset.comments.filter(
                        (c) => c.visibility === "INTERNAL"
                      ).length;
                      const clientCount = asset.comments.filter(
                        (c) => c.visibility === "CLIENT"
                      ).length;
                      const totalTodos = asset.todos.length;
                      const doneTodos = asset.todos.filter(
                        (t) => t.completed
                      ).length;
                      const platformInfo =
                        PLATFORMS[asset.platform] || PLATFORMS.GENERAL;
                      const isGeneratingSb =
                        asset.storyboardStatus === "GENERATING";
                      const isReadySb = asset.storyboardStatus === "READY";

                      return (
                        <div
                          key={asset.id}
                          draggable
                          onDragStart={() =>
                            setDraggedTarget({ kind: "SINGLE", id: asset.id })
                          }
                          onDragEnd={() => {
                            setDraggedTarget(null);
                            setDragOverStage(null);
                          }}
                          className={`group bg-white rounded-[20px] p-3 border hover:shadow-md transition-all cursor-grab active:cursor-grabbing ${
                            isGeneratingSb
                              ? "border-[#FACC15] ring-2 ring-[#FACC15]/40"
                              : isReadySb
                              ? "border-[#00D294]/50 hover:border-[#4C2371]"
                              : "border-[#4C2371]/15 hover:border-[#4C2371]/45"
                          }`}
                        >
                          {/* Top Meta + Delete Button */}
                          <div className="flex items-center justify-between gap-1 mb-2">
                            <div className="flex items-center gap-1">
                              <GripVertical className="w-3.5 h-3.5 text-[#4E4756]/40 group-hover:text-[#4C2371]" />
                              <span className="font-tech text-[9px] text-[#4C2371] font-semibold">
                                {asset.code}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-[#080E12] text-white">
                                v{latestV}
                              </span>
                              <span className="font-tech text-[8px] px-1.5 py-0.5 rounded bg-[#F6F3FA] text-[#4C2371]">
                                {platformInfo.badge}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteAsset(asset);
                                }}
                                title="Eliminar card"
                                className="p-1 rounded-full text-[#4E4756]/40 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Real-Time Storyboard Status */}
                          {isGeneratingSb && (
                            <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-[#080E12] text-[#FACC15] flex items-center gap-2 text-[10px] font-mono animate-pulse">
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              <span>Ilustrando Storyboard IA...</span>
                            </div>
                          )}
                          {asset.storyboardStatus === "ERROR" && (
                            <Link
                              href="/settings"
                              className="mb-2 px-2.5 py-1.5 rounded-xl bg-red-50 border border-red-300 text-red-800 flex items-center justify-between text-[10px] font-bold"
                            >
                              <span>⚠️ Conecta Gemini API Key</span>
                              <span>Configurar →</span>
                            </Link>
                          )}
                          {isReadySb && (
                            <Link
                              href={`/assets/${asset.id}`}
                              className="mb-2 px-2.5 py-1.5 rounded-xl bg-[#00D294]/15 border border-[#00D294]/40 text-[#046C4E] flex items-center justify-between gap-1.5 text-[10px] font-bold hover:bg-[#00D294]/25 transition-colors"
                            >
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Storyboard Listo
                              </span>
                              <span className="font-mono">
                                {asset._count.storyboardFrames} esc.
                              </span>
                            </Link>
                          )}

                          {/* Visual Preview Strip */}
                          <Link
                            href={`/assets/${asset.id}`}
                            className="block relative h-24 rounded-xl overflow-hidden mb-2.5 border border-[#4C2371]/10 bg-[#080E12]"
                          >
                            {asset.type === "VIDEO" ? (
                              <div className="w-full h-full brand-surface flex flex-col items-center justify-center p-2 text-center relative">
                                <Film className="w-6 h-6 text-[#FACC15] mb-1" />
                                <span className="font-tech text-[8px] text-white/80">
                                  VIDEO · FRAME-ACCURATE
                                </span>
                                {asset._count.storyboardFrames > 0 && (
                                  <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 bg-black/60 text-[#C07EFF] text-[8px] font-mono px-1.5 py-0.5 rounded-full">
                                    <Clapperboard className="w-2.5 h-2.5" />
                                    {asset._count.storyboardFrames}
                                  </span>
                                )}
                              </div>
                            ) : asset.versions[0]?.fileUrl ? (
                              <img
                                src={asset.versions[0].fileUrl}
                                alt={asset.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full bg-[#F6F3FA] flex items-center justify-center">
                                {asset.type === "PDF" ? (
                                  <FileText className="w-6 h-6 text-[#4C2371]" />
                                ) : (
                                  <ImageIcon className="w-6 h-6 text-[#4C2371]" />
                                )}
                              </div>
                            )}
                          </Link>

                          <Link href={`/assets/${asset.id}`}>
                            <h3 className="font-display font-bold text-sm text-[#080E12] leading-snug group-hover:text-[#4C2371] transition-colors line-clamp-2">
                              {asset.title}
                            </h3>
                          </Link>
                          <p className="text-[11px] text-[#4E4756] mt-1 truncate">
                            {asset.project.clientName}
                          </p>

                          <div className="mt-2">
                            <TeamAssignPopover
                              assetId={asset.id}
                              assignments={asset.assignments || []}
                              allMembers={teamMembers}
                              onChanged={loadData}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 mt-2.5 pt-2.5 border-t border-[#4C2371]/10 text-[11px] text-[#4E4756]">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="w-3 h-3 text-[#7E4CA5]" />
                                {clientCount}
                              </span>
                              {internalCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[#4C2371] bg-[#F6F3FA] px-1.5 py-0.5 rounded-full text-[10px]">
                                  <Lock className="w-2.5 h-2.5" />
                                  {internalCount}
                                </span>
                              )}
                            </div>

                            {totalTodos > 0 && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                                  doneTodos === totalTodos
                                    ? "bg-[#00D294]/15 text-[#046C4E]"
                                    : "bg-[#FACC15]/25 text-[#080E12]"
                                }`}
                              >
                                <CheckSquare className="w-2.5 h-2.5" />
                                {doneTodos}/{totalTodos}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 mt-2.5">
                            <button
                              onClick={() => setDispatchAsset(asset)}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-full bg-[#F6F3FA] hover:bg-[#4C2371] text-[#4C2371] hover:text-white px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Enviar</span>
                            </button>
                            <Link
                              href={`/r/${asset.magicToken}`}
                              target="_blank"
                              title="Abrir Enlace Mágico Zero-Login del Cliente"
                              className="p-1.5 rounded-full border border-[#4C2371]/15 hover:border-[#4C2371] text-[#4E4756] hover:text-[#4C2371] transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}

                    {colItems.length === 0 && (
                      <div className="h-28 rounded-2xl border border-dashed border-[#4C2371]/20 flex items-center justify-center text-center p-3">
                        <span className="font-editorial text-sm text-[#4E4756]/70">
                          Arrastra una pieza aquí
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {dispatchAsset && (
        <DispatchModal
          asset={dispatchAsset}
          onClose={() => setDispatchAsset(null)}
          onDispatched={loadData}
        />
      )}

      {showWizard && (
        <CreationWizardModal
          onClose={() => setShowWizard(false)}
          onCompleted={async (info) => {
            setShowWizard(false);
            showNotice(info.message);
            await loadData();
          }}
        />
      )}
    </div>
  );
}
