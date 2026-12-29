"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  MapPin,
  Pencil,
  Square,
  Eraser,
  Download,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { DemoReelCanvas } from "@/components/DemoReelCanvas";
import {
  AnimaticFrame,
  StoryboardAnimaticPlayer,
  getAnimaticTotalDuration,
  isPlaceholderMediaUrl,
} from "@/components/review/StoryboardAnimaticPlayer";
import { formatTimecode } from "@/lib/constants";

export interface MarkupShape {
  type: "rect" | "freehand";
  color: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  points?: Array<{ x: number; y: number }>;
}

export interface ReviewComment {
  id: string;
  authorName: string;
  authorRole: string;
  visibility: string;
  source: string;
  body: string;
  audioTranscript?: string | null;
  timestampSec: number | null;
  frameNumber: number | null;
  posX: number | null;
  posY: number | null;
  drawingData: string | null;
  resolved: boolean;
  createdAt: string;
}

interface FrameAccuratePlayerProps {
  assetType: string;
  fileUrl: string;
  mediaUrls?: string[];
  storyboardFrames?: AnimaticFrame[];
  durationSec: number;
  fps?: number;
  comments: ReviewComment[];
  currentTime: number;
  onTimeChange: (t: number) => void;
  activePin: { x: number; y: number } | null;
  onPinChange: (pin: { x: number; y: number } | null) => void;
  draftShapes: MarkupShape[];
  onDraftShapesChange: (shapes: MarkupShape[]) => void;
  readOnly?: boolean;
  onExportNle?: () => void;
}

const COLORS = ["#FACC15", "#00D294", "#C07EFF", "#FF3B5C"];

export function FrameAccuratePlayer({
  assetType,
  fileUrl,
  mediaUrls = [],
  storyboardFrames = [],
  durationSec = 15,
  fps = 24,
  comments,
  currentTime,
  onTimeChange,
  activePin,
  onPinChange,
  draftShapes,
  onDraftShapesChange,
  readOnly = false,
  onExportNle,
}: FrameAccuratePlayerProps) {
  const normalizeMediaUrl = (u: string) =>
    u.startsWith("/uploads/") ? u.replace("/uploads/", "/api/uploads/") : u;

  const slides = (mediaUrls.length > 0 ? mediaUrls : [fileUrl]).map(normalizeMediaUrl);
  const [slideIdx, setSlideIdx] = useState(0);
  const activeUrl = slides[slideIdx] || normalizeMediaUrl(fileUrl);

  useEffect(() => {
    setSlideIdx(0);
  }, [fileUrl]);

  const sketchFrames = storyboardFrames.filter((f) => Boolean(f.imageUrl));
  const useStoryboardAnimatic =
    sketchFrames.length > 0 && isPlaceholderMediaUrl(activeUrl);
  const decodedActiveUrl = (() => {
    try {
      return decodeURIComponent(activeUrl);
    } catch {
      return activeUrl;
    }
  })();
  const isVideo =
    assetType === "VIDEO" ||
    /\.(mp4|mov|webm|m4v)(?:$|[?&#])/i.test(decodedActiveUrl);
  const isPlayable = isVideo || useStoryboardAnimatic;
  const isDemoVideo = activeUrl.startsWith("demo://");
  const isPdf = assetType === "PDF" || activeUrl.endsWith(".pdf");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [playing, setPlaying] = useState(useStoryboardAnimatic);
  const [duration, setDuration] = useState(
    useStoryboardAnimatic
      ? getAnimaticTotalDuration(sketchFrames)
      : durationSec || 15
  );

  useEffect(() => {
    if (useStoryboardAnimatic) {
      setDuration(getAnimaticTotalDuration(sketchFrames));
    } else {
      setDuration(durationSec || 15);
    }
  }, [useStoryboardAnimatic, sketchFrames.length, durationSec]);
  const [tool, setTool] = useState<"pin" | "freehand" | "rect">("pin");
  const [color, setColor] = useState(COLORS[0]);
  const [drawing, setDrawing] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [currentShape, setCurrentShape] = useState<MarkupShape | null>(null);

  // Sync external currentTime -> real video element
  useEffect(() => {
    if (!isVideo || isDemoVideo || useStoryboardAnimatic || !videoRef.current) return;
    if (Math.abs(videoRef.current.currentTime - currentTime) > 0.12) {
      videoRef.current.currentTime = currentTime;
    }
  }, [currentTime, isVideo, isDemoVideo, useStoryboardAnimatic]);

  // Demo video & Storyboard Animatic playback loop
  useEffect(() => {
    if (!(useStoryboardAnimatic || (isVideo && isDemoVideo)) || !playing) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      onTimeChange(currentTime + dt >= duration ? 0 : currentTime + dt);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, isVideo, isDemoVideo, useStoryboardAnimatic, currentTime, duration, onTimeChange]);

  const togglePlay = () => {
    if (!isPlayable) return;
    if (!isDemoVideo && !useStoryboardAnimatic && videoRef.current) {
      if (playing) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
    }
    setPlaying((p) => !p);
  };

  const stepFrame = (delta: number) => {
    setPlaying(false);
    if (!isDemoVideo && videoRef.current) videoRef.current.pause();
    const next = Math.max(0, Math.min(duration, currentTime + delta / fps));
    onTimeChange(next);
  };

  const getRelativeCoords = (e: React.MouseEvent) => {
    const el = stageRef.current;
    if (!el) return { x: 50, y: 50 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  };

  const handlePointerDown = (e: React.MouseEvent) => {
    if (isPdf) return;
    // Pause video automatically when annotating!
    if (playing) {
      setPlaying(false);
      if (!isDemoVideo && videoRef.current) videoRef.current.pause();
    }

    const pt = getRelativeCoords(e);
    if (tool === "pin") {
      onPinChange(pt);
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

  const handlePointerMove = (e: React.MouseEvent) => {
    if (!drawing || !startPt || !currentShape) return;
    const pt = getRelativeCoords(e);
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

  const handlePointerUp = () => {
    if (!drawing || !currentShape) return;
    setDrawing(false);
    setStartPt(null);
    onDraftShapesChange([...draftShapes, currentShape]);
    if (!activePin && startPt) {
      onPinChange(startPt);
    }
    setCurrentShape(null);
  };

  // Comments visible at current frame (for video: within ±0.8s; for image: all)
  const visibleComments = comments.filter((c) => {
    if (!isVideo) return true;
    if (c.timestampSec === null) return false;
    return Math.abs(c.timestampSec - currentTime) <= 0.9;
  });

  // Parse drawings from visible comments
  const savedShapes: MarkupShape[] = [];
  for (const c of visibleComments) {
    if (c.drawingData) {
      try {
        const parsed = JSON.parse(c.drawingData);
        if (Array.isArray(parsed)) savedShapes.push(...parsed);
      } catch {
        // ignore invalid json
      }
    }
  }

  const allShapes = [
    ...savedShapes,
    ...draftShapes,
    ...(currentShape ? [currentShape] : []),
  ];

  const frameNumber = Math.round(currentTime * fps);

  return (
    <div className="flex flex-col rounded-[28px] overflow-hidden border border-[#4C2371]/20 bg-[#080E12] shadow-lg">
      {/* Top Minimalist Markup Bar */}
      <div className="px-4 py-2.5 bg-[#0B0514] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool("pin")}
            title="Señalar punto exacto (Pin)"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
              tool === "pin"
                ? "bg-[#4C2371] text-white"
                : "text-white/70 hover:text-white hover:bg-white/10"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Pin</span>
          </button>
          <button
            type="button"
            onClick={() => setTool("freehand")}
            title="Dibujar a mano alzada sobre el fotograma"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
              tool === "freehand"
                ? "bg-[#4C2371] text-white"
                : "text-white/70 hover:text-white hover:bg-white/10"
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Dibujar</span>
          </button>
          <button
            type="button"
            onClick={() => setTool("rect")}
            title="Resaltar área con rectángulo"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
              tool === "rect"
                ? "bg-[#4C2371] text-white"
                : "text-white/70 hover:text-white hover:bg-white/10"
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            <span>Área</span>
          </button>

          <div className="h-4 w-px bg-white/15 mx-1" />

          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                  color === c ? "scale-125 ring-2 ring-white" : "opacity-75"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          {(draftShapes.length > 0 || activePin) && (
            <button
              type="button"
              onClick={() => {
                onDraftShapesChange([]);
                onPinChange(null);
              }}
              className="ml-2 inline-flex items-center gap-1 text-[11px] text-white/70 hover:text-[#FACC15] cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isVideo && (
            <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-white/10 text-[#C07EFF]">
              {formatTimecode(currentTime, fps)} · F{frameNumber}
            </span>
          )}
          {!readOnly && onExportNle && isVideo && (
            <button
              type="button"
              onClick={onExportNle}
              title="Exportar marcadores para Premiere Pro / DaVinci Resolve"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/10 hover:bg-[#00D294] hover:text-[#080E12] text-white transition-colors cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>NLE CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Media Stage + Interactive Annotation Layer */}
      <div className="relative w-full h-[460px] sm:h-[520px] flex items-center justify-center ink-surface select-none overflow-hidden p-3">
        <div
          ref={stageRef}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          className={`relative h-full max-w-full flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl ${
            isPdf ? "" : "cursor-crosshair"
          }`}
          style={{
            aspectRatio: isPlayable ? "9 / 16" : undefined,
          }}
        >
          {useStoryboardAnimatic ? (
            <StoryboardAnimaticPlayer
              frames={sketchFrames}
              currentTime={currentTime}
            />
          ) : isVideo ? (
            isDemoVideo ? (
              <DemoReelCanvas
                variant={activeUrl.includes("v1") ? "v1" : "v2"}
                currentTime={currentTime}
              />
            ) : (
              <video
                ref={videoRef}
                src={activeUrl}
                preload="auto"
                onLoadedMetadata={(e) =>
                  setDuration(e.currentTarget.duration || 15)
                }
                onTimeUpdate={(e) => onTimeChange(e.currentTarget.currentTime)}
                onEnded={() => setPlaying(false)}
                className="h-full w-full object-contain bg-black"
                playsInline
              />
            )
          ) : isPdf ? (
            <iframe
              src={activeUrl}
              className="w-[640px] max-w-full h-full bg-white rounded-xl"
              title="PDF Preview"
            />
          ) : (
            <img
              src={activeUrl}
              alt="Asset preview"
              draggable={false}
              className="max-h-full max-w-full object-contain rounded-xl"
            />
          )}

          {/* SVG Markup Overlay (Saved + Draft Drawings) */}
          {!isPdf && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {allShapes.map((shape, idx) => {
                if (shape.type === "rect" && shape.x !== undefined) {
                  return (
                    <rect
                      key={idx}
                      x={shape.x}
                      y={shape.y}
                      width={shape.w}
                      height={shape.h}
                      fill="none"
                      stroke={shape.color}
                      strokeWidth="0.9"
                      rx="1"
                    />
                  );
                }
                if (shape.type === "freehand" && shape.points?.length) {
                  const d = shape.points
                    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
                    .join(" ");
                  return (
                    <path
                      key={idx}
                      d={d}
                      fill="none"
                      stroke={shape.color}
                      strokeWidth="0.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                }
                return null;
              })}
            </svg>
          )}

          {/* Existing Comment Pins */}
          {!isPdf &&
            visibleComments.map((c, idx) =>
              c.posX !== null && c.posY !== null ? (
                <div
                  key={c.id}
                  title={`${c.authorName}: ${c.body}`}
                  style={{ left: `${c.posX}%`, top: `${c.posY}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shadow-lg border-2 border-white pointer-events-none ${
                    c.visibility === "INTERNAL"
                      ? "bg-[#4C2371] text-white"
                      : "bg-[#FACC15] text-[#080E12]"
                  }`}
                >
                  {idx + 1}
                </div>
              ) : null
            )}

          {/* Active Draft Pin */}
          {activePin && !isPdf && (
            <div
              style={{ left: `${activePin.x}%`, top: `${activePin.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#00D294] text-[#080E12] flex items-center justify-center shadow-xl border-2 border-white animate-bounce pointer-events-none"
            >
              <MapPin className="w-3.5 h-3.5" />
            </div>
          )}
        </div>
      </div>

      {/* Multi-Slide Carousel Controls (when version has > 1 image) */}
      {!isVideo && slides.length > 1 && (
        <div className="px-4 py-2.5 bg-[#0B0514] border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white text-xs font-semibold cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Anterior</span>
          </button>

          <div className="flex items-center gap-1.5">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === slideIdx ? "w-6 bg-[#FACC15]" : "w-2 bg-white/30"
                }`}
              />
            ))}
            <span className="ml-2 font-mono text-xs text-[#C07EFF]">
              Lámina {slideIdx + 1} / {slides.length}
            </span>
          </div>

          <button
            type="button"
            disabled={slideIdx === slides.length - 1}
            onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white text-xs font-semibold cursor-pointer"
          >
            <span>Siguiente</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Frame-Accurate Transport Bar (Video & Storyboard Animatic) */}
      {isPlayable && (
        <div className="px-4 py-3 bg-[#0B0514] border-t border-white/10 space-y-2.5">
          {/* Interactive Timeline with Comment Dots */}
          <div className="relative h-6 flex items-center">
            <input
              type="range"
              min={0}
              max={duration}
              step={1 / fps}
              value={currentTime}
              onChange={(e) => {
                setPlaying(false);
                onTimeChange(parseFloat(e.target.value));
              }}
              className="w-full accent-[#C07EFF] cursor-pointer h-1.5 bg-white/15 rounded-full"
            />
            {/* Comment Timestamp Pins on Scrubber */}
            {comments
              .filter((c) => c.timestampSec !== null)
              .map((c) => {
                const pct = Math.min(
                  100,
                  Math.max(0, ((c.timestampSec || 0) / duration) * 100)
                );
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      onTimeChange(c.timestampSec || 0);
                    }}
                    title={`${c.authorName} (${formatTimecode(
                      c.timestampSec || 0,
                      fps
                    )}): ${c.body}`}
                    style={{ left: `${pct}%` }}
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border border-[#080E12] cursor-pointer hover:scale-125 transition-transform ${
                      c.visibility === "INTERNAL"
                        ? "bg-[#C07EFF]"
                        : "bg-[#FACC15]"
                    }`}
                  />
                );
              })}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="w-9 h-9 rounded-full bg-[#4C2371] hover:bg-[#7E4CA5] text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                {playing ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => stepFrame(-1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-mono cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
                <span>-1f</span>
              </button>
              <button
                type="button"
                onClick={() => stepFrame(1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-mono cursor-pointer"
              >
                <span>+1f</span>
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-[11px] text-white/60 hidden sm:block">
              Haz clic o dibuja directamente sobre el fotograma para anclar tu nota
            </div>

            <div className="font-mono text-xs text-white/75">
              {formatTimecode(currentTime, fps)} / {formatTimecode(duration, fps)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
