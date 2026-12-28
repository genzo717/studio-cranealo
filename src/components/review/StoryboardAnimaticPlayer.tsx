"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Play, Pause, ChevronLeft, ChevronRight, Clapperboard } from "lucide-react";

export interface AnimaticFrame {
  id: string;
  sceneLabel?: string;
  section?: string;
  title: string;
  imageUrl?: string;
  onScreenText?: string;
  scriptText?: string;
  durationSec?: number;
  cameraNote?: string;
}

interface StoryboardAnimaticPlayerProps {
  frames: AnimaticFrame[];
  /** Optional external playback time in seconds (synced with FrameAccuratePlayer / Zero-Login timeline) */
  currentTime?: number;
  /** Auto-advance scenes when currentTime is not externally controlled (e.g. SocialPreviewView) */
  autoPlay?: boolean;
  /** Show Play/Pause & Prev/Next buttons when self-controlled */
  interactive?: boolean;
  /** Compact mode for small thumbnails (e.g. IG Grid 3x3) */
  compact?: boolean;
}

export function isPlaceholderMediaUrl(url?: string | null): boolean {
  if (!url) return true;
  return url.startsWith("demo://") || url.startsWith("/demo/");
}

export function getAnimaticTotalDuration(frames: AnimaticFrame[]): number {
  const valid = frames.filter((f) => Boolean(f.imageUrl));
  if (valid.length === 0) return 15;
  return valid.reduce((sum, f) => sum + Math.max(2, Number(f.durationSec || 4)), 0);
}

export function StoryboardAnimaticPlayer({
  frames,
  currentTime,
  autoPlay = true,
  interactive = false,
  compact = false,
}: StoryboardAnimaticPlayerProps) {
  const sketchFrames = useMemo(
    () => frames.filter((f) => Boolean(f.imageUrl)),
    [frames]
  );

  const durations = useMemo(
    () => sketchFrames.map((f) => Math.max(2, Number(f.durationSec || 4))),
    [sketchFrames]
  );
  const totalDuration = useMemo(
    () => durations.reduce((a, b) => a + b, 0) || 12,
    [durations]
  );

  const isExternallyControlled = typeof currentTime === "number";
  const [internalTime, setInternalTime] = useState(0);
  const [internalPlaying, setInternalPlaying] = useState(autoPlay);

  useEffect(() => {
    if (isExternallyControlled || !internalPlaying || sketchFrames.length <= 1) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setInternalTime((t) => (t + dt >= totalDuration ? 0 : t + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isExternallyControlled, internalPlaying, totalDuration, sketchFrames.length]);

  if (sketchFrames.length === 0) return null;

  const effectiveTime =
    ((isExternallyControlled ? currentTime! : internalTime) % totalDuration +
      totalDuration) %
    totalDuration;

  // Determine active scene index and progress within that scene
  let acc = 0;
  let activeIdx = 0;
  let sceneProgress = 0;
  for (let i = 0; i < sketchFrames.length; i++) {
    const dur = durations[i];
    if (effectiveTime < acc + dur || i === sketchFrames.length - 1) {
      activeIdx = i;
      sceneProgress = Math.max(0, Math.min(1, (effectiveTime - acc) / dur));
      break;
    }
    acc += dur;
  }

  const activeFrame = sketchFrames[activeIdx];

  const jumpToScene = (idx: number) => {
    const clamped =
      ((idx % sketchFrames.length) + sketchFrames.length) % sketchFrames.length;
    let start = 0;
    for (let i = 0; i < clamped; i++) start += durations[i];
    setInternalTime(start);
  };

  return (
    <div className="relative w-full h-full bg-[#FBF9F4] overflow-hidden select-none">
      {/* Hand-drawn Storyboard Sketch Image */}
      <img
        key={activeFrame.id}
        src={activeFrame.imageUrl}
        alt={activeFrame.title}
        draggable={false}
        className="w-full h-full object-cover transition-opacity duration-300"
      />

      {/* Stories-style Segmented Progress Bar (1 bar per scene) */}
      {!compact && (
        <div className="absolute top-2 left-2.5 right-2.5 z-20 flex items-center gap-1 pointer-events-none">
          {sketchFrames.map((f, idx) => {
            const fillPct =
              idx < activeIdx ? 100 : idx === activeIdx ? sceneProgress * 100 : 0;
            return (
              <div
                key={f.id}
                className="flex-1 h-1 rounded-full bg-black/25 overflow-hidden backdrop-blur-xs"
              >
                <div
                  className="h-full bg-[#4C2371] transition-[width] duration-75"
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Top-Left Animatic Scene Pill */}
      {!compact && (
        <div className="absolute top-5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-none">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#080E12]/80 backdrop-blur-sm text-[9px] font-mono font-bold text-[#FACC15] shadow-xs">
            <Clapperboard className="w-2.5 h-2.5" />
            <span>
              ANIMATIC {activeIdx + 1}/{sketchFrames.length}
            </span>
          </span>
          {activeFrame.section && (
            <span className="px-2 py-0.5 rounded-full bg-[#4C2371]/85 text-[9px] font-mono font-bold text-white uppercase">
              {activeFrame.section}
            </span>
          )}
        </div>
      )}

      {/* Self-Controlled Transport Buttons (used in SocialPreviewView) */}
      {interactive && !isExternallyControlled && !compact && (
        <div className="absolute top-4 right-2.5 z-30 flex items-center gap-1">
          {sketchFrames.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                jumpToScene(activeIdx - 1);
              }}
              title="Escena anterior"
              className="w-7 h-7 rounded-full bg-black/70 hover:bg-[#4C2371] text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setInternalPlaying((p) => !p);
            }}
            title={internalPlaying ? "Pausar animatic" : "Reproducir animatic"}
            className="w-7 h-7 rounded-full bg-black/70 hover:bg-[#4C2371] text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
          >
            {internalPlaying ? (
              <Pause className="w-3 h-3 fill-current" />
            ) : (
              <Play className="w-3 h-3 fill-current ml-0.5" />
            )}
          </button>
          {sketchFrames.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                jumpToScene(activeIdx + 1);
              }}
              title="Siguiente escena"
              className="w-7 h-7 rounded-full bg-black/70 hover:bg-[#4C2371] text-white flex items-center justify-center cursor-pointer backdrop-blur-sm"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Bottom Beat Subtitle Bar (so team & client follow the script visually) */}
      {!compact && (activeFrame.onScreenText || activeFrame.scriptText || activeFrame.title) && (
        <div className="absolute inset-x-2.5 bottom-3 z-10 pointer-events-none">
          <div className="rounded-xl bg-[#080E12]/78 backdrop-blur-md px-3 py-2 text-white border border-white/10 shadow-md">
            <div className="text-[10px] font-bold text-[#FACC15] truncate">
              {activeFrame.title}
            </div>
            {(activeFrame.onScreenText || activeFrame.scriptText) && (
              <div className="text-[11px] leading-snug text-white/90 line-clamp-2 mt-0.5">
                {activeFrame.onScreenText || activeFrame.scriptText}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
