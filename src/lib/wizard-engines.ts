export interface ParsedVideoScript {
  number: number;
  title: string;
  hook: string;
  body: string;
  cta: string;
  references: string;
}

export interface GridRow {
  n: number;
  fecha: string;
  dia: string;
  pilar: string;
  formato: string;
  canales: string;
  tema: string;
  copy: string;
  hashtags: string;
  cta: string;
  estado: string;
}

export interface EphemerisItem {
  fecha: string;
  evento: string;
  tipo: string;
  alcance: string;
  idea: string;
}

export const EPHEMERIS_CATALOG: Record<string, EphemerisItem[]> = {
  "Diciembre 2026": [
    { fecha: "2026-12-01", evento: "Día Mundial del Sida", tipo: "Efeméride Salud", alcance: "Internacional", idea: "Prevención, acceso y diagnóstico oportuno" },
    { fecha: "2026-12-03", evento: "Día Int. de las Personas con Discapacidad", tipo: "Efeméride ONU", alcance: "Internacional", idea: "Carrusel de accesibilidad e inclusión" },
    { fecha: "2026-12-05", evento: "Día Internacional de los Voluntarios", tipo: "Efeméride", alcance: "Internacional", idea: "Story interactiva de agradecimiento" },
    { fecha: "2026-12-08", evento: "Día de las Madres (Panamá)", tipo: "Feriado Nacional", alcance: "Panamá", idea: "Campaña emocional principal + secuencia de historias" },
    { fecha: "2026-12-12", evento: "Día de la Cobertura Sanitaria Universal", tipo: "Efeméride Salud", alcance: "Internacional", idea: "Tecnología que acerca soluciones al usuario" },
    { fecha: "2026-12-20", evento: "Día de Duelo Nacional (Panamá)", tipo: "Fecha Nacional", alcance: "Panamá", idea: "Mensaje institucional sobrio sin elementos festivos" },
    { fecha: "2026-12-24", evento: "Nochebuena", tipo: "Festiva", alcance: "Regional", idea: "Saludo cercano de marca y horarios" },
    { fecha: "2026-12-25", evento: "Navidad", tipo: "Feriado Nacional", alcance: "Regional", idea: "Reel con mensaje humano del equipo" },
    { fecha: "2026-12-31", evento: "Fin de Año / Cuenta Regresiva", tipo: "Festiva", alcance: "Regional", idea: "Recap de hitos del año + cuenta regresiva" },
  ],
  "Enero 2027": [
    { fecha: "2027-01-01", evento: "Año Nuevo", tipo: "Feriado Nacional", alcance: "Regional", idea: "Propósitos y visión de marca 2027" },
    { fecha: "2027-01-09", evento: "Día de los Mártires (Panamá)", tipo: "Fecha Nacional", alcance: "Panamá", idea: "Mensaje institucional sobrio de respeto" },
    { fecha: "2027-01-15", evento: "Arranque de Metas Q1", tipo: "Comercial", alcance: "Regional", idea: "Carrusel checklist de planificación Q1" },
    { fecha: "2027-01-24", evento: "Día Internacional de la Educación", tipo: "Efeméride ONU", alcance: "Internacional", idea: "Tip educativo / tutorial de alto valor" },
    { fecha: "2027-01-28", evento: "Día de la Protección de Datos", tipo: "Efeméride Tech", alcance: "Internacional", idea: "Post de confianza y seguridad para clientes" },
  ],
  "Febrero 2027": [
    { fecha: "2027-02-04", evento: "Día Mundial contra el Cáncer", tipo: "Efeméride Salud", alcance: "Internacional", idea: "Prevención y tecnología de diagnóstico" },
    { fecha: "2027-02-14", evento: "Día del Amor y la Amistad", tipo: "Comercial", alcance: "Regional", idea: "Campaña de comunidad y clientes" },
    { fecha: "2027-02-20", evento: "Carnavales Panamá", tipo: "Fecha Nacional", alcance: "Panamá", idea: "Horarios especiales y contenido ágil" },
  ],
};

/**
 * Parses a Radar-Corporation-style script (VIDEO N - TEMA / HOOK / CUERPO / CTA / REFERENCIAS)
 */
export function parseVideoScriptDoc(rawText: string): ParsedVideoScript[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/(?=(?:^|\n)(?:VIDEO\s+\d+|GUION\s+[^\n]+))/i)
    .map((b) => b.trim())
    .filter(Boolean);

  const results: ParsedVideoScript[] = [];

  blocks.forEach((block, idx) => {
    const lines = block.split("\n").map((l) => l.trim());
    const headerLine = lines[0] || `VIDEO ${idx + 1}`;
    const rest = lines.slice(1).join("\n");

    const hookMatch = rest.match(/HOOK:?\s*([\s\S]*?)(?=\n\s*CUERPO:?|\n\s*CTA:?|\n\s*REFERENCIAS?:?|$)/i);
    const bodyMatch = rest.match(/CUERPO:?\s*([\s\S]*?)(?=\n\s*CTA:?|\n\s*REFERENCIAS?:?|$)/i);
    const ctaMatch = rest.match(/CTA:?\s*([\s\S]*?)(?=\n\s*REFERENCIAS?:?|$)/i);
    const refMatch = rest.match(/REFERENCIAS?:?\s*([\s\S]*?)$/i);

    results.push({
      number: idx + 1,
      title: headerLine.replace(/^#+\s*/, "").trim(),
      hook: hookMatch ? hookMatch[1].trim() : "",
      body: bodyMatch ? bodyMatch[1].trim() : rest.trim(),
      cta: ctaMatch ? ctaMatch[1].trim() : "",
      references: refMatch ? refMatch[1].trim() : "",
    });
  });

  return results;
}

function pickVisualType(text: string, section: "HOOK" | "CUERPO" | "CTA"): string {
  const lower = text.toLowerCase();
  if (section === "HOOK") return "HOOK_TEXT";
  if (section === "CTA") return "CTA_BRAND";
  if (lower.includes("pregunta") || lower.includes("¿") || lower.includes("mito")) {
    return "QA_CARDS";
  }
  if (
    lower.includes("antes") ||
    lower.includes("después") ||
    lower.includes("despues") ||
    lower.includes("transforma") ||
    lower.includes("cambio") ||
    lower.includes("piso")
  ) {
    return "SPLIT_BEFORE_AFTER";
  }
  if (
    lower.includes("luz") ||
    lower.includes("ilumin") ||
    lower.includes("sala") ||
    lower.includes("cocina") ||
    lower.includes("baño") ||
    lower.includes("ducha")
  ) {
    return "LIGHTING_SPACE";
  }
  if (
    lower.includes("paso") ||
    lower.includes("lijado") ||
    lower.includes("resane") ||
    lower.includes("pintura") ||
    lower.includes("detalle") ||
    lower.includes("proceso") ||
    lower.includes("equipo")
  ) {
    return "CLOSEUP_PROCESS";
  }
  return "PRESENTER";
}

function extractPunchyText(sentence: string, fallback: string): string {
  const clean = sentence.replace(/[“”"']/g, "").trim();
  if (!clean) return fallback;
  const words = clean.split(/\s+/).slice(0, 6).join(" ");
  return words.toUpperCase();
}

/**
 * Generates a consistent, easy-to-understand 4-to-5 scene storyboard from HOOK / CUERPO / CTA
 */
export function buildConsistentStoryboardFromScript(video: ParsedVideoScript) {
  const frames: Array<{
    orderIndex: number;
    sceneLabel: string;
    section: string;
    title: string;
    visualPrompt: string;
    visualType: string;
    onScreenText: string;
    scriptText: string;
    durationSec: number;
    cameraNote: string;
    accentColor: string;
    notes: string;
  }> = [];

  let idx = 0;

  // 1. HOOK Scene
  const hookText = video.hook || `Introducción de alto impacto sobre ${video.title}`;
  frames.push({
    orderIndex: idx++,
    sceneLabel: `ESCENA ${String(idx).padStart(2, "0")}`,
    section: "HOOK",
    title: "Hook de Apertura (0–3s)",
    visualPrompt: `Plano directo a cámara o detalle llamativo del tema "${video.title}" con titular grande en pantalla para detener el scroll.`,
    visualType: "HOOK_TEXT",
    onScreenText: extractPunchyText(hookText, video.title.toUpperCase()),
    scriptText: hookText,
    durationSec: 3,
    cameraNote: "Plano Medio · 24mm · Movimiento rápido",
    accentColor: "#FACC15",
    notes: "Primeros 2 segundos decisivos: texto grande legible en móvil.",
  });

  // 2. CUERPO Scenes (split into 2 or 3 crisp visual beats)
  const paragraphs = video.body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 8);

  const beats =
    paragraphs.length >= 2
      ? paragraphs.slice(0, 3)
      : video.body
          .split(/(?<=[.!?])\s+/)
          .filter((s) => s.trim().length > 8)
          .slice(0, 2);

  const finalBeats = beats.length > 0 ? beats : [video.body || "Desarrollo visual del proceso y beneficios clave."];

  finalBeats.forEach((beat, bIdx) => {
    const vType = pickVisualType(beat, "CUERPO");
    const camMap: Record<string, string> = {
      CLOSEUP_PROCESS: "Primer Plano (Close-Up) · 50mm · Detalle táctil",
      SPLIT_BEFORE_AFTER: "Plano Fijo / Transición Split Antes vs Después",
      QA_CARDS: "Plano Pecho + Tarjeta de Pregunta Flotante",
      LIGHTING_SPACE: "Plano General · Panorámica suave del espacio",
      PRESENTER: "Plano Medio · Ritmo ágil con subtítulos",
    };

    frames.push({
      orderIndex: idx++,
      sceneLabel: `ESCENA ${String(idx).padStart(2, "0")}`,
      section: "CUERPO",
      title: `Desarrollo Visual · Paso ${bIdx + 1}`,
      visualPrompt: `Mostrar visualmente en acción: ${beat.slice(0, 140)}`,
      visualType: vType,
      onScreenText: extractPunchyText(beat, `PASO ${bIdx + 1}`),
      scriptText: beat,
      durationSec: 4,
      cameraNote: camMap[vType] || "Plano Medio · 35mm",
      accentColor: bIdx % 2 === 0 ? "#7E4CA5" : "#00D294",
      notes: "Mantener estilo visual uniforme Cranealo y cortes cada 2-3s.",
    });
  });

  // 3. CTA Scene
  const ctaText =
    video.cta || "Contáctanos y solicita tu cotización para iniciar tu proyecto.";
  frames.push({
    orderIndex: idx++,
    sceneLabel: `ESCENA ${String(idx).padStart(2, "0")}`,
    section: "CTA",
    title: "Cierre & Llamada a la Acción (CTA)",
    visualPrompt:
      "Plano final limpio con resultado terminado, logo del cliente visible y llamado claro a escribir o cotizar.",
    visualType: "CTA_BRAND",
    onScreenText: extractPunchyText(ctaText, "CONTÁCTANOS AHORA"),
    scriptText: ctaText,
    durationSec: 4,
    cameraNote: "Plano Abierto · Respetar zona segura IG/TikTok",
    accentColor: "#4C2371",
    notes: video.references
      ? `Referencia visual: ${video.references}`
      : "Dejar margen inferior libre de 260px para caption.",
  });

  return frames;
}

/**
 * Generates an exact Google-Docs-compatible HTML document matching the attached Radar script format
 */
export function buildGoogleDocHtml(
  clientName: string,
  campaignName: string,
  monthLabel: string,
  videos: ParsedVideoScript[]
): string {
  const sections = videos
    .map(
      (v) => `
      <h2 style="color:#856404;text-decoration:underline;font-family:Arial,sans-serif;font-size:15pt;margin-top:24px;">
        ${v.title}
      </h2>
      <p style="font-family:Arial,sans-serif;font-weight:bold;margin-bottom:4px;">HOOK</p>
      <p style="font-family:Arial,sans-serif;margin-top:0;">${v.hook.replace(/\n/g, "<br/>")}</p>
      <p style="font-family:Arial,sans-serif;font-weight:bold;margin-bottom:4px;">CUERPO</p>
      <p style="font-family:Arial,sans-serif;margin-top:0;">${v.body.replace(/\n/g, "<br/>")}</p>
      <p style="font-family:Arial,sans-serif;font-weight:bold;margin-bottom:4px;">CTA</p>
      <p style="font-family:Arial,sans-serif;margin-top:0;">${v.cta.replace(/\n/g, "<br/>")}</p>
      ${
        v.references
          ? `<p style="font-family:Arial,sans-serif;"><strong>REFERENCIAS:</strong> <a href="${v.references}">${v.references}</a></p>`
          : ""
      }
    `
    )
    .join("\n<hr style='border:none;border-top:1px solid #eee;margin:20px 0;'/>\n");

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"/><title>Guiones ${clientName} - ${campaignName}</title></head>
<body style="max-width:760px;margin:40px auto;padding:24px;color:#111;line-height:1.6;">
  <div style="font-family:monospace;font-size:11px;color:#4C2371;letter-spacing:2px;">CRANEALO STUDIO · GOOGLE DOCS SYNC · ${monthLabel.toUpperCase()}</div>
  <h1 style="font-family:Arial,sans-serif;font-size:20pt;margin-bottom:4px;">${campaignName} — ${clientName}</h1>
  ${sections}
</body>
</html>`;
}

/**
 * Generates an exact Google-Sheets-compatible CSV matching the attached PROMED format!
 */
export function buildPromedFormatCsv(grid: {
  title: string;
  monthLabel: string;
  objective: string;
  keyDates: string;
  metricoolLearnings: string;
  clientRequests: string;
  brandFeedbackRules: string;
  pendingConfirmations: string;
  rows: GridRow[];
  ephemeris: EphemerisItem[];
}): string {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  };

  const lines: string[] = [];
  lines.push(`${esc(grid.title)},,,,,,,,,,`);
  lines.push(`${esc(`Periodo: ${grid.monthLabel} · Generado y sincronizado por Cranealo Studio`)},,,,,,,,,,`);
  lines.push(",,,,,,,,,,");
  lines.push("NOTAS DE ESTRATEGIA,,,,,,,,,,");
  lines.push(`Objetivo del mes,${esc(grid.objective)},,,,,,,,,`);
  lines.push(`Fechas clave,${esc(grid.keyDates)},,,,,,,,,`);
  lines.push(`Aprendizajes del informe Metricool aplicados,${esc(grid.metricoolLearnings)},,,,,,,,,`);
  lines.push(`Solicitudes del cliente incorporadas,${esc(grid.clientRequests)},,,,,,,,,`);
  lines.push(`Feedback del cliente a respetar,${esc(grid.brandFeedbackRules)},,,,,,,,,`);
  lines.push(`Pendientes por confirmar,${esc(grid.pendingConfirmations)},,,,,,,,,`);
  lines.push(",,,,,,,,,,");
  lines.push(`PARRILLA INTEGRADA DE CONTENIDO — ${grid.monthLabel.toUpperCase()},,,,,,,,,,`);
  lines.push(
    "N°,Fecha,Día,Pilar / Categoría,Formato,Canales,Tema / Titular del Contenido,Copy / Caption Sugerido,Hashtags Recomendados,Objetivo / Call to Action (CTA),Estado de Aprobación"
  );

  for (const r of grid.rows) {
    lines.push(
      [
        esc(r.n),
        esc(r.fecha),
        esc(r.dia),
        esc(r.pilar),
        esc(r.formato),
        esc(r.canales),
        esc(r.tema),
        esc(r.copy),
        esc(r.hashtags),
        esc(r.cta),
        esc(r.estado),
      ].join(",")
    );
  }

  if (grid.ephemeris.length > 0) {
    lines.push(",,,,,,,,,,");
    lines.push(`CALENDARIO DE EFEMÉRIDES Y EVENTOS — ${grid.monthLabel.toUpperCase()},,,,,`);
    lines.push("Fecha,Efeméride / Evento,Tipo,País / Alcance,Relevancia / Idea de contenido");
    for (const e of grid.ephemeris) {
      lines.push([esc(e.fecha), esc(e.evento), esc(e.tipo), esc(e.alcance), esc(e.idea)].join(","));
    }
  }

  return "\uFEFF" + lines.join("\n");
}

/**
 * Generates an assisted, structured 11-column PROMED-style content grid from:
 * 1) Client priorities/requests
 * 2) Selected month ephemerides
 * 3) Cranealo creative proposals driven by Metricool insights + historical Drive grids
 */
export function generateAssistedContentGrid(params: {
  clientName: string;
  monthLabel: string;
  horizonDays: number;
  targetCount: number;
  clientTopics: string;
  selectedEphemeris: EphemerisItem[];
  creativeNotes: string;
  metricoolInsights: string;
  brandGuidelines: string;
}): GridRow[] {
  const {
    clientName,
    monthLabel,
    horizonDays,
    targetCount,
    clientTopics,
    selectedEphemeris,
    creativeNotes,
    metricoolInsights,
  } = params;

  const yearMonth = monthLabel.toLowerCase().includes("enero")
    ? "2027-01"
    : monthLabel.toLowerCase().includes("febrero")
    ? "2027-02"
    : "2026-12";

  const dayNames = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const getDayName = (dateStr: string) => {
    const d = new Date(`${dateStr}T12:00:00`);
    return Number.isNaN(d.getTime()) ? "Lunes" : dayNames[d.getDay()];
  };

  const rows: GridRow[] = [];
  let counter = 1;

  const cleanTag = clientName.replace(/[^a-zA-Z0-9]/g, "").slice(0, 14) || "Marca";
  const useLinkedIn = metricoolInsights.toLowerCase().includes("linkedin");

  // 1) Ephemerides rows
  for (const eph of selectedEphemeris) {
    if (rows.length >= targetCount) break;
    rows.push({
      n: counter++,
      fecha: eph.fecha,
      dia: getDayName(eph.fecha),
      pilar: "Efemérides & Fechas Clave",
      formato: counter % 3 === 0 ? "Carrusel" : counter % 2 === 0 ? "Stories" : "Post Estático",
      canales: useLinkedIn ? "IG, FB, LI" : "IG, FB",
      tema: `${eph.evento}: ${eph.idea}`,
      copy: `✨ Hoy conmemoramos ${eph.evento}. En ${clientName} conectamos esta fecha con ${eph.idea.toLowerCase()} para aportar valor real a nuestra comunidad.`,
      hashtags: `#${cleanTag} #${eph.evento.replace(/[^a-zA-Z0-9]/g, "").slice(0, 18)} #Cranealo`,
      cta: "Comparte esta publicación o escríbenos para conocer más.",
      estado: "Pendiente",
    });
  }

  // 2) Client requested topics
  const clientLines = clientTopics
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);

  clientLines.forEach((topic, idx) => {
    if (rows.length >= targetCount) return;
    const dayNum = Math.min(horizonDays, 2 + idx * 3);
    const fecha = `${yearMonth}-${String(dayNum).padStart(2, "0")}`;
    rows.push({
      n: counter++,
      fecha,
      dia: getDayName(fecha),
      pilar: "Comunicación del Cliente / Productos",
      formato: idx % 3 === 0 ? "Carrusel" : idx % 3 === 1 ? "Video / Reel" : "Post Estático",
      canales: useLinkedIn ? "IG, FB, LI" : "IG, FB",
      tema: topic,
      copy: `🚀 ${topic}.\n\nEn ${clientName} te acompañamos con soluciones diseñadas para resultados medibles. Desliza o mira el detalle completo 👉`,
      hashtags: `#${cleanTag} #Soluciones #Innovacion #Panama`,
      cta: `Escríbenos y solicita una asesoría sobre ${topic.slice(0, 35)}.`,
      estado: "Pendiente",
    });
  });

  // 3) Cranealo Creative Proposals (backed by Metricool learnings)
  const creativePool = [
    {
      pilar: "Propuesta Creativa Cranealo (Metricool Top)",
      formato: "Carrusel",
      tema: `Recap con fotos reales del equipo y proyectos recientes de ${clientName}`,
      copy: `📸 Lo que mejor conecta según Metricool son las historias reales: así vivimos nuestros últimos proyectos junto a clientes y aliados.`,
      cta: "Desliza y cuéntanos qué proyecto te sorprendió más.",
    },
    {
      pilar: "Propuesta Creativa Cranealo (Conversión)",
      formato: "Video / Reel",
      tema: `3 errores comunes en el sector y cómo los resolvemos en ${clientName}`,
      copy: `⚡ Basado en el alto engagement de Reels: te mostramos en 30 segundos los 3 detalles que marcan la diferencia real.`,
      cta: "Guarda este Reel y escríbenos para evaluar tu caso.",
    },
    {
      pilar: "Propuesta Creativa Cranealo (Comunidad)",
      formato: "Stories",
      tema: `Mito vs Realidad interactivo (Stickers de encuesta + preguntas)`,
      copy: `Frame 1: ¿Mito o realidad? 🤔\nFrame 2: Sticker de encuesta interactiva.\nFrame 3: Respuesta experta del equipo ${clientName}.`,
      cta: "Responde la encuesta en nuestras historias.",
    },
    {
      pilar: "Propuesta Creativa Cranealo (Autoridad B2B)",
      formato: "Post Estático",
      tema: `Caso de éxito / Testimonio medible de ${clientName}`,
      copy: `📊 Los resultados hablan por sí solos. Conoce cómo acompañamos a nuestros clientes de principio a fin.`,
      cta: "Contáctanos para cotizar tu próximo proyecto.",
    },
  ];

  if (creativeNotes.trim()) {
    creativePool.unshift({
      pilar: "Propuesta Creativa Cranealo",
      formato: "Carrusel",
      tema: creativeNotes.trim().slice(0, 90),
      copy: `💡 ${creativeNotes.trim()}\n\nUna propuesta pensada para maximizar alcance e interacciones este mes.`,
      cta: "Comenta tu opinión o guarda esta guía.",
    });
  }

  let poolIdx = 0;
  while (rows.length < targetCount) {
    const template = creativePool[poolIdx % creativePool.length];
    const dayNum = Math.min(horizonDays, Math.max(1, Math.round(((rows.length + 1) / targetCount) * horizonDays)));
    const fecha = `${yearMonth}-${String(dayNum).padStart(2, "0")}`;
    rows.push({
      n: counter++,
      fecha,
      dia: getDayName(fecha),
      pilar: template.pilar,
      formato: template.formato,
      canales: template.formato === "Stories" ? "IG, FB" : useLinkedIn ? "IG, FB, LI" : "IG, FB",
      tema: template.tema,
      copy: template.copy,
      hashtags: `#${cleanTag} #EstrategiaDigital #ContenidoOrganico`,
      cta: template.cta,
      estado: "Pendiente",
    });
    poolIdx++;
  }

  // Sort chronologically and re-number
  rows.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return rows.map((r, i) => ({ ...r, n: i + 1 }));
}
