"use client";

import React from "react";

interface StoryboardSketchSvgProps {
  visualType: string;
  section: string;
  onScreenText?: string;
}

/**
 * Uniform Cranealo Clear-Line Editorial Storyboard Illustration System.
 * Guarantees every single video storyboard across every client shares
 * the exact same clean, easy-to-read visual language:
 * Warm Paper (#FBF9F4) + Obsidian Ink (#080E12) + Cranealo Purple (#4C2371) + Acid Yellow (#FACC15).
 */
export function StoryboardSketchSvg({
  visualType,
  section,
  onScreenText = "",
}: StoryboardSketchSvgProps) {
  const shortText = onScreenText.slice(0, 28) || section;

  return (
    <svg
      viewBox="0 0 320 200"
      className="w-full h-full block select-none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Consistent Warm Storyboard Paper + Rule-of-Thirds Guides */}
      <rect width="320" height="200" fill="#FBF9F4" />
      <line x1="106" y1="0" x2="106" y2="200" stroke="#4C2371" strokeOpacity="0.1" strokeDasharray="3 3" />
      <line x1="213" y1="0" x2="213" y2="200" stroke="#4C2371" strokeOpacity="0.1" strokeDasharray="3 3" />
      <line x1="0" y1="66" x2="320" y2="66" stroke="#4C2371" strokeOpacity="0.1" strokeDasharray="3 3" />
      <line x1="0" y1="133" x2="320" y2="133" stroke="#4C2371" strokeOpacity="0.1" strokeDasharray="3 3" />

      {/* Viewfinder corner brackets */}
      <path d="M12 24V12H24M296 12H308V24M12 176V188H24M296 188H308V176" stroke="#080E12" strokeWidth="1.5" fill="none" strokeOpacity="0.45" />

      {/* Section Tag */}
      <rect x="18" y="14" width="64" height="18" rx="9" fill={section === "HOOK" ? "#FACC15" : section === "CTA" ? "#4C2371" : "#080E12"} />
      <text
        x="50"
        y="26"
        textAnchor="middle"
        fontFamily="monospace"
        fontSize="9"
        fontWeight="700"
        fill={section === "HOOK" ? "#080E12" : "#FFFFFF"}
      >
        {section}
      </text>

      {visualType === "HOOK_TEXT" && (
        <>
          {/* Bold Hook Banner Behind Subject */}
          <rect x="44" y="42" width="232" height="36" rx="6" fill="#FACC15" stroke="#080E12" strokeWidth="2" />
          <text x="160" y="65" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="800" fill="#080E12">
            {shortText}
          </text>
          {/* Presenter Silhouette */}
          <circle cx="160" cy="108" r="20" fill="#FFFFFF" stroke="#080E12" strokeWidth="2.2" />
          <path d="M124 178 C124 142, 196 142, 196 178" fill="#4C2371" stroke="#080E12" strokeWidth="2.2" />
          {/* Zoom-in Camera Arrows */}
          <path d="M36 96 L58 104 M36 112 L58 104" stroke="#7E4CA5" strokeWidth="2" strokeLinecap="round" />
          <path d="M284 96 L262 104 M284 112 L262 104" stroke="#7E4CA5" strokeWidth="2" strokeLinecap="round" />
        </>
      )}

      {visualType === "CLOSEUP_PROCESS" && (
        <>
          {/* Surface / Wall / Equipment Frame */}
          <rect x="52" y="46" width="216" height="114" rx="10" fill="#FFFFFF" stroke="#080E12" strokeWidth="2" />
          {/* Detail texture lines */}
          <line x1="70" y1="76" x2="170" y2="76" stroke="#7E4CA5" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="70" y1="94" x2="145" y2="94" stroke="#7E4CA5" strokeWidth="2" strokeOpacity="0.5" strokeLinecap="round" />
          {/* Magnifier / Close-up Focus Circle */}
          <circle cx="206" cy="102" r="34" fill="#F6F3FA" stroke="#4C2371" strokeWidth="2.5" />
          <path d="M192 102 L202 112 L222 90" fill="none" stroke="#00D294" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Motion Arrow */}
          <path d="M72 132 Q120 118 164 132" fill="none" stroke="#080E12" strokeWidth="2" strokeDasharray="4 3" />
          <polygon points="164,132 156,127 157,136" fill="#080E12" />
          <rect x="64" y="166" width="192" height="20" rx="10" fill="#080E12" />
          <text x="160" y="179" textAnchor="middle" fontFamily="monospace" fontSize="9" fill="#FACC15">
            {shortText}
          </text>
        </>
      )}

      {visualType === "SPLIT_BEFORE_AFTER" && (
        <>
          {/* Left: ANTES */}
          <rect x="34" y="46" width="122" height="114" rx="8" fill="#E9E5EE" stroke="#080E12" strokeWidth="2" />
          <text x="95" y="68" textAnchor="middle" fontFamily="monospace" fontSize="10" fontWeight="700" fill="#4E4756">
            ANTES
          </text>
          <path d="M56 96 L88 122 M88 96 L56 122" stroke="#4E4756" strokeWidth="2" strokeOpacity="0.45" />
          <line x1="104" y1="102" x2="140" y2="102" stroke="#4E4756" strokeWidth="2" strokeOpacity="0.4" />
          <line x1="104" y1="116" x2="132" y2="116" stroke="#4E4756" strokeWidth="2" strokeOpacity="0.4" />

          {/* Right: DESPUÉS */}
          <rect x="164" y="46" width="122" height="114" rx="8" fill="#4C2371" stroke="#080E12" strokeWidth="2" />
          <text x="225" y="68" textAnchor="middle" fontFamily="monospace" fontSize="10" fontWeight="700" fill="#FACC15">
            DESPUÉS ✨
          </text>
          <rect x="184" y="84" width="82" height="54" rx="6" fill="#FFFFFF" stroke="#00D294" strokeWidth="2" />
          <path d="M210 112 L220 122 L242 98" fill="none" stroke="#00D294" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />

          {/* Center Swipe Badge */}
          <circle cx="160" cy="103" r="13" fill="#FACC15" stroke="#080E12" strokeWidth="2" />
          <text x="160" y="107" textAnchor="middle" fontFamily="system-ui" fontSize="11" fontWeight="800" fill="#080E12">
            ↔
          </text>
        </>
      )}

      {visualType === "QA_CARDS" && (
        <>
          {/* Presenter on Left */}
          <circle cx="96" cy="96" r="20" fill="#FFFFFF" stroke="#080E12" strokeWidth="2.2" />
          <path d="M62 168 C62 132, 130 132, 130 168" fill="#4C2371" stroke="#080E12" strokeWidth="2.2" />
          {/* Floating Q&A Bubble Card */}
          <rect x="142" y="52" width="144" height="72" rx="12" fill="#FFFFFF" stroke="#080E12" strokeWidth="2" />
          <circle cx="162" cy="72" r="10" fill="#FACC15" stroke="#080E12" strokeWidth="1.5" />
          <text x="162" y="76" textAnchor="middle" fontFamily="system-ui" fontSize="12" fontWeight="800" fill="#080E12">
            ?
          </text>
          <line x1="180" y1="68" x2="270" y2="68" stroke="#080E12" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="180" y1="82" x2="255" y2="82" stroke="#4E4756" strokeWidth="2" strokeLinecap="round" />
          <line x1="156" y1="104" x2="266" y2="104" stroke="#7E4CA5" strokeWidth="2" strokeLinecap="round" />
          <rect x="142" y="136" width="144" height="24" rx="12" fill="#00D294" stroke="#080E12" strokeWidth="1.5" />
          <text x="214" y="152" textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="#080E12">
            RESPUESTA DIRECTA
          </text>
        </>
      )}

      {visualType === "LIGHTING_SPACE" && (
        <>
          {/* Architectural Room Box */}
          <polygon points="48,162 48,54 272,54 272,162" fill="#FFFFFF" stroke="#080E12" strokeWidth="2" />
          <line x1="48" y1="162" x2="96" y2="132" stroke="#080E12" strokeWidth="1.5" />
          <line x1="272" y1="162" x2="224" y2="132" stroke="#080E12" strokeWidth="1.5" />
          <line x1="96" y1="132" x2="224" y2="132" stroke="#080E12" strokeWidth="1.5" />
          {/* Warm Light Cones */}
          <polygon points="116,54 84,132 148,132" fill="#FACC15" fillOpacity="0.32" />
          <polygon points="204,54 172,132 236,132" fill="#FACC15" fillOpacity="0.32" />
          <circle cx="116" cy="54" r="6" fill="#FACC15" stroke="#080E12" strokeWidth="1.5" />
          <circle cx="204" cy="54" r="6" fill="#FACC15" stroke="#080E12" strokeWidth="1.5" />
          {/* Pan Arrow */}
          <path d="M108 176 H212" stroke="#4C2371" strokeWidth="2.2" />
          <polygon points="212,176 204,171 204,181" fill="#4C2371" />
          <text x="160" y="191" textAnchor="middle" fontFamily="monospace" fontSize="8.5" fill="#4C2371">
            PANORÁMICA SUAVE DEL ESPACIO
          </text>
        </>
      )}

      {visualType === "CTA_BRAND" && (
        <>
          {/* Brand Logo Frame */}
          <rect x="82" y="48" width="156" height="58" rx="14" fill="#4C2371" stroke="#080E12" strokeWidth="2.2" />
          <text x="160" y="76" textAnchor="middle" fontFamily="system-ui" fontSize="13" fontWeight="800" fill="#FFFFFF">
            LOGO MARCA
          </text>
          <text x="160" y="93" textAnchor="middle" fontFamily="monospace" fontSize="9" fill="#C07EFF">
            CIERRE INSTITUCIONAL
          </text>
          {/* High-Contrast CTA Pill */}
          <rect x="58" y="122" width="204" height="36" rx="18" fill="#00D294" stroke="#080E12" strokeWidth="2" />
          <text x="160" y="144" textAnchor="middle" fontFamily="system-ui" fontSize="11" fontWeight="800" fill="#080E12">
            {shortText} →
          </text>
        </>
      )}

      {visualType === "PRESENTER" && (
        <>
          {/* Clean Medium Shot Presenter */}
          <circle cx="160" cy="84" r="22" fill="#FFFFFF" stroke="#080E12" strokeWidth="2.2" />
          <path d="M122 156 C122 118, 198 118, 198 156" fill="#7E4CA5" stroke="#080E12" strokeWidth="2.2" />
          {/* Lower-third Subtitle Pill */}
          <rect x="48" y="156" width="224" height="28" rx="8" fill="#080E12" />
          <text x="160" y="174" textAnchor="middle" fontFamily="system-ui" fontSize="10" fontWeight="700" fill="#FFFFFF">
            {shortText}
          </text>
        </>
      )}
    </svg>
  );
}
