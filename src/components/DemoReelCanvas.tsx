"use client";

import React, { useEffect, useRef } from "react";

interface DemoReelCanvasProps {
  variant: "v1" | "v2";
  currentTime: number; // 0 to 15 seconds
  className?: string;
}

/**
 * Procedural 9:16 High-Voltage Cranealo Reel renderer for built-in demo videos.
 * Renders frame-accurate motion graphics so scrubbing, -1f/+1f, markup pins,
 * and side-by-side / diff comparisons work identically to real uploaded MP4s.
 */
export function DemoReelCanvas({
  variant,
  currentTime,
  className = "",
}: DemoReelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 540;
    const H = 960;
    const t = Math.max(0, Math.min(15, currentTime));
    const isV2 = variant === "v2";

    // Background gradient per scene
    const grad = ctx.createLinearGradient(0, 0, W, H);
    if (t < 4) {
      grad.addColorStop(0, isV2 ? "#0B0514" : "#181024");
      grad.addColorStop(1, isV2 ? "#4C2371" : "#301948");
    } else if (t < 8) {
      grad.addColorStop(0, "#080E12");
      grad.addColorStop(1, isV2 ? "#2A1245" : "#1E1A2E");
    } else if (t < 11.5) {
      grad.addColorStop(0, isV2 ? "#080E12" : "#1A2433");
      grad.addColorStop(1, isV2 ? "#064E3B" : "#4C2371");
    } else {
      grad.addColorStop(0, "#4C2371");
      grad.addColorStop(1, "#080E12");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural grid
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 45) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Dynamic ambient pulse circle
    const pulseX = W / 2 + Math.sin(t * 1.4) * 60;
    const pulseY = H * 0.42 + Math.cos(t * 1.1) * 40;
    const radial = ctx.createRadialGradient(pulseX, pulseY, 20, pulseX, pulseY, 260);
    radial.addColorStop(
      0,
      isV2 ? "rgba(192,126,255,0.34)" : "rgba(126,76,165,0.22)"
    );
    radial.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, W, H);

    // Top studio eyebrow
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = "600 13px monospace";
    ctx.fillText(
      `• CRANEALO ESTUDIO · ${isV2 ? "CORTE V2 (ALTO VOLTAJE)" : "CORTE V1 (BORRADOR)"}`,
      32,
      64
    );

    // Scene-specific visuals
    if (t < 4) {
      // Scene 1: Rotoscoped 3D word ESTRATEGIA
      const slide = Math.min(1, t / 0.8);
      ctx.save();
      ctx.translate(W / 2, 340 + (1 - slide) * 40);
      ctx.rotate(isV2 ? -0.04 : 0);
      ctx.font = "900 74px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = isV2 ? "#080E12" : "rgba(0,0,0,0.4)";
      ctx.fillText("ESTRATEGIA", 6, 8);
      ctx.fillStyle = isV2 ? "#FACC15" : "#E5E7EB";
      ctx.fillText("ESTRATEGIA", 0, 0);
      ctx.restore();

      // Stylized presenter silhouette in front (rotoscope depth illusion)
      ctx.fillStyle = "#161922";
      ctx.beginPath();
      ctx.arc(W / 2, 430, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(W / 2 - 92, 495, 184, 240, 48);
      ctx.fill();

      // Subtitle
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 26px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("¿Por qué nadie recuerda", W / 2, 650);
      ctx.fillText("tus anuncios tras 2s?", W / 2, 686);
    } else if (t < 8) {
      // Scene 2: Tactile Product Macro
      const dropY = 260 + ((t - 4) / 4) * 260;
      ctx.fillStyle = "#F6F3FA";
      ctx.beginPath();
      ctx.roundRect(44, 200, W - 88, 430, 32);
      ctx.fill();

      // Coffee bean / studio graphic
      ctx.save();
      ctx.translate(W / 2, dropY);
      ctx.rotate(t * 0.9);
      ctx.fillStyle = "#4C2371";
      ctx.beginPath();
      ctx.ellipse(0, 0, 54, 76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.quadraticCurveTo(18, 0, 0, 64);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#080E12";
      ctx.font = "800 32px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CAFÉ ORIGEN BOQUETE", W / 2, 575);
      ctx.fillStyle = "#7E4CA5";
      ctx.font = "italic 30px Georgia, serif";
      ctx.fillText("Ideas que se quedan colgadas", W / 2, 612);
    } else if (t < 11.5) {
      // Scene 3: ROI Metric Explosion
      const progress = Math.min(1, (t - 8) / 1.5);
      const roi = Math.round(120 + progress * 200);

      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath();
      ctx.roundRect(48, 250, W - 96, 320, 32);
      ctx.fill();

      ctx.fillStyle = isV2 ? "#00D294" : "#C07EFF";
      ctx.font = "600 18px monospace";
      ctx.textAlign = "center";
      ctx.fillText("IMPACTO MEDIBLE EN VENTAS", W / 2, 320);

      ctx.fillStyle = isV2 ? "#00D294" : "#FFFFFF";
      ctx.font = "900 96px system-ui, sans-serif";
      ctx.fillText(`+${roi}%`, W / 2, 435);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 28px system-ui, sans-serif";
      ctx.fillText(isV2 ? "ROAS 1.4x → 4.8x REAL" : "CRECIMIENTO EN CAMPAÑA", W / 2, 505);
    } else {
      // Scene 4: White High-Contrast Pill CTA
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 44px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("COMENTA", W / 2, 390);
      ctx.fillStyle = "#FACC15";
      ctx.font = "900 72px system-ui, sans-serif";
      ctx.fillText("ORIGEN", W / 2, 468);

      // White solid pill (moved higher in v2 for IG safe zone!)
      const pillY = isV2 ? 560 : 690;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(75, pillY, W - 150, 74, 16);
      ctx.fill();

      ctx.font = "800 26px system-ui, sans-serif";
      ctx.fillStyle = "#080E12";
      ctx.fillText("ASÍ DE ", W / 2 - 58, pillY + 46);
      ctx.fillStyle = "#9810FA";
      ctx.fillText("SENCILLO.", W / 2 + 54, pillY + 46);
    }

    // Bottom timecode burn-in
    const frame = Math.round(t * 24);
    ctx.fillStyle = "rgba(8,14,18,0.72)";
    ctx.beginPath();
    ctx.roundRect(28, H - 56, 200, 32, 16);
    ctx.fill();
    ctx.fillStyle = "#C07EFF";
    ctx.font = "600 13px monospace";
    ctx.textAlign = "left";
    ctx.fillText(
      `TC 00:${String(Math.floor(t)).padStart(2, "0")}:${String(frame % 24).padStart(
        2,
        "0"
      )} · F${frame}`,
      42,
      H - 36
    );
  }, [variant, currentTime]);

  return (
    <canvas
      ref={canvasRef}
      width={540}
      height={960}
      className={`w-full h-full object-contain ${className}`}
    />
  );
}
