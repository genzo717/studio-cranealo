"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  Music2,
  ThumbsUp,
  Share2,
  CheckCircle2,
  Rocket,
  Save,
  ShieldAlert,
  Grid3X3,
  Volume2,
  VolumeX,
  Play,
  Pause,
} from "lucide-react";
import { DemoReelCanvas } from "@/components/DemoReelCanvas";
import { ScheduleDateTimePicker } from "@/components/review/ScheduleDateTimePicker";
import {
  AnimaticFrame,
  StoryboardAnimaticPlayer,
  isPlaceholderMediaUrl,
} from "@/components/review/StoryboardAnimaticPlayer";

interface SocialPreviewViewProps {
  asset: {
    id: string;
    title: string;
    type: string;
    platform: string;
    stage: string;
    caption: string;
    ctaText: string;
    project: { name: string; clientName: string };
    versions: Array<{ versionNumber: number; fileUrl: string; mimeType?: string }>;
    storyboardFrames?: AnimaticFrame[];
  };
  onRefresh: () => Promise<void>;
}

type PreviewChannel = "VERTICAL_REEL_TIKTOK" | "IG_GRID" | "LINKEDIN";
type LinkedInFormat = "4:5" | "1:1" | "16:9" | "9:16";

export function SocialPreviewView({
  asset,
  onRefresh,
}: SocialPreviewViewProps) {
  const initialChannel: PreviewChannel =
    asset.platform === "LINKEDIN"
      ? "LINKEDIN"
      : asset.platform === "IG_FEED"
      ? "IG_GRID"
      : "VERTICAL_REEL_TIKTOK";

  const [channel, setChannel] = useState<PreviewChannel>(initialChannel);
  const [verticalChrome, setVerticalChrome] = useState<"REELS" | "TIKTOK">(
    asset.platform === "TIKTOK" ? "TIKTOK" : "REELS"
  );
  const [linkedInFormat, setLinkedInFormat] = useState<LinkedInFormat>(
    asset.type === "VIDEO" ? "9:16" : "4:5"
  );
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [caption, setCaption] = useState(asset.caption || "");
  const [ctaText, setCtaText] = useState(asset.ctaText || "");
  const [showSafeZones, setShowSafeZones] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishingMeta, setPublishingMeta] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => {
    const d = new Date(Date.now() + 86400_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T15:00`;
  });
  const [mcProviders, setMcProviders] = useState<
    Array<"instagram" | "facebook" | "linkedin" | "tiktok">
  >(["instagram", "facebook"]);
  const [mcFeedback, setMcFeedback] = useState<string>("");

  const rawFile = asset.versions[0]?.fileUrl || "/demo/carousel-v2.svg";
  const latestFile = rawFile.startsWith("/uploads/")
    ? rawFile.replace("/uploads/", "/api/uploads/")
    : rawFile;
  const sketchFrames = (asset.storyboardFrames || []).filter((f) => Boolean(f.imageUrl));
  const useStoryboardAnimatic =
    sketchFrames.length > 0 && isPlaceholderMediaUrl(latestFile);
  const isDemoVideo = latestFile.startsWith("demo://");
  const decodedLatest = (() => {
    try {
      return decodeURIComponent(latestFile);
    } catch {
      return latestFile;
    }
  })();
  const isVideo =
    asset.type === "VIDEO" ||
    Boolean(asset.versions[0]?.mimeType?.startsWith("video/")) ||
    /\.(mp4|mov|webm|m4v)(?:$|[?&#])/i.test(decodedLatest);
  const handle = "@somoscranealo";

  // Ensure real <video> autoplays reliably whenever switching channel/format or loading a new file
  useEffect(() => {
    if (!isVideo || isDemoVideo || useStoryboardAnimatic) return;
    const v = videoRef.current;
    if (!v) return;
    v.muted = isMuted;
    const p = v.play();
    if (p && typeof p.then === "function") {
      p.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  }, [latestFile, channel, linkedInFormat, isVideo, isDemoVideo, useStoryboardAnimatic, isMuted]);

  const handleSaveCopy = async () => {
    setSaving(true);
    try {
      await fetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caption, ctaText }),
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDirectPublish = async () => {
    setPublishing(true);
    setMcFeedback("");
    try {
      const res = await fetch(`/api/assets/${asset.id}/schedule-metricool`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption,
          publicationDate: `${scheduleDate}:00`,
          providers: mcProviders,
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setMcFeedback("✓ ¡Programado directamente en Metricool!");
        await onRefresh();
      } else {
        setMcFeedback(json.error || "Error programando en Metricool");
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleMetaDirectPublish = async () => {
    setPublishingMeta(true);
    setMcFeedback("");
    try {
      const res = await fetch(`/api/assets/${asset.id}/publish-meta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption,
          instagram: mcProviders.includes("instagram"),
          facebook: mcProviders.includes("facebook"),
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setMcFeedback(
          `✓ ¡Publicado directo vía Meta API Oficial!${
            json.warning ? ` (${json.warning})` : ""
          }`
        );
        await onRefresh();
      } else {
        setMcFeedback(json.error || "Error publicando vía Meta API Oficial");
      }
    } finally {
      setPublishingMeta(false);
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (v) {
      v.muted = nextMuted;
      if (!nextMuted && v.paused) {
        v.play().catch(() => {});
        setIsPlaying(true);
      }
    }
  };

  const renderVisual = (time = 12.2, interactive = true) => {
    if (useStoryboardAnimatic) {
      return (
        <StoryboardAnimaticPlayer
          frames={sketchFrames}
          autoPlay={interactive}
          interactive={interactive}
          compact={!interactive}
        />
      );
    }
    if (isVideo && isDemoVideo) {
      return (
        <DemoReelCanvas
          variant={latestFile.includes("v1") ? "v1" : "v2"}
          currentTime={time}
        />
      );
    }
    if (isVideo) {
      return (
        <div className="relative w-full h-full bg-black">
          <video
            key={`${latestFile}-${channel}-${interactive ? "main" : "thumb"}`}
            ref={interactive ? videoRef : undefined}
            src={latestFile}
            className="w-full h-full object-cover"
            muted={interactive ? isMuted : true}
            preload="auto"
            loop
            autoPlay
            playsInline
            onPlay={() => interactive && setIsPlaying(true)}
            onPause={() => interactive && setIsPlaying(false)}
            onClick={interactive ? togglePlay : undefined}
          />
          {interactive && !isPlaying && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              className="absolute inset-0 z-10 flex items-center justify-center bg-black/30 cursor-pointer"
              title="Reproducir video"
            >
              <span className="w-14 h-14 rounded-full bg-[#4C2371]/90 hover:bg-[#4C2371] text-white flex items-center justify-center shadow-xl">
                <Play className="w-6 h-6 fill-current ml-0.5" />
              </span>
            </button>
          )}
          {interactive && (
            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                }}
                title={isPlaying ? "Pausar video" : "Reproducir video"}
                className="w-8 h-8 rounded-full bg-black/75 hover:bg-[#4C2371] text-white flex items-center justify-center cursor-pointer shadow-md backdrop-blur-sm"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleMute();
                }}
                title={isMuted ? "Activar sonido" : "Silenciar"}
                className={`px-2.5 h-8 rounded-full flex items-center gap-1 text-[10px] font-bold cursor-pointer shadow-md backdrop-blur-sm ${
                  isMuted
                    ? "bg-black/80 text-[#FACC15] hover:bg-[#4C2371] hover:text-white"
                    : "bg-[#00D294] text-[#080E12]"
                }`}
              >
                {isMuted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Activar audio</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Audio ON</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      );
    }
    return (
      <img
        src={latestFile}
        alt={asset.title}
        className="w-full h-full object-cover"
      />
    );
  };

  const linkedInAspectClass: Record<LinkedInFormat, string> = {
    "4:5": "aspect-[4/5] max-w-[360px] mx-auto",
    "1:1": "aspect-square max-w-[400px] mx-auto",
    "16:9": "aspect-[16/9]",
    "9:16": "aspect-[9/16] max-w-[300px] mx-auto",
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: WYSIWYG Simulator */}
      <div className="lg:col-span-7 bg-white rounded-[28px] border border-[#4C2371]/15 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#F6F3FA] p-1 rounded-full border border-[#4C2371]/10">
            {[
              { id: "VERTICAL_REEL_TIKTOK", label: "Reels / TikTok (9:16)" },
              { id: "IG_GRID", label: "IG Feed & Grid" },
              { id: "LINKEDIN", label: "LinkedIn" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setChannel(tab.id as PreviewChannel)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  channel === tab.id
                    ? "bg-[#4C2371] text-white"
                    : "text-[#4E4756] hover:text-[#080E12]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {channel === "VERTICAL_REEL_TIKTOK" && (
            <div className="flex items-center gap-3">
              <div className="inline-flex rounded-full bg-[#F6F3FA] p-0.5 border border-[#4C2371]/15 text-[10px] font-bold">
                {(["REELS", "TIKTOK"] as const).map((ui) => (
                  <button
                    key={ui}
                    type="button"
                    onClick={() => setVerticalChrome(ui)}
                    className={`px-2.5 py-1 rounded-full cursor-pointer ${
                      verticalChrome === ui
                        ? "bg-[#080E12] text-[#FACC15]"
                        : "text-[#4E4756]"
                    }`}
                  >
                    {ui === "REELS" ? "UI Reels" : "UI TikTok"}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#4E4756] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSafeZones}
                  onChange={(e) => setShowSafeZones(e.target.checked)}
                  className="accent-[#4C2371]"
                />
                <ShieldAlert className="w-3.5 h-3.5 text-[#7E4CA5]" />
                <span>Zonas seguras</span>
              </label>
            </div>
          )}

          {channel === "LINKEDIN" && (
            <div className="flex flex-wrap items-center gap-1 bg-[#F6F3FA] p-1 rounded-full border border-[#4C2371]/15">
              {(
                [
                  { id: "4:5", label: "Vertical 4:5" },
                  { id: "1:1", label: "Cuadrado 1:1" },
                  { id: "16:9", label: "Horizontal 16:9" },
                  { id: "9:16", label: "Video 9:16" },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setLinkedInFormat(fmt.id)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold cursor-pointer ${
                    linkedInFormat === fmt.id
                      ? "bg-[#080E12] text-[#FACC15]"
                      : "text-[#4E4756] hover:text-[#080E12]"
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mockup Stage */}
        <div className="flex flex-col items-center py-2 gap-3">
          {channel === "VERTICAL_REEL_TIKTOK" && (
            <>
              <div className="relative w-[315px] aspect-[9/16] rounded-[38px] bg-[#080E12] border-[8px] border-[#080E12] shadow-2xl overflow-hidden">
                {renderVisual(12.4, true)}

                {/* Official Pixel-Accurate Safe Zone Overlay (1080x1920) */}
                {showSafeZones && (() => {
                  const isTikTok = verticalChrome === "TIKTOK";
                  // Exact percentages of 1080x1920:
                  // IG Reels (Meta): Top 14% (269px), Bottom 35% (672px), Left 6% (65px), Right rail 14% (150px)
                  // TikTok:          Top 12.5% (240px), Bottom 32% (615px), Left 6% (65px), Right rail 18.5% (200px)
                  const topPct = isTikTok ? 12.5 : 14;
                  const bottomPct = isTikTok ? 32 : 35;
                  const leftPct = 6;
                  const rightRailPct = isTikTok ? 18.5 : 14;
                  const topPx = isTikTok ? 240 : 269;
                  const bottomPx = isTikTok ? 615 : 672;
                  const rightPx = isTikTok ? 200 : 150;

                  return (
                    <div className="absolute inset-0 pointer-events-none z-10">
                      {/* Top Danger Zone */}
                      <div
                        style={{ height: `${topPct}%` }}
                        className="absolute top-0 inset-x-0 bg-red-500/20 border-b border-dashed border-red-400/90 flex items-end justify-center pb-1"
                      >
                        <span className="text-[8px] font-mono font-bold text-white bg-red-600/90 px-1.5 py-0.5 rounded shadow-xs">
                          SUPERIOR · {topPx}px ({topPct}%)
                        </span>
                      </div>

                      {/* Bottom Danger Zone */}
                      <div
                        style={{ height: `${bottomPct}%` }}
                        className="absolute bottom-0 inset-x-0 bg-red-500/20 border-t border-dashed border-red-400/90 flex items-start justify-center pt-1"
                      >
                        <span className="text-[8px] font-mono font-bold text-white bg-red-600/90 px-1.5 py-0.5 rounded shadow-xs">
                          CAPTION / UI · {bottomPx}px ({bottomPct}%)
                        </span>
                      </div>

                      {/* Left Edge Margin */}
                      <div
                        style={{
                          top: `${topPct}%`,
                          bottom: `${bottomPct}%`,
                          width: `${leftPct}%`,
                        }}
                        className="absolute left-0 bg-red-500/15 border-r border-dashed border-red-400/70"
                      />

                      {/* Right Action Icons Rail Danger Zone */}
                      <div
                        style={{
                          top: `${topPct}%`,
                          bottom: `${bottomPct}%`,
                          width: `${rightRailPct}%`,
                        }}
                        className="absolute right-0 bg-red-500/20 border-l border-dashed border-red-400/90 flex items-center justify-center"
                      >
                        <span className="-rotate-90 whitespace-nowrap text-[7.5px] font-mono font-bold text-white bg-red-600/85 px-1.5 py-0.5 rounded">
                          ICONOS · {rightPx}px
                        </span>
                      </div>

                      {/* Green Safe Area Box Outline */}
                      <div
                        style={{
                          top: `${topPct}%`,
                          bottom: `${bottomPct}%`,
                          left: `${leftPct}%`,
                          right: `${rightRailPct}%`,
                        }}
                        className="absolute border border-emerald-400/90 shadow-[inset_0_0_0_1px_rgba(0,210,148,0.25)] flex items-start justify-start p-1"
                      >
                        <span className="text-[7.5px] font-mono font-bold text-[#080E12] bg-[#00D294]/95 px-1.5 py-0.5 rounded">
                          ✓ ZONA SEGURA {isTikTok ? "TIKTOK" : "REELS"}
                        </span>
                      </div>
                    </div>
                  );
                })()}

              {/* Native Right Actions */}
              <div className="absolute right-3 bottom-24 flex flex-col items-center gap-4 text-white drop-shadow pointer-events-none">
                <div className="flex flex-col items-center">
                  <Heart className="w-6 h-6" />
                  <span className="text-[10px] font-medium mt-0.5">4.8K</span>
                </div>
                <div className="flex flex-col items-center">
                  <MessageCircle className="w-6 h-6" />
                  <span className="text-[10px] font-medium mt-0.5">142</span>
                </div>
                <div className="flex flex-col items-center">
                  <Send className="w-6 h-6" />
                  <span className="text-[10px] font-medium mt-0.5">890</span>
                </div>
                <Bookmark className="w-6 h-6" />
              </div>

              {/* Native Bottom Caption */}
              <div className="absolute bottom-0 inset-x-0 p-4 pt-10 bg-gradient-to-t from-black/90 via-black/50 to-transparent text-white pointer-events-none">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-6 h-6 rounded-full bg-[#4C2371] border border-white flex items-center justify-center text-[10px] font-bold">
                    C
                  </div>
                  <span className="text-xs font-semibold">{handle}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded border border-white/50">
                    Seguir
                  </span>
                </div>
                <p className="text-[11px] text-white/90 line-clamp-2 leading-snug pr-10">
                  {caption || "Agrega aquí tu copy para previsualizar en vivo..."}
                </p>
                <div className="flex items-center gap-1.5 mt-2 text-[10px] text-white/80">
                  <Music2 className="w-3 h-3" />
                  <span>
                    {verticalChrome === "TIKTOK"
                      ? "Sonido original — Cranealo Studio"
                      : "Audio original · @somoscranealo"}
                  </span>
                </div>
              </div>
            </div>

              {showSafeZones && (
                <div className="w-full max-w-[360px] rounded-2xl bg-[#F6F3FA] border border-[#4C2371]/15 px-3.5 py-2 text-[10px] font-mono text-[#4E4756] flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                  <span className="font-bold text-[#4C2371]">
                    {verticalChrome === "TIKTOK"
                      ? "TikTok 1080×1920:"
                      : "IG Reels 1080×1920:"}
                  </span>
                  <span>
                    Arriba {verticalChrome === "TIKTOK" ? "240px (12.5%)" : "269px (14%)"}
                  </span>
                  <span>·</span>
                  <span>
                    Abajo {verticalChrome === "TIKTOK" ? "615px (32%)" : "672px (35%)"}
                  </span>
                  <span>·</span>
                  <span>Izq 65px (6%)</span>
                  <span>·</span>
                  <span>
                    Der {verticalChrome === "TIKTOK" ? "200px (18.5%)" : "150px (14%)"}
                  </span>
                </div>
              )}
            </>
          )}

          {channel === "IG_GRID" && (
            <div className="w-full max-w-md space-y-4">
              {/* Feed Card */}
              <div className="rounded-2xl border border-[#4C2371]/15 bg-white overflow-hidden shadow-sm">
                <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-[#4C2371] text-white flex items-center justify-center text-xs font-bold">
                      C
                    </div>
                    <div>
                      <div className="text-xs font-bold">{handle}</div>
                      <div className="text-[10px] text-gray-500">
                        Ciudad de Panamá · Publicidad
                      </div>
                    </div>
                  </div>
                  <span className="text-xs text-gray-400">•••</span>
                </div>
                <div className="aspect-[4/5] bg-[#080E12] overflow-hidden">
                  {renderVisual(5.5)}
                </div>
                <div className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 text-[#080E12]">
                      <Heart className="w-5 h-5" />
                      <MessageCircle className="w-5 h-5" />
                      <Send className="w-5 h-5" />
                    </div>
                    <Bookmark className="w-5 h-5" />
                  </div>
                  <p className="text-xs text-[#080E12] leading-relaxed">
                    <span className="font-bold mr-1.5">{handle}</span>
                    {caption || "Caption de Instagram Feed..."}
                  </p>
                </div>
              </div>

              {/* 3x3 Profile Grid Preview */}
              <div className="rounded-2xl border border-[#4C2371]/15 p-3 bg-[#F6F3FA]">
                <div className="flex items-center gap-1.5 font-tech text-[9px] text-[#4C2371] mb-2">
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>VISTA PREVIA EN CUADRÍCULA (GRID 3×3)</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="aspect-square rounded-lg overflow-hidden ring-2 ring-[#4C2371] relative">
                    {renderVisual(2.5, false)}
                    <span className="absolute top-1 left-1 text-[8px] font-mono bg-[#FACC15] text-[#080E12] px-1 rounded font-bold">
                      NUEVO
                    </span>
                  </div>
                  <div className="aspect-square rounded-lg overflow-hidden opacity-85">
                    <img
                      src="/demo/carousel-v1.svg"
                      alt="grid 2"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="aspect-square rounded-lg overflow-hidden opacity-85">
                    <img
                      src="/demo/packaging-v1.svg"
                      alt="grid 3"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {channel === "LINKEDIN" && (
            <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm">
              <div className="p-4 flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#4C2371] text-white flex items-center justify-center font-display font-extrabold">
                  C
                </div>
                <div>
                  <div className="text-sm font-bold text-[#080E12]">
                    Cranealo Publicitaria
                  </div>
                  <div className="text-xs text-gray-500">
                    Estudio Creativo &amp; Growth · 12,480 seguidores · Ahora
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 text-sm text-[#080E12] whitespace-pre-line">
                {caption || "Copy ejecutivo para LinkedIn B2B..."}
              </div>
              <div className="bg-[#080E12] overflow-hidden">
                <div className={`${linkedInAspectClass[linkedInFormat]} bg-[#080E12] overflow-hidden`}>
                  {renderVisual(9.5, true)}
                </div>
              </div>
              {ctaText && (
                <div className="px-4 py-2.5 bg-[#F6F3FA] flex items-center justify-between border-t border-gray-100">
                  <span className="text-xs font-semibold text-[#080E12]">
                    {ctaText}
                  </span>
                  <span className="text-xs font-semibold text-[#4C2371] border border-[#4C2371] px-3 py-1 rounded-full">
                    Más información
                  </span>
                </div>
              )}
              <div className="px-4 py-2.5 flex items-center justify-around border-t border-gray-100 text-xs text-gray-600">
                <span className="inline-flex items-center gap-1.5">
                  <ThumbsUp className="w-4 h-4" /> Recomendar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4" /> Comentar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Share2 className="w-4 h-4" /> Compartir
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Copy Editor + Direct Publish Closure */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white rounded-[28px] border border-[#4C2371]/15 p-5 space-y-4">
          <div>
            <span className="font-tech text-[10px] text-[#4C2371]">
              • COPY &amp; LLAMADA A LA ACCIÓN EN VIVO
            </span>
            <h3 className="font-display font-bold text-lg text-[#080E12] mt-0.5">
              Validación de texto WYSIWYG
            </h3>
          </div>

          <div>
            <label className="font-tech text-[9px] text-[#4E4756] block mb-1.5">
              CAPTION / DESCRIPCIÓN DE PUBLICACIÓN
            </label>
            <textarea
              rows={5}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full rounded-2xl border border-[#4C2371]/20 bg-[#F6F3FA]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#4C2371]"
            />
          </div>

          <div>
            <label className="font-tech text-[9px] text-[#4E4756] block mb-1.5">
              CTA / BOTÓN DE ACCIÓN
            </label>
            <input
              type="text"
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              placeholder="Ej. Comenta ORIGEN →"
              className="w-full rounded-xl border border-[#4C2371]/20 bg-[#F6F3FA]/50 px-3.5 py-2 text-sm focus:outline-none focus:border-[#4C2371]"
            />
          </div>

          <button
            onClick={handleSaveCopy}
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#080E12] hover:bg-[#1e152e] text-white py-2.5 text-sm font-medium cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>
              {savedToast
                ? "✓ Copy guardado"
                : saving
                ? "Guardando..."
                : "Guardar Copy y CTA"}
            </span>
          </button>
        </div>

        {/* Direct Delivery / Publish Card */}
        <div
          className={`rounded-[28px] p-5 border ${
            asset.stage === "PUBLISHED"
              ? "bg-[#080E12] text-white border-[#00D294]/50"
              : asset.stage === "APPROVED"
              ? "bg-[#00D294]/10 border-[#00D294]"
              : "bg-white border-[#4C2371]/15"
          }`}
        >
          <span
            className={`font-tech text-[10px] block mb-1 ${
              asset.stage === "PUBLISHED"
                ? "text-[#00D294]"
                : asset.stage === "APPROVED"
                ? "text-[#046C4E]"
                : "text-[#4C2371]"
            }`}
          >
            • SALIDA FINAL SIN EXPORTACIONES INTERMEDIAS
          </span>

          {asset.stage === "PUBLISHED" ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-display font-bold text-xl">
                <CheckCircle2 className="w-6 h-6 text-[#00D294]" />
                <span>Pieza Publicada / Entregada</span>
              </div>
              <p className="text-xs text-white/75">
                Ciclo cerrado directamente desde Cranealo Studio sin descargas ni
                subidas duplicadas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <h4 className="font-display font-bold text-lg text-[#080E12]">
                {asset.stage === "APPROVED"
                  ? "¡Luz verde recibida! Lista para salir en vivo"
                  : "Pendiente de aprobación del cliente"}
              </h4>
              <p className="text-xs text-[#4E4756]">
                {asset.stage === "APPROVED"
                  ? "El cliente ya aprobó esta pieza. Puedes programarla o marcarla como publicada directamente."
                  : "Cuando el cliente apruebe desde WhatsApp, Email o el Enlace Mágico, podrás publicar directamente aquí."}
              </p>
              <div className="space-y-3 pt-1">
                <ScheduleDateTimePicker
                  value={scheduleDate}
                  onChange={setScheduleDate}
                />
                <div className="flex flex-wrap gap-1.5">
                  {(["instagram", "facebook", "linkedin", "tiktok"] as const).map((net) => {
                    const checked = mcProviders.includes(net);
                    return (
                      <button
                        key={net}
                        type="button"
                        onClick={() =>
                          setMcProviders((prev) =>
                            prev.includes(net)
                              ? prev.filter((p) => p !== net)
                              : [...prev, net]
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase cursor-pointer border ${
                          checked
                            ? "bg-[#4C2371] text-white border-[#4C2371]"
                            : "bg-white text-[#4E4756] border-[#4C2371]/20"
                        }`}
                      >
                        {net}
                      </button>
                    );
                  })}
                </div>
              </div>

              {mcFeedback && (
                <div className="text-xs p-2.5 rounded-xl bg-[#F6F3FA] border border-[#4C2371]/20 text-[#080E12]">
                  {mcFeedback}
                </div>
              )}

              <button
                onClick={handleDirectPublish}
                disabled={publishing || publishingMeta || mcProviders.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#00D294] hover:bg-[#00BB7F] disabled:opacity-40 text-[#080E12] py-3 text-sm font-bold cursor-pointer shadow-sm"
              >
                <Rocket className="w-4 h-4" />
                <span>
                  {publishing
                    ? "Programando en Metricool..."
                    : "Programar Directamente en Metricool"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleMetaDirectPublish}
                disabled={
                  publishingMeta ||
                  publishing ||
                  (!mcProviders.includes("instagram") &&
                    !mcProviders.includes("facebook"))
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#1877F2] hover:bg-[#1464cc] disabled:opacity-40 text-white py-2.5 text-xs font-bold cursor-pointer shadow-sm"
              >
                <span className="text-sm leading-none">∞</span>
                <span>
                  {publishingMeta
                    ? "Publicando vía Meta API Oficial..."
                    : "Publicar Ahora vía Meta API Oficial (IG / FB)"}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
