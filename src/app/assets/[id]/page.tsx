"use client";

import React, { useEffect, useState, useCallback, use } from "react";
import Link from "next/link";
import { upload as uploadToVercelBlob } from "@vercel/blob/client";
import {
  ArrowLeft,
  Send,
  ExternalLink,
  Upload,
  Lock,
  Globe,
  CheckSquare,
  Square,
  MessageSquare,
  Columns2,
  Clapperboard,
  Smartphone,
  Mic,
  Mail,
  MessageCircle,
  CheckCircle2,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Check,
} from "lucide-react";
import { StudioNavbar } from "@/components/StudioNavbar";
import { DispatchModal } from "@/components/DispatchModal";
import {
  FrameAccuratePlayer,
  MarkupShape,
  ReviewComment,
} from "@/components/review/FrameAccuratePlayer";
import { VersionCompareView } from "@/components/review/VersionCompareView";
import {
  StoryboardView,
  StoryboardFrameItem,
} from "@/components/review/StoryboardView";
import { SocialPreviewView } from "@/components/review/SocialPreviewView";
import { CanvaImportModal } from "@/components/review/CanvaImportModal";
import {
  STAGES,
  STAGE_MAP,
  StageKey,
  formatTimecode,
  buildPremiereCsv,
} from "@/lib/constants";

interface AssetDetail {
  id: string;
  code: string;
  title: string;
  description: string;
  type: string;
  platform: string;
  stage: StageKey;
  caption: string;
  ctaText: string;
  magicToken: string;
  approveToken: string;
  googleDocUrl?: string;
  scriptReferences?: string;
  storyboardStatus?: string;
  batchId?: string | null;
  batchName?: string;
  cadence?: string;
  siblingAssets?: Array<{
    id: string;
    code: string;
    title: string;
    type: string;
    platform: string;
    stage: string;
    versions?: Array<{ fileUrl: string; thumbnailUrl: string }>;
  }>;
  project: {
    id: string;
    name: string;
    clientName: string;
    clientEmail: string;
    clientPhone: string;
  };
  versions: Array<{
    id: string;
    versionNumber: number;
    fileUrl: string;
    mediaUrlsJson?: string;
    thumbnailUrl: string;
    durationSec: number;
    fps: number;
    notes: string;
    createdAt: string;
  }>;
  comments: ReviewComment[];
  todos: Array<{
    id: string;
    title: string;
    assignee: string;
    priority: string;
    completed: boolean;
    timestampSec: number | null;
  }>;
  storyboardFrames: StoryboardFrameItem[];
}

export default function AssetStudioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [activeTab, setActiveTab] = useState<
    "review" | "compare" | "storyboard" | "social"
  >("review");
  const [selectedVersionId, setSelectedVersionId] = useState<string>("");
  const [currentTime, setCurrentTime] = useState(3.25);
  const [activePin, setActivePin] = useState<{ x: number; y: number } | null>(
    null
  );
  const [draftShapes, setDraftShapes] = useState<MarkupShape[]>([]);

  // Comment composer state
  const [commentBody, setCommentBody] = useState("");
  const [visibility, setVisibility] = useState<"CLIENT" | "INTERNAL">("INTERNAL");
  const [autoTodo, setAutoTodo] = useState(true);
  const [filterMode, setFilterMode] = useState<"ALL" | "CLIENT" | "INTERNAL">(
    "ALL"
  );
  const [submittingComment, setSubmittingComment] = useState(false);

  // Modals
  const [showDispatch, setShowDispatch] = useState(false);
  const [showCanvaImport, setShowCanvaImport] = useState(false);
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const [newTodoText, setNewTodoText] = useState("");
  const [pieceDropdownOpen, setPieceDropdownOpen] = useState(false);

  const loadAsset = useCallback(async () => {
    const res = await fetch(`/api/assets/${id}`);
    if (!res.ok) return;
    const data: AssetDetail = await res.json();
    setAsset(data);
    setSelectedVersionId((prev) => prev || data.versions[0]?.id || "");
  }, [id]);

  useEffect(() => {
    loadAsset();
  }, [loadAsset]);

  if (!asset) {
    return (
      <div className="min-h-screen flex flex-col">
        <StudioNavbar />
        <div className="flex-1 flex items-center justify-center p-12">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 rounded-full border-2 border-[#4C2371] border-t-transparent animate-spin mx-auto" />
            <p className="font-tech text-xs text-[#4E4756]">
              CARGANDO ESTUDIO DE REVISIÓN...
            </p>
          </div>
        </div>
      </div>
    );
  }

  const currentVersion =
    asset.versions.find((v) => v.id === selectedVersionId) || asset.versions[0];
  const stageConfig = STAGE_MAP[asset.stage] || STAGES[0];

  const handleStageChange = async (newStage: StageKey) => {
    setAsset((prev) => (prev ? { ...prev, stage: newStage } : prev));
    await fetch(`/api/assets/${asset.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: newStage }),
    });
  };

  const compressImageForServerless = async (file: File): Promise<File> => {
    if (!file.type.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") {
      return file;
    }
    if (file.size <= 1.2 * 1024 * 1024) return file;
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.84)
      );
      if (!blob || blob.size >= file.size) return file;
      const newName = file.name.replace(/\.[^.]+$/, ".jpg");
      return new File([blob], newName, { type: "image/jpeg" });
    } catch {
      return file;
    }
  };

  const handleUploadVersion = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setUploadingVersion(true);
    try {
      const filesArr = Array.from(fileList);
      const notes =
        filesArr.length > 1
          ? `Carrusel (${filesArr.length} láminas)`
          : `Archivo subido: ${filesArr[0].name}`;

      // 1. Check if Vercel Blob direct browser upload is enabled & detect Public vs Private store automatically!
      let blobEnabled = false;
      let blobAccess: "public" | "private" = "public";
      try {
        const capRes = await fetch("/api/uploads/blob-token", { cache: "no-store" });
        const cap = await capRes.json();
        blobEnabled = Boolean(cap?.blobEnabled);
        if (cap?.access === "private") blobAccess = "private";
      } catch {
        blobEnabled = false;
      }

      if (blobEnabled) {
        const uploadedUrls: string[] = [];
        for (let i = 0; i < filesArr.length; i++) {
          const f = filesArr[i];
          const safeName = f.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const pathname = `uploads/${Date.now()}_${i}_${safeName}`;
          let usedAccess: "public" | "private" = blobAccess;
          let result;
          try {
            result = await uploadToVercelBlob(pathname, f, {
              access: usedAccess,
              handleUploadUrl: "/api/uploads/blob-token",
              multipart: f.size > 100 * 1024 * 1024,
            });
          } catch (firstErr) {
            // If public failed (e.g. Private Blob store), retry automatically with private access!
            if (usedAccess === "public") {
              usedAccess = "private";
              result = await uploadToVercelBlob(pathname, f, {
                access: "private",
                handleUploadUrl: "/api/uploads/blob-token",
                multipart: f.size > 100 * 1024 * 1024,
              });
            } else {
              throw firstErr;
            }
          }
          const finalUrl =
            usedAccess === "private"
              ? `/api/uploads/blob?url=${encodeURIComponent(result.url)}`
              : result.url;
          uploadedUrls.push(finalUrl);
        }

        const res = await fetch(`/api/assets/${asset.id}/versions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileUrl: uploadedUrls[0],
            mediaUrls: uploadedUrls,
            mimeType: filesArr[0].type || "application/octet-stream",
            notes,
          }),
        });
        if (res.ok) {
          const created = await res.json();
          await loadAsset();
          setSelectedVersionId(created.id);
        } else {
          const err = await res.json().catch(() => ({}));
          alert(err.error || "Error registrando la nueva versión.");
        }
        return;
      }

      // 2. Fallback when Vercel Blob is not connected yet: auto-compress large images client-side so they stay under 4.5MB!
      const preparedFiles = await Promise.all(
        filesArr.map((f) => compressImageForServerless(f))
      );

      const fd = new FormData();
      preparedFiles.forEach((f) => fd.append("files", f));
      fd.append("notes", notes);

      const res = await fetch(`/api/assets/${asset.id}/versions`, {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        const created = await res.json();
        await loadAsset();
        setSelectedVersionId(created.id);
      } else if (res.status === 413) {
        alert(
          "El archivo supera el límite de 4.5 MB de Vercel sin Blob.\n\nPara subir videos y archivos pesados (hasta 500 MB) sin límite:\n1. Entra a tu proyecto en Vercel → pestaña Storage → Create Database → Blob.\n2. Conéctalo al proyecto y haz Redeploy (creará automáticamente BLOB_READ_WRITE_TOKEN)."
        );
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || `Error subiendo archivo (${res.status}).`);
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? `Error subiendo archivo: ${err.message}`
          : "Error subiendo archivo."
      );
    } finally {
      setUploadingVersion(false);
      e.target.value = "";
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setSubmittingComment(true);
    try {
      const res = await fetch(`/api/assets/${asset.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId: currentVersion?.id,
          authorName:
            visibility === "INTERNAL"
              ? "Diego (Dir. Creativo)"
              : "Equipo Cranealo",
          authorRole: "TEAM",
          visibility,
          body: commentBody.trim(),
          timestampSec: asset.type === "VIDEO" ? currentTime : null,
          posX: activePin?.x ?? null,
          posY: activePin?.y ?? null,
          drawingData: draftShapes.length > 0 ? draftShapes : null,
          autoCreateTodo: autoTodo,
        }),
      });
      if (res.ok) {
        setCommentBody("");
        setActivePin(null);
        setDraftShapes([]);
        await loadAsset();
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleToggleTodo = async (todoId: string, completed: boolean) => {
    setAsset((prev) =>
      prev
        ? {
            ...prev,
            todos: prev.todos.map((t) =>
              t.id === todoId ? { ...t, completed } : t
            ),
          }
        : prev
    );
    await fetch(`/api/todos/${todoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed }),
    });
  };

  const handleAddManualTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTodoText.trim()) return;
    await fetch(`/api/assets/${asset.id}/todos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTodoText.trim(),
        assignee: "Mateo (Editor)",
        timestampSec: asset.type === "VIDEO" ? currentTime : null,
      }),
    });
    setNewTodoText("");
    await loadAsset();
  };

  const handleExportNle = () => {
    const csv = buildPremiereCsv(asset.title, asset.comments, currentVersion?.fps || 24);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${asset.code.replace(/\s+/g, "_")}_markers_premiere.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredComments = asset.comments.filter((c) => {
    if (filterMode === "ALL") return true;
    return c.visibility === filterMode;
  });

  const doneTodosCount = asset.todos.filter((t) => t.completed).length;

  return (
    <div className="min-h-screen flex flex-col">
      <StudioNavbar />

      {/* Asset Header Bar */}
      <div className="paper-grain border-b border-[#4C2371]/15">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="p-2 rounded-full bg-white border border-[#4C2371]/15 hover:border-[#4C2371] text-[#080E12]"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-tech text-[10px] text-[#4C2371] font-semibold">
                    {asset.code} · {asset.project.name}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${stageConfig.badgeClass}`}
                  >
                    {stageConfig.label}
                  </span>
                </div>
                <h1 className="font-display font-extrabold text-xl sm:text-2xl text-[#080E12] mt-0.5">
                  {asset.title}
                </h1>
              </div>
            </div>

            {/* Right Controls: Version Selector, Upload, Stage, Dispatch */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={currentVersion?.id || ""}
                onChange={(e) => setSelectedVersionId(e.target.value)}
                className="rounded-full border border-[#4C2371]/25 bg-white px-3.5 py-2 text-xs font-mono font-semibold text-[#4C2371]"
              >
                {asset.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.versionNumber} — {v.notes.slice(0, 24)}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 rounded-full border border-[#4C2371]/25 bg-white hover:bg-[#F6F3FA] text-[#080E12] px-3.5 py-2 text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#4C2371]" />
                <span>
                  {uploadingVersion
                    ? "Subiendo..."
                    : `Subir Arte / Carrusel / Video (v${(asset.versions[0]?.versionNumber ?? 0) + 1})`}
                </span>
                <input
                  type="file"
                  multiple
                  accept="video/*,image/*,application/pdf"
                  onChange={handleUploadVersion}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowCanvaImport(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#00C4CC] to-[#7D2AE8] hover:opacity-95 text-white px-3.5 py-2 text-xs font-bold cursor-pointer shadow-xs"
              >
                <span className="font-display font-extrabold">C</span>
                <span>Importar de Canva</span>
              </button>

              <select
                value={asset.stage}
                onChange={(e) => handleStageChange(e.target.value as StageKey)}
                className="rounded-full border border-[#4C2371]/25 bg-[#F6F3FA] px-3.5 py-2 text-xs font-medium text-[#080E12]"
              >
                {STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    Etapa: {s.label}
                  </option>
                ))}
              </select>

              <Link
                href={`/r/${asset.magicToken}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#4C2371]/25 bg-white hover:bg-[#F6F3FA] text-[#4C2371] px-3.5 py-2 text-xs font-medium"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Zero-Login</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  const origin =
                    typeof window !== "undefined" ? window.location.origin : "";
                  const reviewUrl = `${origin}/r/${asset.magicToken}`;
                  const digits = (asset.project.clientPhone || "").replace(/\D/g, "");
                  const msg = `Hola ${asset.project.clientName}, te comparto el contenido listo para revisión:\n\n📌 *${asset.title}* (${asset.code} · v${currentVersion?.versionNumber ?? 1})\n\n👉 Revísalo, comenta o aprueba en 1 clic aquí (sin crear cuenta):\n${reviewUrl}`;
                  const waUrl = digits
                    ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
                    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                  window.open(waUrl, "_blank", "noopener,noreferrer");
                  if (
                    asset.stage === "PREPRODUCTION" ||
                    asset.stage === "CREATIVE_TEAM" ||
                    asset.stage === "DIRECTION"
                  ) {
                    handleStageChange("CLIENT_REVIEW");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] hover:bg-[#1fb857] text-[#080E12] px-4 py-2 text-xs font-bold cursor-pointer shadow-sm"
                title="Abre WhatsApp con el link Zero-Login del cliente listo para enviar"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Enviar por WhatsApp</span>
              </button>

              <button
                onClick={() => setShowDispatch(true)}
                className="inline-flex items-center gap-2 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-white px-4 py-2 text-xs font-semibold cursor-pointer shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Email / Envío</span>
              </button>
            </div>
          </div>

          {/* Visual Dropdown Piece Switcher + Individual Content Status Summary */}
          {asset.siblingAssets && asset.siblingAssets.length > 1 && (() => {
            const siblings = asset.siblingAssets;
            const currentIdx = siblings.findIndex((s) => s.id === asset.id);
            const prevSib = currentIdx > 0 ? siblings[currentIdx - 1] : null;
            const nextSib =
              currentIdx >= 0 && currentIdx < siblings.length - 1
                ? siblings[currentIdx + 1]
                : null;

            // Count per individual piece stage
            const stageCounts = STAGES.map((st) => ({
              ...st,
              count: siblings.filter((s) => s.stage === st.key).length,
            })).filter((st) => st.count > 0);

            const doneCount = siblings.filter(
              (s) => s.stage === "APPROVED" || s.stage === "PUBLISHED"
            ).length;
            const progressPct = Math.round((doneCount / siblings.length) * 100);

            const stageDotColor = (st: string) => {
              if (st === "APPROVED" || st === "PUBLISHED") return "bg-[#00D294] text-[#080E12]";
              if (st === "CLIENT_REVIEW") return "bg-[#FACC15] text-[#080E12]";
              if (st === "DIRECTION" || st === "CREATIVE_TEAM") return "bg-[#7E4CA5] text-white";
              return "bg-white text-[#4E4756] border border-[#4C2371]/25";
            };

            const normalizeThumb = (u?: string) =>
              u && u.startsWith("/uploads/")
                ? u.replace("/uploads/", "/api/uploads/")
                : u || "/demo/carousel-v2.svg";

            return (
              <div className="relative p-3 rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Left: Dropdown Trigger */}
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setPieceDropdownOpen((v) => !v)}
                      className="inline-flex items-center gap-3 px-3 py-1.5 rounded-xl bg-white hover:bg-[#4C2371]/5 border border-[#4C2371]/25 shadow-xs transition-all cursor-pointer max-w-full"
                    >
                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#080E12] border border-[#4C2371]/15 shrink-0 flex items-center justify-center">
                        {asset.type === "VIDEO" ? (
                          <Film className="w-4 h-4 text-[#FACC15]" />
                        ) : (
                          <img
                            src={normalizeThumb(currentVersion?.fileUrl)}
                            alt={asset.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="text-left min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-tech text-[9px] text-[#4C2371] font-bold">
                            {asset.batchName || "PARRILLA"}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full bg-[#4C2371] text-white font-mono text-[9px] font-bold">
                            {currentIdx + 1} / {siblings.length} CONTENIDOS
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#080E12] truncate max-w-[220px] sm:max-w-[320px] mt-0.5">
                          {asset.code} — {asset.title}
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#4C2371] shrink-0 transition-transform ${
                          pieceDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>

                  {/* Middle: Individual Content Status Breakdown + Progress */}
                  <div className="flex flex-wrap items-center gap-2 flex-1 justify-start lg:justify-center">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {stageCounts.map((st) => (
                        <span
                          key={st.key}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${st.badgeClass}`}
                        >
                          <span className="font-mono font-bold">{st.count}</span>
                          <span>{st.label}</span>
                        </span>
                      ))}
                    </div>
                    <div className="hidden xl:flex items-center gap-2 pl-2 border-l border-[#4C2371]/15">
                      <div className="w-20 h-2 rounded-full bg-white border border-[#4C2371]/15 overflow-hidden">
                        <div
                          className="h-full bg-[#00D294] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-bold text-[#046C4E]">
                        {doneCount}/{siblings.length} listos
                      </span>
                    </div>
                  </div>

                  {/* Right: Quick Prev / Next Piece Controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {prevSib ? (
                      <Link
                        href={`/assets/${prevSib.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#4C2371]/20 hover:border-[#4C2371] text-xs font-semibold text-[#080E12]"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Anterior</span>
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/50 border border-[#4C2371]/10 text-xs text-[#4E4756]/40">
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Anterior</span>
                      </span>
                    )}

                    {nextSib ? (
                      <Link
                        href={`/assets/${nextSib.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] text-xs font-semibold text-white"
                      >
                        <span className="hidden sm:inline">Siguiente</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/50 border border-[#4C2371]/10 text-xs text-[#4E4756]/40">
                        <span className="hidden sm:inline">Siguiente</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Visual Status Map of Every Content Inside the Card */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#4C2371]/10">
                  <span className="font-tech text-[9px] text-[#4E4756] mr-1">
                    ESTATUS POR CONTENIDO:
                  </span>
                  {siblings.map((sib, idx) => {
                    const sibStage = STAGE_MAP[sib.stage as StageKey] || STAGES[0];
                    const isCurrent = sib.id === asset.id;
                    return (
                      <Link
                        key={sib.id}
                        href={`/assets/${sib.id}`}
                        title={`${sib.code} — ${sib.title} (${sibStage.label})`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold transition-all ${
                          isCurrent
                            ? "ring-2 ring-[#4C2371] ring-offset-1 bg-[#4C2371] text-white"
                            : stageDotColor(sib.stage)
                        }`}
                      >
                        <span className="font-mono font-bold">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="max-w-[95px] truncate">{sib.code}</span>
                        <span className="opacity-75 text-[9px]">
                          · {sibStage.label.split(" ")[0]}
                        </span>
                      </Link>
                    );
                  })}
                </div>

                {/* Visual Dropdown Grid Overlay */}
                {pieceDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setPieceDropdownOpen(false)}
                    />
                    <div className="absolute left-0 top-full mt-2 z-40 w-full max-w-3xl rounded-[24px] bg-white border border-[#4C2371]/25 shadow-2xl p-3 max-h-[460px] overflow-y-auto">
                      <div className="flex items-center justify-between px-2 pb-2 mb-2 border-b border-[#4C2371]/10">
                        <span className="font-tech text-[9px] text-[#4C2371] font-bold">
                          CONTENIDOS EN ESTA PARRILLA ({siblings.length} PIEZAS · {doneCount} APROBADAS)
                        </span>
                        <span className="font-mono text-[10px] text-[#4E4756]">
                          {asset.cadence || "MIXTA"}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {siblings.map((sib, idx) => {
                          const isCurrent = sib.id === asset.id;
                          const sibStage = STAGE_MAP[sib.stage as StageKey] || STAGES[0];
                          const thumb = normalizeThumb(
                            sib.versions?.[0]?.thumbnailUrl ||
                              sib.versions?.[0]?.fileUrl
                          );
                          return (
                            <Link
                              key={sib.id}
                              href={`/assets/${sib.id}`}
                              onClick={() => setPieceDropdownOpen(false)}
                              className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-all ${
                                isCurrent
                                  ? "bg-[#4C2371]/10 border-[#4C2371] ring-1 ring-[#4C2371]/30"
                                  : "bg-[#F6F3FA]/50 border-[#4C2371]/10 hover:bg-white hover:border-[#4C2371]/40"
                              }`}
                            >
                              {/* Thumbnail Preview */}
                              <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#080E12] border border-[#4C2371]/15 shrink-0 flex items-center justify-center relative">
                                {sib.type === "VIDEO" ? (
                                  <div className="w-full h-full brand-surface flex flex-col items-center justify-center">
                                    <Film className="w-5 h-5 text-[#FACC15]" />
                                    <span className="text-[7px] font-mono text-white/80 mt-0.5">
                                      VIDEO
                                    </span>
                                  </div>
                                ) : (
                                  <img
                                    src={thumb}
                                    alt={sib.title}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                <span className="absolute top-1 left-1 px-1 rounded bg-black/75 text-white font-mono text-[8px] font-bold">
                                  #{idx + 1}
                                </span>
                              </div>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] font-bold text-[#4C2371]">
                                    {sib.code}
                                  </span>
                                  <span
                                    className={`text-[9px] font-semibold px-2 py-0.5 rounded-full border ${sibStage.badgeClass}`}
                                  >
                                    {sibStage.label}
                                  </span>
                                </div>
                                <div className="text-xs font-bold text-[#080E12] line-clamp-2 leading-snug">
                                  {sib.title}
                                </div>
                              </div>

                              {isCurrent && (
                                <div className="w-6 h-6 rounded-full bg-[#4C2371] text-white flex items-center justify-center shrink-0">
                                  <Check className="w-3.5 h-3.5" />
                                </div>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* 4-Phase Unified Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              {
                id: "review",
                label: "Revisión & Marcado",
                icon: MessageSquare,
                badge: asset.comments.length,
              },
              {
                id: "compare",
                label: "Comparar Versiones",
                icon: Columns2,
                badge: asset.versions.length,
              },
              {
                id: "storyboard",
                label: "Storyboard & Prepro IA",
                icon: Clapperboard,
                badge: asset.storyboardFrames.length,
              },
              {
                id: "social",
                label: "Preview WYSIWYG & Entrega",
                icon: Smartphone,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() =>
                    setActiveTab(
                      tab.id as "review" | "compare" | "storyboard" | "social"
                    )
                  }
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                    active
                      ? "bg-[#080E12] text-white shadow-sm"
                      : "bg-white text-[#4E4756] border border-[#4C2371]/15 hover:border-[#4C2371] hover:text-[#080E12]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                        active
                          ? "bg-[#4C2371] text-[#C07EFF]"
                          : "bg-[#F6F3FA] text-[#4C2371]"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "review" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Frame-Accurate Player & Markup Stage */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-4">
              <FrameAccuratePlayer
                assetType={asset.type}
                fileUrl={currentVersion?.fileUrl || "/demo/carousel-v2.svg"}
                storyboardFrames={asset.storyboardFrames}
                mediaUrls={(() => {
                  try {
                    const parsed = JSON.parse(currentVersion?.mediaUrlsJson || "[]");
                    return Array.isArray(parsed) ? parsed : [];
                  } catch {
                    return [];
                  }
                })()}
                durationSec={currentVersion?.durationSec || 15}
                fps={currentVersion?.fps || 24}
                comments={filteredComments}
                currentTime={currentTime}
                onTimeChange={setCurrentTime}
                activePin={activePin}
                onPinChange={setActivePin}
                draftShapes={draftShapes}
                onDraftShapesChange={setDraftShapes}
                onExportNle={handleExportNle}
              />

              {/* Actionable To-Dos Panel (Auto-converted from comments!) */}
              <div className="bg-white rounded-[24px] border border-[#4C2371]/15 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-tech text-[9px] text-[#4C2371]">
                      • CONVERSIÓN AUTOMÁTICA DE NOTAS A TAREAS
                    </span>
                    <h3 className="font-display font-bold text-lg text-[#080E12]">
                      Checklist Operativo (To-Dos)
                    </h3>
                  </div>
                  <span className="font-mono text-xs px-3 py-1 rounded-full bg-[#00D294]/15 text-[#046C4E] font-semibold">
                    {doneTodosCount}/{asset.todos.length} COMPLETADAS
                  </span>
                </div>

                <div className="space-y-2">
                  {asset.todos.map((todo) => (
                    <div
                      key={todo.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                        todo.completed
                          ? "bg-[#F6F3FA]/50 border-[#4C2371]/10 opacity-70"
                          : "bg-white border-[#4C2371]/20"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTodo(todo.id, !todo.completed)}
                        className="flex items-start gap-3 text-left flex-1 cursor-pointer"
                      >
                        {todo.completed ? (
                          <CheckSquare className="w-4 h-4 text-[#00BB7F] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[#4C2371] shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div
                            className={`text-sm font-medium ${
                              todo.completed
                                ? "line-through text-[#4E4756]"
                                : "text-[#080E12]"
                            }`}
                          >
                            {todo.title}
                          </div>
                          <div className="text-[11px] text-[#4E4756] mt-0.5">
                            Asignado a: <strong>{todo.assignee}</strong>
                          </div>
                        </div>
                      </button>

                      {todo.timestampSec !== null && asset.type === "VIDEO" && (
                        <button
                          type="button"
                          onClick={() => setCurrentTime(todo.timestampSec || 0)}
                          className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-[#080E12] text-[#FACC15] hover:bg-[#4C2371] hover:text-white cursor-pointer shrink-0"
                        >
                          {formatTimecode(todo.timestampSec)}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Add quick manual To-Do */}
                <form onSubmit={handleAddManualTodo} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newTodoText}
                    onChange={(e) => setNewTodoText(e.target.value)}
                    placeholder="Agregar tarea rápida al checklist..."
                    className="flex-1 rounded-full border border-[#4C2371]/20 bg-[#F6F3FA]/60 px-4 py-2 text-xs focus:outline-none focus:border-[#4C2371]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-full bg-[#080E12] text-white px-4 py-2 text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Right: Privacy-Layered Comment Thread (Team-Only vs Client) */}
            <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-[28px] border border-[#4C2371]/15 flex flex-col overflow-hidden shadow-sm">
              {/* Filter Tabs */}
              <div className="p-4 border-b border-[#4C2371]/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-[#080E12]">
                    Comentarios &amp; Notas
                  </h2>
                  <span className="font-tech text-[9px] text-[#7E4CA5]">
                    CAPA DE PRIVACIDAD ACTIVA
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1 bg-[#F6F3FA] p-1 rounded-full">
                  {[
                    { id: "ALL", label: `Todos (${asset.comments.length})` },
                    {
                      id: "CLIENT",
                      label: `Cliente (${
                        asset.comments.filter((c) => c.visibility === "CLIENT")
                          .length
                      })`,
                    },
                    {
                      id: "INTERNAL",
                      label: `Equipo (${
                        asset.comments.filter((c) => c.visibility === "INTERNAL")
                          .length
                      })`,
                    },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() =>
                        setFilterMode(f.id as "ALL" | "CLIENT" | "INTERNAL")
                      }
                      className={`py-1.5 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                        filterMode === f.id
                          ? "bg-[#4C2371] text-white"
                          : "text-[#4E4756] hover:text-[#080E12]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Composer */}
              <form
                onSubmit={handleAddComment}
                className={`p-4 border-b border-[#4C2371]/10 space-y-3 ${
                  visibility === "INTERNAL" ? "bg-[#F6F3FA]" : "bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-full bg-white p-0.5 border border-[#4C2371]/20">
                    <button
                      type="button"
                      onClick={() => setVisibility("INTERNAL")}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        visibility === "INTERNAL"
                          ? "bg-[#4C2371] text-white"
                          : "text-[#4E4756]"
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      <span>Solo Equipo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility("CLIENT")}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        visibility === "CLIENT"
                          ? "bg-[#00D294] text-[#080E12]"
                          : "text-[#4E4756]"
                      }`}
                    >
                      <Globe className="w-3 h-3" />
                      <span>Visible Cliente</span>
                    </button>
                  </div>

                  {asset.type === "VIDEO" && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#080E12] text-[#FACC15]">
                      @ {formatTimecode(currentTime)}
                    </span>
                  )}
                </div>

                {visibility === "INTERNAL" && (
                  <div className="text-[10px] text-[#4C2371] flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>
                      100% oculto en el Enlace Mágico Zero-Login del cliente.
                    </span>
                  </div>
                )}

                <textarea
                  rows={2}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder={
                    activePin
                      ? `Nota anclada en (${activePin.x}%, ${activePin.y}%)...`
                      : "Escribe una nota o haz clic en el lienzo para fijar coordenadas..."
                  }
                  className="w-full rounded-2xl border border-[#4C2371]/20 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#4C2371]"
                />

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[#4E4756] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoTodo}
                      onChange={(e) => setAutoTodo(e.target.checked)}
                      className="accent-[#4C2371]"
                    />
                    <span>Convertir en To-Do</span>
                  </label>

                  <button
                    type="submit"
                    disabled={submittingComment || !commentBody.trim()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#4C2371] hover:bg-[#3c1a5b] disabled:opacity-50 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>Publicar</span>
                  </button>
                </div>
              </form>

              {/* Comments Feed */}
              <div className="p-4 space-y-3 max-h-[540px] overflow-y-auto">
                {filteredComments.map((c) => {
                  const isInternal = c.visibility === "INTERNAL";
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        if (c.timestampSec !== null && asset.type === "VIDEO") {
                          setCurrentTime(c.timestampSec);
                        }
                      }}
                      className={`p-3.5 rounded-2xl border transition-all ${
                        c.timestampSec !== null ? "cursor-pointer" : ""
                      } ${
                        isInternal
                          ? "bg-[#F6F3FA] border-[#4C2371]/25"
                          : "bg-white border-[#4C2371]/15 hover:border-[#4C2371]/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display font-bold text-xs text-[#080E12]">
                            {c.authorName}
                          </span>
                          {isInternal ? (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#4C2371] text-white text-[9px] font-mono">
                              <Lock className="w-2.5 h-2.5" />
                              TEAM-ONLY
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00D294]/15 text-[#046C4E] text-[9px] font-mono">
                              {c.source === "WHATSAPP_AUDIO" && (
                                <Mic className="w-2.5 h-2.5" />
                              )}
                              {c.source === "EMAIL_REPLY" && (
                                <Mail className="w-2.5 h-2.5" />
                              )}
                              {c.source === "WHATSAPP_TEXT" && (
                                <MessageCircle className="w-2.5 h-2.5" />
                              )}
                              {c.source === "WHATSAPP_AUDIO"
                                ? "WA AUDIO"
                                : c.source === "EMAIL_REPLY"
                                ? "EMAIL"
                                : c.source === "WHATSAPP_TEXT"
                                ? "WHATSAPP"
                                : "CLIENTE"}
                            </span>
                          )}
                        </div>

                        {c.timestampSec !== null && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#080E12] text-[#FACC15]">
                            {formatTimecode(c.timestampSec)}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#080E12] leading-relaxed">
                        {c.body}
                      </p>

                      {c.resolved && (
                        <div className="mt-2 inline-flex items-center gap-1 text-[10px] text-[#046C4E] font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          Resuelto
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === "compare" && (
          <VersionCompareView
            assetType={asset.type}
            versions={asset.versions}
          />
        )}

        {activeTab === "storyboard" && (
          <StoryboardView
            assetId={asset.id}
            frames={asset.storyboardFrames}
            googleDocUrl={asset.googleDocUrl}
            scriptReferences={asset.scriptReferences}
            onRefresh={loadAsset}
          />
        )}

        {activeTab === "social" && (
          <SocialPreviewView asset={asset} onRefresh={loadAsset} />
        )}
      </main>

      {showDispatch && (
        <DispatchModal
          asset={asset}
          onClose={() => setShowDispatch(false)}
          onDispatched={loadAsset}
        />
      )}

      {showCanvaImport && (
        <CanvaImportModal
          assetId={asset.id}
          onClose={() => setShowCanvaImport(false)}
          onImported={loadAsset}
        />
      )}
    </div>
  );
}
