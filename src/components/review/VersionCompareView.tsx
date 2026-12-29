"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Columns2,
  SlidersHorizontal,
  Layers,
  Sparkles,
  Play,
  Pause,
  Volume2,
  VolumeX,
} from "lucide-react";
import { DemoReelCanvas } from "@/components/DemoReelCanvas";
import { formatTimecode } from "@/lib/constants";

interface VersionItem {
  id: string;
  versionNumber: number;
  fileUrl: string;
  notes: string;
  durationSec: number;
}

interface VersionCompareViewProps {
  assetType: string;
  versions: VersionItem[];
}

type CompareMode = "side-by-side" | "swipe" | "onion" | "diff";

function normalizeMediaUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("/uploads/")) return url.replace("/uploads/", "/api/uploads/");
  return url;
}

function isVideoFileUrl(url: string, assetType: string): boolean {
  if (assetType === "VIDEO") return true;
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    // ignore
  }
  return /\.(mp4|mov|webm|m4v)(?:$|[?&#])/i.test(decoded);
}

export function VersionCompareView({
  assetType,
  versions,
}: VersionCompareViewProps) {
  const sorted = [...versions].sort((a, b) => a.versionNumber - b.versionNumber);
  const [leftId, setLeftId] = useState(sorted[0]?.id || "");
  const [rightId, setRightId] = useState(
    sorted[sorted.length - 1]?.id || sorted[0]?.id || ""
  );
  const [mode, setMode] = useState<CompareMode>("side-by-side");
  const [swipePct, setSwipePct] = useState(50);
  const [opacity, setOpacity] = useState(50);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(15);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);

  const leftVideoRef = useRef<HTMLVideoElement | null>(null);
  const rightVideoRef = useRef<HTMLVideoElement | null>(null);

  const leftVer = sorted.find((v) => v.id === leftId) || sorted[0];
  const rightVer = sorted.find((v) => v.id === rightId) || sorted[sorted.length - 1];

  const leftUrl = normalizeMediaUrl(leftVer?.fileUrl || "");
  const rightUrl = normalizeMediaUrl(rightVer?.fileUrl || "");
  const leftIsDemo = leftUrl.startsWith("demo://");
  const rightIsDemo = rightUrl.startsWith("demo://");
  const hasRealVideo =
    (isVideoFileUrl(leftUrl, assetType) && !leftIsDemo) ||
    (isVideoFileUrl(rightUrl, assetType) && !rightIsDemo);
  const isVideo =
    isVideoFileUrl(leftUrl, assetType) || isVideoFileUrl(rightUrl, assetType);

  // Sync play/pause on real <video> elements
  useEffect(() => {
    const vids = [leftVideoRef.current, rightVideoRef.current].filter(
      Boolean
    ) as HTMLVideoElement[];
    if (vids.length === 0) return;

    vids.forEach((v, idx) => {
      // Only unmute the newest/right video so both don't echo
      v.muted = muted || (vids.length > 1 && idx === 0);
      if (playing) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [playing, muted, mode, leftId, rightId]);

  // Demo video RAF loop (only when neither side is a real HTML5 video)
  useEffect(() => {
    if (!isVideo || hasRealVideo || !playing) return;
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
  }, [isVideo, hasRealVideo, playing, duration]);

  const handleSeek = (nextSec: number) => {
    setCurrentTime(nextSec);
    if (leftVideoRef.current) leftVideoRef.current.currentTime = nextSec;
    if (rightVideoRef.current) rightVideoRef.current.currentTime = nextSec;
  };

  const renderMedia = (
    v: VersionItem | undefined,
    side: "left" | "right"
  ) => {
    if (!v) return null;
    const url = normalizeMediaUrl(v.fileUrl);
    const vIsVideo = isVideoFileUrl(url, assetType);

    if (vIsVideo && url.startsWith("demo://")) {
      return (
        <DemoReelCanvas
          variant={url.includes("v1") ? "v1" : "v2"}
          currentTime={currentTime}
        />
      );
    }
    if (vIsVideo) {
      return (
        <video
          ref={side === "left" ? leftVideoRef : rightVideoRef}
          src={url}
          className="w-full h-full object-contain bg-black"
          playsInline
          loop
          muted={muted || side === "left"}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration((prev) => Math.max(prev, d));
            }
          }}
          onTimeUpdate={(e) => {
            if (side === "right" || !rightVideoRef.current) {
              setCurrentTime(e.currentTarget.currentTime);
            }
          }}
          onClick={() => setPlaying((p) => !p)}
        />
      );
    }
    return (
      <img
        src={url}
        alt={`v${v.versionNumber}`}
        className="w-full h-full object-contain"
        draggable={false}
      />
    );
  };

  if (sorted.length < 2) {
    return (
      <div className="p-10 rounded-[28px] bg-white border border-[#4C2371]/15 text-center space-y-2">
        <h3 className="font-display font-bold text-xl text-[#080E12]">
          Necesitas al menos 2 versiones para comparar
        </h3>
        <p className="text-sm text-[#4E4756]">
          Sube una nueva versión (v2) arriba para activar el comparador
          sincronizado lado a lado, cortina deslizante y modo diferencia.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="p-4 rounded-[24px] bg-white border border-[#4C2371]/15 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-tech text-[9px] text-[#4E4756]">BASE (A):</span>
            <select
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="rounded-full border border-[#4C2371]/20 bg-[#F6F3FA] px-3 py-1 text-xs font-semibold text-[#4C2371]"
            >
              {sorted.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-[#4E4756] font-editorial">vs</span>

          <div className="flex items-center gap-1.5">
            <span className="font-tech text-[9px] text-[#4E4756]">NUEVA (B):</span>
            <select
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="rounded-full border border-[#00D294]/40 bg-[#00D294]/10 px-3 py-1 text-xs font-semibold text-[#046C4E]"
            >
              {sorted.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Modes */}
        <div className="flex items-center gap-1 bg-[#F6F3FA] p-1 rounded-full border border-[#4C2371]/10">
          {[
            { id: "side-by-side", label: "Lado a Lado", icon: Columns2 },
            { id: "swipe", label: "Cortina", icon: SlidersHorizontal },
            { id: "onion", label: "Superponer", icon: Layers },
            { id: "diff", label: "Modo Diferencia", icon: Sparkles },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id as CompareMode)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  mode === m.id
                    ? "bg-[#4C2371] text-white shadow-sm"
                    : "text-[#4E4756] hover:text-[#080E12]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage */}
      <div className="rounded-[28px] overflow-hidden border border-[#4C2371]/20 bg-[#080E12] p-4">
        {mode === "side-by-side" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-2">
                <span className="font-mono text-xs text-[#C07EFF]">
                  VERSIÓN {leftVer?.versionNumber} (ANTERIOR)
                </span>
                <span className="text-[11px] text-white/60 truncate max-w-[240px]">
                  {leftVer?.notes}
                </span>
              </div>
              <div className="h-[460px] rounded-2xl overflow-hidden bg-black/60 flex items-center justify-center border border-white/10">
                {renderMedia(leftVer, "left")}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-2">
                <span className="font-mono text-xs text-[#00D294]">
                  VERSIÓN {rightVer?.versionNumber} (ACTUAL)
                </span>
                <span className="text-[11px] text-white/60 truncate max-w-[240px]">
                  {rightVer?.notes}
                </span>
              </div>
              <div className="h-[460px] rounded-2xl overflow-hidden bg-black/60 flex items-center justify-center border border-[#00D294]/40">
                {renderMedia(rightVer, "right")}
              </div>
            </div>
          </div>
        )}

        {mode === "swipe" && (
          <div className="space-y-3">
            <div className="relative h-[500px] max-w-2xl mx-auto rounded-2xl overflow-hidden bg-black/70 border border-white/10">
              <div className="absolute inset-0">{renderMedia(rightVer, "right")}</div>
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - swipePct}% 0 0)` }}
              >
                {renderMedia(leftVer, "left")}
              </div>
              <div
                style={{ left: `${swipePct}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-[#FACC15] shadow-[0_0_12px_#FACC15] pointer-events-none"
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#FACC15] text-[#080E12] flex items-center justify-center font-bold text-xs shadow-lg">
                  ↔
                </div>
              </div>
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/75 text-[#C07EFF] font-mono text-[10px]">
                v{leftVer?.versionNumber}
              </span>
              <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/75 text-[#00D294] font-mono text-[10px]">
                v{rightVer?.versionNumber}
              </span>
            </div>
            <div className="max-w-md mx-auto flex items-center gap-3 text-xs text-white/70">
              <span>v{leftVer?.versionNumber}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={swipePct}
                onChange={(e) => setSwipePct(Number(e.target.value))}
                className="flex-1 accent-[#FACC15]"
              />
              <span>v{rightVer?.versionNumber}</span>
            </div>
          </div>
        )}

        {mode === "onion" && (
          <div className="space-y-3">
            <div className="relative h-[500px] max-w-2xl mx-auto rounded-2xl overflow-hidden bg-black/70 border border-white/10">
              <div className="absolute inset-0">{renderMedia(leftVer, "left")}</div>
              <div
                className="absolute inset-0 transition-opacity"
                style={{ opacity: opacity / 100 }}
              >
                {renderMedia(rightVer, "right")}
              </div>
            </div>
            <div className="max-w-md mx-auto flex items-center gap-3 text-xs text-white/70">
              <span>Opacidad v{rightVer?.versionNumber}: {opacity}%</span>
              <input
                type="range"
                min={0}
                max={100}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="flex-1 accent-[#C07EFF]"
              />
            </div>
          </div>
        )}

        {mode === "diff" && (
          <div className="space-y-3">
            <div className="text-center text-xs text-[#FACC15] font-mono">
              MODO DIFERENCIA PIXEL-A-PIXEL: LAS ÁREAS NEGRAS SON IDÉNTICAS · LAS BRILLANTES CAMBIARON
            </div>
            <div className="relative h-[500px] max-w-2xl mx-auto rounded-2xl overflow-hidden bg-black border border-[#FACC15]/40">
              <div className="absolute inset-0">{renderMedia(leftVer, "left")}</div>
              <div
                className="absolute inset-0"
                style={{ mixBlendMode: "difference" }}
              >
                {renderMedia(rightVer, "right")}
              </div>
            </div>
          </div>
        )}

        {/* Synced Video Transport + Audio Toggle */}
        {isVideo && (
          <div className="mt-4 pt-3 border-t border-white/10 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="w-9 h-9 rounded-full bg-[#4C2371] hover:bg-[#7E4CA5] text-white flex items-center justify-center cursor-pointer shrink-0"
              title={playing ? "Pausar" : "Reproducir"}
            >
              {playing ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 ${
                muted
                  ? "bg-white/10 text-white/60 hover:text-white"
                  : "bg-[#00D294] text-[#080E12]"
              }`}
              title={muted ? "Activar sonido" : "Silenciar"}
            >
              {muted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={1 / 24}
              value={Math.min(currentTime, duration)}
              onChange={(e) => handleSeek(parseFloat(e.target.value))}
              className="flex-1 accent-[#00D294]"
            />
            <span className="font-mono text-xs text-[#C07EFF] shrink-0">
              SYNC {formatTimecode(currentTime)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
