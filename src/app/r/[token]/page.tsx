"use client";

import React, { useEffect, useState, useCallback, useRef, use } from "react";
import {
  CheckCircle2,
  MessageCircle,
  Layers,
  MapPin,
  Pencil,
  Square,
  Eraser,
  Play,
  Pause,
  Heart,
  Send as SendIcon,
  Bookmark,
  Music2,
  ThumbsUp,
  Share2,
  X,
  Mail,
  Sparkles,
  Check,
} from "lucide-react";
import { CranealoLogo } from "@/components/CranealoLogo";
import { DemoReelCanvas } from "@/components/DemoReelCanvas";
import { MarkupShape, ReviewComment } from "@/components/review/FrameAccuratePlayer";
import {
  AnimaticFrame,
  StoryboardAnimaticPlayer,
  getAnimaticTotalDuration,
  isPlaceholderMediaUrl,
} from "@/components/review/StoryboardAnimaticPlayer";
import { formatTimecode } from "@/lib/constants";

interface MagicAsset {
  id: string;
  code: string;
  title: string;
  description: string;
  type: string;
  platform: string;
  stage: string;
  caption: string;
  ctaText: string;
  magicToken: string;
  approveToken: string;
  project: {
    name: string;
    clientName: string;
    clientEmail?: string;
  };
  versions: Array<{
    id: string;
    versionNumber: number;
    fileUrl: string;
    mediaUrlsJson?: string;
    durationSec: number;
    fps: number;
    notes: string;
    createdAt: string;
  }>;
  storyboardFrames?: AnimaticFrame[];
  comments: ReviewComment[];
}

type SocialFormat = "IG_REELS" | "IG_FEED" | "TIKTOK" | "LINKEDIN";
type DrawTool = "none" | "pin" | "freehand" | "rect";

const MARKUP_COLORS = ["#FACC15", "#00D294", "#C07EFF", "#FF3B5C"];

const STAGE_CLIENT_MAP: Record<
  string,
  { label: string; badgeClass: string }
> = {
  PREPRODUCTION: {
    label: "Etapa: Preproducción",
    badgeClass: "bg-white/10 text-[#C07EFF] border-white/15",
  },
  CREATIVE_TEAM: {
    label: "Etapa: Equipo Creativo",
    badgeClass: "bg-white/10 text-[#C07EFF] border-white/15",
  },
  DIRECTION: {
    label: "Etapa: Dirección",
    badgeClass: "bg-white/10 text-[#FACC15] border-[#FACC15]/30",
  },
  CLIENT_REVIEW: {
    label: "Etapa: En tu Revisión",
    badgeClass: "bg-[#FACC15]/20 text-[#FACC15] border-[#FACC15]/40",
  },
  APPROVED: {
    label: "Etapa: Aprobado ✓",
    badgeClass: "bg-[#00D294]/20 text-[#00D294] border-[#00D294]/40",
  },
  PUBLISHED: {
    label: "Etapa: Publicado",
    badgeClass: "bg-[#00D294]/20 text-[#00D294] border-[#00D294]/40",
  },
};

export default function PwaSocialClientPortal({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [asset, setAsset] = useState<MagicAsset | null>(null);
  const [notFound, setNotFound] = useState(false);

  // Email-only Zero-Login Validation Gate
  const [validatedEmail, setValidatedEmail] = useState<string>("");
  const [emailInput, setEmailInput] = useState<string>("");
  const [emailError, setEmailError] = useState<string>("");

  // Social Preview & Media State
  const [format, setFormat] = useState<SocialFormat>("IG_REELS");
  const [selectedVersionId, setSelectedVersionId] = useState<string>("");
  const [slideIdx, setSlideIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(3.2);
  const [duration, setDuration] = useState(15);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Top Bar Markup Tools (Pin, Draw, Rect) -> auto-opens comment prompt!
  const [tool, setTool] = useState<DrawTool>("none");
  const [color, setColor] = useState(MARKUP_COLORS[0]);
  const [drawing, setDrawing] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [currentShape, setCurrentShape] = useState<MarkupShape | null>(null);
  const [draftShapes, setDraftShapes] = useState<MarkupShape[]>([]);
  const [activePin, setActivePin] = useState<{ x: number; y: number } | null>(null);

  // Auto-open comment prompt after drawing/pinning
  const [showAnnotationPrompt, setShowAnnotationPrompt] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);

  // Bottom Bar Sheets (Versions / Comments) & Approval
  const [activeSheet, setActiveSheet] = useState<"none" | "versions" | "comments">("none");
  const [approving, setApproving] = useState(false);
  const [justApproved, setJustApproved] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadMagic = useCallback(async () => {
    const res = await fetch(`/api/magic/${token}`, { cache: "no-store" });
    if (!res.ok) {
      setNotFound(true);
      return;
    }
    const data: MagicAsset = await res.json();
    setAsset(data);
    setSelectedVersionId((prev) => prev || data.versions[0]?.id || "");
    setDuration(data.versions[0]?.durationSec || 15);
    if (data.platform === "TIKTOK") setFormat("TIKTOK");
    else if (data.platform === "LINKEDIN") setFormat("LINKEDIN");
    else if (data.platform === "IG_FEED" || data.type !== "VIDEO") setFormat("IG_FEED");
    else setFormat("IG_REELS");
  }, [token]);

  useEffect(() => {
    loadMagic();
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem("cranealo_client_email")
        : null;
    if (saved) {
      setValidatedEmail(saved);
    }
  }, [loadMagic]);

  const activeVersion =
    asset?.versions.find((v) => v.id === selectedVersionId) || asset?.versions[0];
  const normalizeUrl = (u: string) =>
    u.startsWith("/uploads/") ? u.replace("/uploads/", "/api/uploads/") : u;
  const activeSlides: string[] = (() => {
    if (!activeVersion) return ["/demo/carousel-v2.svg"];
    try {
      const parsed = JSON.parse(activeVersion.mediaUrlsJson || "[]");
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(normalizeUrl);
      }
    } catch {
      // ignore
    }
    return [normalizeUrl(activeVersion.fileUrl)];
  })();
  const currentMediaUrl = activeSlides[slideIdx] || activeSlides[0];
  const sketchFrames = (asset?.storyboardFrames || []).filter((f) => Boolean(f.imageUrl));
  const useStoryboardAnimatic =
    sketchFrames.length > 0 && isPlaceholderMediaUrl(currentMediaUrl);
  const decodedMediaUrl = (() => {
    try {
      return decodeURIComponent(currentMediaUrl);
    } catch {
      return currentMediaUrl;
    }
  })();
  const isVideo =
    asset?.type === "VIDEO" ||
    /\.(mp4|mov|webm|m4v)(?:$|[?&#])/i.test(decodedMediaUrl);
  const isPlayable = isVideo || useStoryboardAnimatic;
  const isDemoVideo = Boolean(currentMediaUrl.startsWith("demo://"));

  useEffect(() => {
    if (useStoryboardAnimatic) {
      setDuration(getAnimaticTotalDuration(sketchFrames));
      setPlaying(true);
    }
  }, [useStoryboardAnimatic, sketchFrames.length]);

  // Demo video & Storyboard Animatic playback loop
  useEffect(() => {
    if (!(useStoryboardAnimatic || (isVideo && isDemoVideo)) || !playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setCurrentTime((t) => (t + dt >= duration ? 0 : t + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, isVideo, isDemoVideo, useStoryboardAnimatic, duration]);

  const handleValidateEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = emailInput.trim().toLowerCase();
    if (!clean || !clean.includes("@") || !clean.includes(".")) {
      setEmailError("Ingresa un correo electrónico válido para continuar.");
      return;
    }
    window.localStorage.setItem("cranealo_client_email", clean);
    setValidatedEmail(clean);
    setEmailError("");
  };

  const togglePlay = () => {
    if (!isPlayable) return;
    if (!isDemoVideo && !useStoryboardAnimatic && videoRef.current) {
      if (playing) videoRef.current.pause();
      else videoRef.current.play();
    }
    setPlaying((p) => !p);
  };

  const getRelPt = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 50, y: 50 };
    const r = el.getBoundingClientRect();
    return {
      x: Number(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)).toFixed(1)),
      y: Number(Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100)).toFixed(1)),
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (tool === "none") {
      if (isPlayable) togglePlay();
      return;
    }
    if (playing) {
      setPlaying(false);
      if (!isDemoVideo && videoRef.current) videoRef.current.pause();
    }

    const pt = getRelPt(e.clientX, e.clientY);
    if (tool === "pin") {
      setActivePin(pt);
      setShowAnnotationPrompt(true);
      return;
    }

    setDrawing(true);
    setStartPt(pt);
    if (tool === "freehand") {
      setCurrentShape({ type: "freehand", color, points: [pt] });
    } else if (tool === "rect") {
      setCurrentShape({ type: "rect", color, x: pt.x, y: pt.y, w: 0, h: 0 });
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (!drawing || !startPt || !currentShape) return;
    const pt = getRelPt(e.clientX, e.clientY);
    if (currentShape.type === "freehand") {
      setCurrentShape({
        ...currentShape,
        points: [...(currentShape.points || []), pt],
      });
    } else if (currentShape.type === "rect") {
      setCurrentShape({
        type: "rect",
        color,
        x: Math.min(startPt.x, pt.x),
        y: Math.min(startPt.y, pt.y),
        w: Math.abs(pt.x - startPt.x),
        h: Math.abs(pt.y - startPt.y),
      });
    }
  };

  const handleStagePointerUp = () => {
    if (!drawing || !currentShape) return;
    setDrawing(false);
    setDraftShapes((prev) => [...prev, currentShape]);
    if (!activePin && startPt) setActivePin(startPt);
    setCurrentShape(null);
    setStartPt(null);
    // Automatically open comment box so the client explains what they drew!
    setShowAnnotationPrompt(true);
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset || !commentText.trim()) return;
    setSendingComment(true);
    try {
      const authorLabel =
        validatedEmail.split("@")[0] || asset.project.clientName || "Cliente";
      const res = await fetch(`/api/magic/${token}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId: activeVersion?.id,
          authorName: `${authorLabel} (${validatedEmail})`,
          body: commentText.trim(),
          timestampSec: isVideo ? currentTime : null,
          posX: activePin?.x ?? null,
          posY: activePin?.y ?? null,
          drawingData: draftShapes.length > 0 ? draftShapes : null,
        }),
      });
      if (res.ok) {
        setCommentText("");
        setDraftShapes([]);
        setActivePin(null);
        setShowAnnotationPrompt(false);
        setTool("none");
        showToast("✓ Comentario y marca enviados al equipo.");
        await loadMagic();
      }
    } finally {
      setSendingComment(false);
    }
  };

  const handleApproveOneClick = async () => {
    if (!asset) return;
    setApproving(true);
    try {
      const res = await fetch(`/api/magic/${asset.approveToken}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "WEB", email: validatedEmail }),
      });
      if (res.ok) {
        setJustApproved(true);
        showToast("🎉 ¡Pieza aprobada! El equipo ya recibió tu luz verde.");
        await loadMagic();
      }
    } finally {
      setApproving(false);
    }
  };

  if (notFound) {
    return (
      <div className="min-h-screen bg-[#080E12] text-white flex items-center justify-center p-6">
        <div className="max-w-sm text-center space-y-3">
          <CranealoLogo dark />
          <h1 className="font-display font-bold text-xl">Enlace no encontrado</h1>
          <p className="text-xs text-white/70">
            Este enlace de revisión no existe o fue eliminado.
          </p>
        </div>
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="min-h-screen bg-[#080E12] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#C07EFF] border-t-transparent animate-spin" />
      </div>
    );
  }

  // =========================================================================
  // SCREEN 1: ZERO-LOGIN EMAIL VALIDATION GATE (APP-LIKE)
  // =========================================================================
  if (!validatedEmail) {
    return (
      <div className="min-h-screen bg-[#080E12] ink-surface text-white flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-[32px] bg-[#120B1F] border border-[#C07EFF]/25 p-7 shadow-2xl space-y-6">
          <div className="flex items-center justify-between">
            <CranealoLogo dark compact />
            <span className="font-tech text-[9px] px-2.5 py-1 rounded-full bg-[#4C2371] text-[#FACC15]">
              SIN CONTRASEÑA
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-tech text-[10px] text-[#C07EFF]">
                {asset.project.name} · {asset.code}
              </span>
              <span
                className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                  (STAGE_CLIENT_MAP[asset.stage] || STAGE_CLIENT_MAP.CLIENT_REVIEW)
                    .badgeClass
                }`}
              >
                {(STAGE_CLIENT_MAP[asset.stage] || STAGE_CLIENT_MAP.CLIENT_REVIEW).label}
              </span>
            </div>
            <h1 className="font-display font-extrabold text-2xl leading-tight">
              {asset.title}
            </h1>
            <p className="text-xs text-white/70 leading-relaxed">
              Valida tu correo electrónico para revisar esta pieza como se verá en redes sociales, marcar cambios o aprobar en 1 clic.
            </p>
          </div>

          <form onSubmit={handleValidateEmail} className="space-y-3.5">
            <div>
              <label className="font-tech text-[9px] text-white/60 block mb-1.5">
                TU CORREO ELECTRÓNICO
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#C07EFF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder={asset.project.clientEmail || "tu-correo@empresa.com"}
                  className="w-full rounded-2xl bg-white/10 border border-white/20 pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#00D294]"
                />
              </div>
              {emailError && (
                <p className="text-xs text-red-400 mt-1">{emailError}</p>
              )}
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#00D294] hover:bg-[#00BB7F] text-[#080E12] py-3.5 text-sm font-extrabold shadow-lg transition-all cursor-pointer"
            >
              Validar y entrar a revisar →
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 2: FULL-VIEWPORT SOCIAL MEDIA PWA APP (TOP BAR + STAGE + 3-BTN BOTTOM BAR)
  // =========================================================================
  const isApproved =
    asset.stage === "APPROVED" || asset.stage === "PUBLISHED" || justApproved;

  const visibleComments = asset.comments.filter((c) => {
    if (!isVideo) return true;
    if (c.timestampSec === null) return false;
    return Math.abs(c.timestampSec - currentTime) <= 1.0;
  });

  const savedShapes: MarkupShape[] = [];
  for (const c of visibleComments) {
    if (c.drawingData) {
      try {
        const parsed = JSON.parse(c.drawingData);
        if (Array.isArray(parsed)) savedShapes.push(...parsed);
      } catch {
        // ignore
      }
    }
  }
  const allShapes = [
    ...savedShapes,
    ...draftShapes,
    ...(currentShape ? [currentShape] : []),
  ];

  const renderMediaContent = () => {
    if (useStoryboardAnimatic) {
      return (
        <StoryboardAnimaticPlayer
          frames={sketchFrames}
          currentTime={currentTime}
        />
      );
    }
    if (isVideo && isDemoVideo) {
      return (
        <DemoReelCanvas
          variant={currentMediaUrl.includes("v1") ? "v1" : "v2"}
          currentTime={currentTime}
        />
      );
    }
    if (isVideo && activeVersion) {
      return (
        <video
          ref={videoRef}
          src={currentMediaUrl}
          preload="auto"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 15)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => setPlaying(false)}
          className="w-full h-full object-cover bg-black"
          playsInline
        />
      );
    }
    return (
      <div className="relative w-full h-full">
        <img
          src={currentMediaUrl}
          alt={asset.title}
          draggable={false}
          className="w-full h-full object-cover"
        />
        {activeSlides.length > 1 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-3 right-3 z-20 flex items-center gap-1.5 bg-black/75 backdrop-blur-xs px-2.5 py-1 rounded-full text-[11px] font-mono text-white"
          >
            <button
              type="button"
              disabled={slideIdx === 0}
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
              className="disabled:opacity-30 px-1 cursor-pointer"
            >
              ‹
            </button>
            <span>
              {slideIdx + 1}/{activeSlides.length}
            </span>
            <button
              type="button"
              disabled={slideIdx === activeSlides.length - 1}
              onClick={() =>
                setSlideIdx((i) => Math.min(activeSlides.length - 1, i + 1))
              }
              className="disabled:opacity-30 px-1 cursor-pointer"
            >
              ›
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-[#080E12] text-white flex flex-col select-none overflow-hidden">
      {/* ================================================================= */}
      {/* TOP PWA MENU: FORMATO SOCIAL + HERRAMIENTAS DE DIBUJO / MARCADO   */}
      {/* ================================================================= */}
      <header className="shrink-0 bg-[#0B0514]/95 backdrop-blur-md border-b border-white/10 px-3 py-2.5 z-30">
        <div className="max-w-xl mx-auto flex flex-col gap-2">
          {/* Row 1: Brand + Stage Pill + Social Preview Format Switcher */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-display font-extrabold text-sm tracking-tight text-white">
                cranealo
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-[#C07EFF] shrink-0">
                v{activeVersion?.versionNumber ?? 1}
              </span>
              <span
                className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border truncate ${
                  (
                    STAGE_CLIENT_MAP[isApproved ? "APPROVED" : asset.stage] ||
                    STAGE_CLIENT_MAP.CLIENT_REVIEW
                  ).badgeClass
                }`}
              >
                {
                  (
                    STAGE_CLIENT_MAP[isApproved ? "APPROVED" : asset.stage] ||
                    STAGE_CLIENT_MAP.CLIENT_REVIEW
                  ).label
                }
              </span>
            </div>

            <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-full shrink-0">
              {(
                [
                  { id: "IG_REELS", label: "Reels / TikTok" },
                  { id: "IG_FEED", label: "Feed" },
                  { id: "LINKEDIN", label: "LinkedIn" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFormat(f.id)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-all cursor-pointer ${
                    (f.id === "IG_REELS" && (format === "IG_REELS" || format === "TIKTOK")) ||
                    format === f.id
                      ? "bg-[#4C2371] text-white"
                      : "text-white/65 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: Markup Tools (Pin, Dibujar, Cuadro, Colores) */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTool(tool === "pin" ? "none" : "pin")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                  tool === "pin"
                    ? "bg-[#FACC15] text-[#080E12]"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Pin</span>
              </button>
              <button
                type="button"
                onClick={() => setTool(tool === "freehand" ? "none" : "freehand")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                  tool === "freehand"
                    ? "bg-[#FACC15] text-[#080E12]"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Dibujar</span>
              </button>
              <button
                type="button"
                onClick={() => setTool(tool === "rect" ? "none" : "rect")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                  tool === "rect"
                    ? "bg-[#FACC15] text-[#080E12]"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
                }`}
              >
                <Square className="w-3.5 h-3.5" />
                <span>Cuadro</span>
              </button>
              {(draftShapes.length > 0 || activePin) && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftShapes([]);
                    setActivePin(null);
                  }}
                  className="p-1.5 rounded-full bg-white/10 text-white/75 hover:text-[#FACC15] cursor-pointer"
                  title="Limpiar trazos"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {MARKUP_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                    color === c ? "scale-125 ring-2 ring-white" : "opacity-70"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#00D294] text-[#080E12] text-xs font-extrabold shadow-2xl flex items-center gap-1.5 whitespace-nowrap">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{toast}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* CENTER: SOCIAL MEDIA PREVIEW STAGE + INTERACTIVE MARKUP OVERLAY   */}
      {/* ================================================================= */}
      <main className="flex-1 flex items-center justify-center p-3 overflow-y-auto relative">
        {tool !== "none" && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[#FACC15] text-[#080E12] text-[10px] font-bold shadow">
            {tool === "pin"
              ? "Toca cualquier punto para comentar"
              : tool === "freehand"
              ? "Dibuja sobre la pieza y explica el cambio"
              : "Traza un cuadro sobre el área a ajustar"}
          </div>
        )}

        {/* REELS / TIKTOK VERTICAL SOCIAL FRAME */}
        {(format === "IG_REELS" || format === "TIKTOK") && (
          <div
            ref={stageRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            className={`relative h-full max-h-[640px] aspect-[9/16] rounded-[28px] overflow-hidden border border-white/15 bg-black shadow-2xl touch-none ${
              tool !== "none" ? "cursor-crosshair" : "cursor-pointer"
            }`}
          >
            {renderMediaContent()}

            {/* SVG Markup Overlay */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {allShapes.map((shape, idx) =>
                shape.type === "rect" && shape.x !== undefined ? (
                  <rect
                    key={idx}
                    x={shape.x}
                    y={shape.y}
                    width={shape.w}
                    height={shape.h}
                    fill="none"
                    stroke={shape.color}
                    strokeWidth="1.2"
                    rx="1"
                  />
                ) : shape.type === "freehand" && shape.points?.length ? (
                  <path
                    key={idx}
                    d={shape.points
                      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
                      .join(" ")}
                    fill="none"
                    stroke={shape.color}
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                ) : null
              )}
            </svg>

            {/* Saved Comment Pins */}
            {visibleComments.map((c, idx) =>
              c.posX !== null && c.posY !== null ? (
                <div
                  key={c.id}
                  style={{ left: `${c.posX}%`, top: `${c.posY}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#FACC15] text-[#080E12] text-[10px] font-extrabold flex items-center justify-center border-2 border-white shadow-lg pointer-events-none"
                >
                  {idx + 1}
                </div>
              ) : null
            )}

            {/* Social Media Right Action Bar (Look & Feel IG/TikTok) */}
            <div className="absolute right-3 bottom-24 flex flex-col items-center gap-4 text-white drop-shadow pointer-events-none">
              <div className="flex flex-col items-center">
                <Heart className="w-6 h-6" />
                <span className="text-[10px]">4.8K</span>
              </div>
              <div className="flex flex-col items-center">
                <MessageCircle className="w-6 h-6" />
                <span className="text-[10px]">{asset.comments.length}</span>
              </div>
              <div className="flex flex-col items-center">
                <SendIcon className="w-6 h-6" />
                <span className="text-[10px]">890</span>
              </div>
              <Bookmark className="w-6 h-6" />
            </div>

            {/* Play Indicator */}
            {isVideo && !playing && tool === "none" && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center border border-white/30">
                  <Play className="w-6 h-6 text-white fill-white ml-0.5" />
                </div>
              </div>
            )}

            {/* Social Media Bottom Caption Overlay */}
            <div className="absolute bottom-0 inset-x-0 p-4 pt-10 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-6 h-6 rounded-full bg-[#4C2371] border border-white flex items-center justify-center text-[10px] font-bold">
                  {asset.project.name[0]}
                </div>
                <span className="text-xs font-bold">
                  @{asset.project.name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14)}
                </span>
                <span className="text-[9px] px-2 py-0.5 rounded border border-white/40">
                  Seguir
                </span>
              </div>
              <p className="text-[11px] text-white/90 line-clamp-2 pr-10 leading-snug">
                {asset.caption || asset.title}
              </p>
              <div className="flex items-center justify-between mt-2 text-[10px] text-white/75">
                <span className="inline-flex items-center gap-1">
                  <Music2 className="w-3 h-3" />
                  {format === "TIKTOK" ? "Sonido original" : "Audio original"}
                </span>
                {isVideo && (
                  <span className="font-mono text-[#FACC15]">
                    {formatTimecode(currentTime)}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* IG FEED / LINKEDIN CARD PREVIEW */}
        {(format === "IG_FEED" || format === "LINKEDIN") && (
          <div className="w-full max-w-md rounded-[26px] bg-white text-[#080E12] overflow-hidden shadow-2xl border border-white/15">
            <div className="px-4 py-3 flex items-center justify-between border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#4C2371] text-white flex items-center justify-center text-xs font-bold">
                  {asset.project.name[0]}
                </div>
                <div>
                  <div className="text-xs font-bold">{asset.project.name}</div>
                  <div className="text-[10px] text-gray-500">
                    {format === "LINKEDIN" ? "Publicación LinkedIn · Ahora" : "Instagram Feed"}
                  </div>
                </div>
              </div>
              {isVideo && (
                <button
                  type="button"
                  onClick={togglePlay}
                  className="p-1.5 rounded-full bg-[#F6F3FA] text-[#4C2371] cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>

            {format === "LINKEDIN" && (
              <p className="px-4 py-2.5 text-xs text-[#080E12] line-clamp-3">
                {asset.caption || asset.title}
              </p>
            )}

            <div
              ref={stageRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              className={`relative bg-[#080E12] touch-none overflow-hidden ${
                format === "LINKEDIN" ? "aspect-[1.91/1]" : "aspect-[4/5] max-h-[420px] mx-auto"
              } ${tool !== "none" ? "cursor-crosshair" : "cursor-pointer"}`}
            >
              {renderMediaContent()}

              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {allShapes.map((shape, idx) =>
                  shape.type === "rect" && shape.x !== undefined ? (
                    <rect
                      key={idx}
                      x={shape.x}
                      y={shape.y}
                      width={shape.w}
                      height={shape.h}
                      fill="none"
                      stroke={shape.color}
                      strokeWidth="1.2"
                      rx="1"
                    />
                  ) : shape.type === "freehand" && shape.points?.length ? (
                    <path
                      key={idx}
                      d={shape.points
                        .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
                        .join(" ")}
                      fill="none"
                      stroke={shape.color}
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  ) : null
                )}
              </svg>
            </div>

            <div className="p-3.5 space-y-2">
              {format === "IG_FEED" ? (
                <>
                  <div className="flex items-center justify-between text-[#080E12]">
                    <div className="flex items-center gap-3">
                      <Heart className="w-5 h-5" />
                      <MessageCircle className="w-5 h-5" />
                      <SendIcon className="w-5 h-5" />
                    </div>
                    <Bookmark className="w-5 h-5" />
                  </div>
                  <p className="text-xs line-clamp-2">
                    <strong className="mr-1">{asset.project.name}</strong>
                    {asset.caption || asset.title}
                  </p>
                </>
              ) : (
                <div className="flex items-center justify-around text-xs text-gray-600">
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="w-4 h-4" /> Recomendar
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="w-4 h-4" /> Comentar
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Share2 className="w-4 h-4" /> Compartir
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ================================================================= */}
      {/* AUTO-OPEN COMMENT MODAL AFTER DRAWING / PINNING                   */}
      {/* ================================================================= */}
      {showAnnotationPrompt && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSubmitComment}
            className="w-full max-w-md rounded-[28px] bg-[#140D24] border border-[#C07EFF]/35 p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="font-tech text-[9px] text-[#FACC15]">
                  MARCA REGISTRADA {isVideo ? `@ ${formatTimecode(currentTime)}` : ""}
                </span>
                <h3 className="font-display font-bold text-base text-white">
                  ¿Qué quieres ajustar aquí?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAnnotationPrompt(false);
                  setDraftShapes([]);
                  setActivePin(null);
                }}
                className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              autoFocus
              required
              rows={3}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Ej. Cambiar este color, subir un poco el logo o corregir el texto..."
              className="w-full rounded-2xl bg-white/10 border border-white/20 p-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#00D294]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAnnotationPrompt(false);
                  setDraftShapes([]);
                  setActivePin(null);
                }}
                className="px-4 py-2 rounded-full text-xs text-white/70 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={sendingComment || !commentText.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00D294] text-[#080E12] px-5 py-2 text-xs font-extrabold cursor-pointer"
              >
                <SendIcon className="w-3.5 h-3.5" />
                <span>{sendingComment ? "Enviando..." : "Guardar nota"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* BOTTOM SHEET: VERSIONES / COMENTARIOS                             */}
      {/* ================================================================= */}
      {activeSheet !== "none" && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-end justify-center">
          <div className="w-full max-w-lg rounded-t-[30px] bg-[#140D24] border-t border-[#C07EFF]/30 p-5 pb-8 max-h-[72vh] flex flex-col space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-white">
                {activeSheet === "versions"
                  ? `Versiones (${asset.versions.length})`
                  : `Comentarios (${asset.comments.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet("none")}
                className="p-2 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeSheet === "versions" ? (
              <div className="space-y-2.5 overflow-y-auto">
                {asset.versions.map((v) => {
                  const selected = v.id === activeVersion?.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVersionId(v.id);
                        setActiveSheet("none");
                        showToast(`Viendo Versión v${v.versionNumber}`);
                      }}
                      className={`w-full text-left p-4 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer ${
                        selected
                          ? "bg-[#4C2371] border-[#C07EFF] text-white"
                          : "bg-white/5 border-white/10 text-white/80 hover:bg-white/10"
                      }`}
                    >
                      <div>
                        <div className="font-display font-bold text-sm">
                          Versión v{v.versionNumber}
                        </div>
                        <div className="text-xs text-white/70 mt-0.5">
                          {v.notes || "Sin notas de versión"}
                        </div>
                      </div>
                      {selected && <Check className="w-4 h-4 text-[#00D294]" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto space-y-2.5">
                  {asset.comments.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => {
                        if (c.timestampSec !== null && isVideo) {
                          setCurrentTime(c.timestampSec);
                          setActiveSheet("none");
                        }
                      }}
                      className="p-3.5 rounded-2xl bg-white/8 border border-white/10 space-y-1 cursor-pointer hover:bg-white/15"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">{c.authorName}</span>
                        {c.timestampSec !== null && (
                          <span className="font-mono text-[10px] text-[#FACC15]">
                            {formatTimecode(c.timestampSec)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/85 leading-relaxed">{c.body}</p>
                    </div>
                  ))}
                  {asset.comments.length === 0 && (
                    <p className="text-center text-xs text-white/50 py-6">
                      Sin comentarios aún. Usa las herramientas de arriba para señalar cualquier detalle.
                    </p>
                  )}
                </div>

                <form onSubmit={handleSubmitComment} className="flex gap-2 pt-2 border-t border-white/10">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Escribe un comentario general..."
                    className="flex-1 rounded-full bg-white/10 border border-white/20 px-4 py-2.5 text-xs text-white placeholder:text-white/40 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingComment || !commentText.trim()}
                    className="rounded-full bg-[#00D294] text-[#080E12] px-4 py-2.5 text-xs font-extrabold cursor-pointer"
                  >
                    Enviar
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BOTTOM PWA MENU: 3 BOTONES (APROBAR · VERSIONES · COMENTARIOS)    */}
      {/* ================================================================= */}
      <nav className="shrink-0 bg-[#0B0514]/95 backdrop-blur-md border-t border-white/10 px-4 py-2.5 pb-4 z-30">
        <div className="max-w-md mx-auto grid grid-cols-3 gap-2.5">
          {/* 1. APROBAR */}
          <button
            type="button"
            disabled={approving || isApproved}
            onClick={handleApproveOneClick}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl text-xs font-extrabold transition-all cursor-pointer ${
              isApproved
                ? "bg-[#00D294]/20 text-[#00D294] border border-[#00D294]/50"
                : "bg-[#00D294] hover:bg-[#00BB7F] text-[#080E12] shadow-lg"
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{isApproved ? "Aprobada" : approving ? "..." : "Aprobar"}</span>
          </button>

          {/* 2. VER VERSIONES */}
          <button
            type="button"
            onClick={() =>
              setActiveSheet(activeSheet === "versions" ? "none" : "versions")
            }
            className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
              activeSheet === "versions"
                ? "bg-[#4C2371] text-white"
                : "bg-white/10 text-white/85 hover:bg-white/15"
            }`}
          >
            <Layers className="w-5 h-5" />
            <span>Versiones ({asset.versions.length})</span>
          </button>

          {/* 3. COMENTARIOS */}
          <button
            type="button"
            onClick={() =>
              setActiveSheet(activeSheet === "comments" ? "none" : "comments")
            }
            className={`relative flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
              activeSheet === "comments"
                ? "bg-[#4C2371] text-white"
                : "bg-white/10 text-white/85 hover:bg-white/15"
            }`}
          >
            <MessageCircle className="w-5 h-5" />
            <span>Comentarios ({asset.comments.length})</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
