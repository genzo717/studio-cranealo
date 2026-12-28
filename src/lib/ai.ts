import { AiConfig, getIntegrationConfig } from "./integrations";
import { EphemerisItem, GridRow, ParsedVideoScript } from "./wizard-engines";
import { saveMediaFile } from "./storage";

export class MissingAiKeyError extends Error {
  constructor() {
    super(
      "NO_AI_KEY: Configura tu Gemini API Key (o OpenAI API Key) en Integraciones (/settings) para activar la IA real sin datos dummy."
    );
    this.name = "MissingAiKeyError";
  }
}

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = raw.search(/[\[{]/);
  if (firstBrace >= 0) return raw.slice(firstBrace).trim();
  return raw.trim();
}

async function getActiveAiConfig() {
  const { config } = await getIntegrationConfig<AiConfig>("AI");
  const hasGemini = Boolean(config.geminiApiKey?.trim());
  const hasOpenai = Boolean(config.openaiApiKey?.trim());
  if (!hasGemini && !hasOpenai) {
    throw new MissingAiKeyError();
  }
  const useGemini =
    (config.activeProvider === "GEMINI" && hasGemini) || (!hasOpenai && hasGemini);
  return { config, useGemini };
}

async function discoverLatestGeminiModel(
  apiKey: string,
  preferImage = false
): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const models: Array<{ name?: string; supportedGenerationMethods?: string[] }> =
      data.models || [];
    return models
      .filter((m) =>
        m.supportedGenerationMethods?.includes("generateContent")
      )
      .map((m) => (m.name || "").replace(/^models\//, ""))
      .filter((name) =>
        preferImage
          ? name.includes("image")
          : name.includes("gemini") &&
          name.includes("flash") &&
          !name.includes("image") &&
          !name.includes("audio") &&
          !name.includes("tts")
      )
      .reverse();
  } catch {
    return [];
  }
}

let cachedWorkingGeminiModel: string | null = null;

async function callLLM(params: {
  systemPrompt: string;
  userPrompt: string;
  pdfBase64?: string;
  mimeType?: string;
}): Promise<{ text: string; provider: "GEMINI" | "OPENAI" }> {
  const { config, useGemini } = await getActiveAiConfig();

  if (useGemini && config.geminiApiKey) {
    const apiKey = config.geminiApiKey.replace(/[\s"']/g, "");
    const parts: Array<Record<string, unknown>> = [
      { text: `${params.systemPrompt}\n\n${params.userPrompt}` },
    ];
    if (params.pdfBase64 && params.mimeType) {
      parts.push({
        inline_data: {
          mime_type: params.mimeType,
          data: params.pdfBase64,
        },
      });
    }

    const candidates = [
      cachedWorkingGeminiModel,
      "gemini-3.8-flash",
      "gemini-3.5-flash",
      "gemini-3.0-flash",
      config.geminiModel || "gemini-2.5-flash",
      "gemini-2.5-flash",
    ].filter((v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i);

    let lastErr = "";
    const invokeGemini = async (model: string, disableThinking: boolean) => {
      const generationConfig: Record<string, unknown> = {
        temperature: 0.65,
        responseMimeType: "application/json",
      };
      if (disableThinking && /(2\.5|3\.)/.test(model)) {
        // Disabling hidden thinking tokens makes structured JSON generation 5x-8x faster (avoids Vercel 504 timeouts)
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }
      return fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig,
          }),
        }
      );
    };

    const tryModels = async (modelList: string[]) => {
      for (const model of modelList) {
        let res = await invokeGemini(model, true);

        // If a specific model rejects thinkingConfig with 400, immediately retry without it
        if (!res.ok && res.status === 400) {
          const previewErr = await res.text();
          if (/thinking/i.test(previewErr)) {
            res = await invokeGemini(model, false);
          } else {
            lastErr = `Error de Gemini API (400 en ${model}): ${previewErr.slice(0, 220)}`;
            throw new Error(lastErr);
          }
        }

        if (res.ok) {
          const data = await res.json();
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
          if (text) {
            cachedWorkingGeminiModel = model;
            return text;
          }
        } else {
          const errText = await res.text();
          lastErr = `Error de Gemini API (${res.status} en ${model}): ${errText.slice(0, 220)}`;
          // If 404 (model unavailable), try next candidate; for auth/quota errors, stop immediately
          if (res.status !== 404) {
            throw new Error(lastErr);
          }
        }
      }
      return null;
    };

    let text = await tryModels(candidates);
    if (!text) {
      // Auto-discover available Gemini Flash models for this exact API key
      const discovered = await discoverLatestGeminiModel(apiKey, false);
      if (discovered.length > 0) {
        text = await tryModels(discovered.slice(0, 4));
      }
    }

    if (!text) {
      throw new Error(lastErr || "Gemini no devolvió una respuesta válida.");
    }
    return { text, provider: "GEMINI" };
  }

  if (config.openaiApiKey) {
    const model = config.openaiModel || "gpt-4o-mini";
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.openaiApiKey.replace(/[\s"']/g, "")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.65,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Error de OpenAI API (${res.status}): ${errText.slice(0, 220)}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || "";
    if (!text) throw new Error("OpenAI devolvió una respuesta vacía.");
    return { text, provider: "OPENAI" };
  }

  throw new MissingAiKeyError();
}

/**
 * Generates a REAL, consistent, professional Sketch-Art Storyboard illustration
 * with expressive human avatars showing the exact action to film.
 * Uses Gemini Image Generation (gemini-2.5-flash-image / gemini-2.0-flash-exp-image-generation)
 * or OpenAI (gpt-image-1 / dall-e-3) with the exact same API key!
 */
let lastSketchImageError = "";
export function getLastSketchImageError() {
  return lastSketchImageError;
}

export async function generateStoryboardSketchImage(params: {
  assetId: string;
  sceneIndex: number;
  sceneTitle: string;
  visualPrompt: string;
  cameraNote: string;
  section: string;
}): Promise<string> {
  const { config, useGemini } = await getActiveAiConfig();

  const artDirectionPrompt = `Hand-drawn film director's storyboard sketch frame for a vertical 9:16 social media video.

MANDATORY CONSISTENT ART STYLE (MUST ALWAYS MATCH THIS EXACT LOOK):
- Traditional hand-drawn graphite pencil and black fineliner ink storyboard sketch on warm cream storyboard paper (#FBF9F4).
- Expressive, confident rough architectural and figure sketching with visible pencil construction lines and subtle light-gray cross-hatching for depth.
- Minimalist Copic marker accent wash ONLY in muted deep violet (#4C2371) and soft highlight yellow (#FACC15) to emphasize the focal subject or directional camera/motion arrows.
- Looks like a real professional commercial production storyboard drawn by a storyboard artist — NEVER a generic stick figure, NEVER a flat icon, NEVER photorealistic, NEVER 3D CGI.

WHAT MUST BE VISUALLY DRAWN IN THIS EXACT SCENE:
- Shot / Camera framing: ${params.cameraNote}
- Scene title / beat (${params.section}): ${params.sceneTitle}
- Exact visual action, objects, people, and environment to illustrate clearly: ${params.visualPrompt}

STRICT COMPOSITION RULES:
- Tall vertical 9:16 portrait storyboard panel.
- Literally depict the specific objects, devices, hands, people, environment, and action described above so any client or filmmaker immediately understands what to film.
- Add subtle hand-drawn directional motion arrows if there is camera or hand movement.
- ABSOLUTELY NO text, NO words, NO letters, NO captions, NO UI buttons, NO watermarks inside the drawing.`;

  const fileName = `${params.assetId}_scene_${params.sceneIndex + 1}_${Date.now()}.png`;
  lastSketchImageError = "";

  // 1) Try Gemini Native Image Generation (prioritizing verified 3.1/2.5 Flash Image models)
  if (useGemini && config.geminiApiKey) {
    const apiKey = config.geminiApiKey.replace(/[\s"']/g, "");
    const discoveredImages = await discoverLatestGeminiModel(apiKey, true);
    const modelsToTry = [
      "gemini-3.1-flash-image",
      "gemini-2.5-flash-image",
      "gemini-3.1-flash-lite-image",
      ...discoveredImages.slice(0, 3),
    ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

    for (const imgModel of modelsToTry) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${imgModel}:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: artDirectionPrompt }] }],
              generationConfig: {
                responseModalities: ["IMAGE", "TEXT"],
                imageConfig: {
                  aspectRatio: "9:16",
                },
              },
            }),
          }
        );

        if (!res.ok) {
          // Retry once without imageConfig in case an older model rejects it
          const resFallback = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${imgModel}:generateContent?key=${encodeURIComponent(
              apiKey
            )}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: artDirectionPrompt }] }],
                generationConfig: {
                  responseModalities: ["IMAGE", "TEXT"],
                },
              }),
            }
          );
          if (!resFallback.ok) {
            const fbErr = await resFallback.text().catch(() => "");
            lastSketchImageError = `Gemini ${imgModel} (${resFallback.status}): ${fbErr.slice(0, 180)}`;
            continue;
          }
          const dataFb = await resFallback.json();
          const partsFb = dataFb.candidates?.[0]?.content?.parts || [];
          const imgPartFb = partsFb.find(
            (p: { inlineData?: { data?: string }; inline_data?: { data?: string } }) =>
              p.inlineData?.data || p.inline_data?.data
          );
          const b64Fb = imgPartFb?.inlineData?.data || imgPartFb?.inline_data?.data;
          if (b64Fb) {
            return await saveMediaFile({
              buffer: Buffer.from(b64Fb, "base64"),
              fileName,
              folder: "storyboards",
              contentType: "image/png",
            });
          }
          continue;
        }
        const data = await res.json();
        const parts = data.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find(
          (p: { inlineData?: { data?: string }; inline_data?: { data?: string } }) =>
            p.inlineData?.data || p.inline_data?.data
        );
        const b64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
        if (b64) {
          return await saveMediaFile({
            buffer: Buffer.from(b64, "base64"),
            fileName,
            folder: "storyboards",
            contentType: "image/png",
          });
        }
      } catch (err) {
        console.warn(`Gemini image model ${imgModel} failed:`, err);
      }
    }
  }

  // 2) Try OpenAI Image Generation
  if (config.openaiApiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.openaiApiKey.replace(/[\s"']/g, "")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "dall-e-3",
          prompt: artDirectionPrompt,
          n: 1,
          size: "1024x1792",
          response_format: "b64_json",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const b64 = data.data?.[0]?.b64_json;
        if (b64) {
          return await saveMediaFile({
            buffer: Buffer.from(b64, "base64"),
            fileName,
            folder: "storyboards",
            contentType: "image/png",
          });
        }
      }
    } catch (err) {
      console.warn("OpenAI image generation failed:", err);
    }
  }

  return "";
}

/**
 * 1. Real AI Video Script Drafter (STRICT — NO DUMMY FALLBACK)
 */
export async function draftVideoScriptsWithAI(params: {
  clientName: string;
  brandGuidelines: string;
  campaignName: string;
  monthLabel: string;
  platform: string;
  topics: string[];
}): Promise<{ videos: ParsedVideoScript[]; aiUsed: true; provider: string }> {
  const systemPrompt = `Eres el Director Creativo Senior de la agencia Cranealo.
Redacta guiones de video cortos, claros, humanos y listos para grabar (Reels / TikTok) en español latinoamericano natural y profesional, siguiendo EXACTAMENTE esta calidad editorial:
- HOOK: 1 frase directa, honesta y magnética que plantea el beneficio real o una pregunta clave (sin clichés vacíos).
- CUERPO: 3 párrafos cortos y fluidos que explican el proceso real, los detalles que marcan la diferencia y el valor tangible para el cliente (como un guion profesional que leerán tanto el cliente para aprobar como el filmmaker para grabar).
- CTA: Cierre cercano y confiable mencionando al cliente e invitando a contactar o cotizar.
- REFERENCIAS: Sugiere SIEMPRE una URL real de búsqueda visual en TikTok acorde al estilo de grabación del tema (ej. "https://www.tiktok.com/search?q=remodelacion+acabado+pared+antes+despues") usando términos específicos separados por "+", nunca inventes links cortos rotos.

RESPETA estrictamente el cliente indicado y sus temas. Nunca inventes otro cliente.
Devuelve EXCLUSIVAMENTE un JSON válido:
{
  "videos": [
    {
      "number": 1,
      "title": "VIDEO 1 - NOMBRE DEL TEMA",
      "hook": "Frase gancho clara y natural de los primeros 3 segundos.",
      "body": "Párrafo 1 explicando el inicio o contexto.\n\nPárrafo 2 detallando el proceso o diferenciador.\n\nPárrafo 3 cerrando el resultado final que se busca reflejar.",
      "cta": "Llamado a la acción claro y cálido mencionando al cliente.",
      "references": "https://www.tiktok.com/search?q=terminos+visuales+del+tema"
    }
  ]
}`;

  const userPrompt = `Cliente: ${params.clientName}
Campaña / Mes: ${params.campaignName} (${params.monthLabel})
Plataforma: ${params.platform}
Reglas y tono de marca del cliente: ${params.brandGuidelines || "Profesional, cercano, enfocado en resultados y calidad."}

Temas a desarrollar (1 guion completo y original por cada tema):
${params.topics.map((t, i) => `${i + 1}. ${t}`).join("\n")}`;

  const llm = await callLLM({ systemPrompt, userPrompt });
  const parsed = JSON.parse(extractJsonBlock(llm.text));
  if (!Array.isArray(parsed.videos) || parsed.videos.length === 0) {
    throw new Error("La IA no devolvió una lista de videos válida.");
  }

  return {
    videos: parsed.videos.map((v: Partial<ParsedVideoScript>, i: number) => {
      const topicSlug = encodeURIComponent(
        `${params.topics[i] || v.title || "video comercial"} reel`
      ).replace(/%20/g, "+");
      return {
        number: i + 1,
        title: v.title || `VIDEO ${i + 1} - ${params.topics[i] || "TEMA"}`,
        hook: v.hook || "",
        body: v.body || "",
        cta: v.cta || "",
        references:
          v.references && v.references.startsWith("http")
            ? v.references
            : `https://www.tiktok.com/search?q=${topicSlug}`,
      };
    }),
    aiUsed: true,
    provider: llm.provider,
  };
}




/**
 * 2. Real AI Storyboard Generator + Real Sketch-Art Illustrations per Scene
 */
export async function generateStoryboardWithAI(
  video: ParsedVideoScript,
  assetId?: string,
  extra?: {
    clientProfile?: string;
    enrichmentNotes?: string;
    referenceContext?: string;
  }
): Promise<{
  frames: Array<{
    orderIndex: number;
    sceneLabel: string;
    section: string;
    title: string;
    visualPrompt: string;
    visualType: string;
    imageUrl: string;
    onScreenText: string;
    scriptText: string;
    durationSec: number;
    cameraNote: string;
    accentColor: string;
    notes: string;
  }>;
  suggestedReferenceUrl: string;
  aiUsed: true;
}> {
  const systemPrompt = `Eres Director Audiovisual y Storyboard Artist Senior de la agencia Cranealo.
Este storyboard será revisado directamente por el CLIENTE (para aprobar la idea final y el guion) y por el FILMMAKER (para grabar en locación sin dudas).

REGLAS DE CALIDAD EDITORIAL (ESTILO GUION PROFESIONAL HOOK / CUERPO / CTA):
1. Divide el video en 4 o 5 escenas claras:
   - Escena 1: section = "HOOK"
   - Escenas 2 a 3/4: section = "CUERPO" (desarrollando paso a paso el proceso, demostración o argumentos reales)
   - Última escena: section = "CTA"
2. En "scriptText" (Locución / Guion): redacta el texto completo, natural, persuasivo y fluido en español latinoamericano que realmente se dirá en cámara o voz en off (calidad de agencia, cero frases genéricas o cortadas).
3. En "visualPrompt" (Qué se graba / Idea visual final): describe con precisión cinematográfica y concreta QUÉ SE VE Y QUÉ SE GRABA en la toma real — locación, iluminación, persona/manos, equipo o producto real, acción exacta y el resultado final que queremos reflejar. NUNCA uses jerga genérica de plantilla (prohibido decir "retícula violeta", "píldora blanca", "palabra rotoscopiada amarilla"). Esta descripción se usará literalmente para dibujar el bosquejo a lápiz y tinta.
4. En "cameraNote": indica plano, lente y movimiento útil para el filmmaker (ej. "Plano Detalle · 50mm · Travelling lento lateral").
5. En "notes": indicación práctica de rodaje para el filmmaker (luz, sonido ambiente, ritmo de corte o transición).
6. En "suggestedReferenceUrl": sugiere SIEMPRE una URL de referencia visual funcional en TikTok (ej. "https://www.tiktok.com/search?q=..." con palabras clave precisas del estilo de grabación) si el guion no trae ya una URL.

Usa SOLO uno de estos visualType por escena:
- "HOOK_TEXT" | "CLOSEUP_PROCESS" | "SPLIT_BEFORE_AFTER" | "QA_CARDS" | "LIGHTING_SPACE" | "PRESENTER" | "CTA_BRAND"

Devuelve EXCLUSIVAMENTE un JSON válido:
{
  "suggestedReferenceUrl": "https://www.tiktok.com/search?q=...",
  "frames": [
    {
      "section": "HOOK",
      "title": "Título claro de la escena",
      "visualType": "CLOSEUP_PROCESS",
      "onScreenText": "TÍTULO BREVE EN PANTALLA",
      "visualPrompt": "Descripción cinematográfica concreta de la locación, sujeto/manos, objeto/máquina o espacio, acción exacta y resultado visual que se quiere grabar.",
      "scriptText": "Párrafo completo y natural del guion/locución para esta escena.",
      "durationSec": 4,
      "cameraNote": "Plano Medio · 35mm · Cámara en mano suave",
      "notes": "Indicación técnica práctica para el filmmaker (luz, encuadre, b-roll)."
    }
  ]
}`;

  const userPrompt = `CONTENIDO PROPUESTO DE LA PIEZA A CONVERTIR EN STORYBOARD (para Cliente y Filmmaker):
TÍTULO: ${video.title}
HOOK PROPUESTO: ${video.hook}
CUERPO / IDEA PROPUESTA: ${video.body}
CTA PROPUESTO: ${video.cta}

${extra?.clientProfile ? `PERFIL Y LINEAMIENTOS DEL CLIENTE:\n${extra.clientProfile}\n` : ""}
REFERENCIA VISUAL (Úsala como inspiración de ritmo, encuadre y estilo visual):
URL: ${video.references || "Ninguna todavía — sugiere una URL de referencia visual pertinente."}
${extra?.referenceContext ? `Contexto extraído de la referencia: ${extra.referenceContext}\n` : ""}
${extra?.enrichmentNotes?.trim()
      ? `INDICACIONES ADICIONALES PARA ENRIQUECER Y MEJORAR ESTE STORYBOARD:\n${extra.enrichmentNotes.trim()}`
      : ""
    }`;

  const llm = await callLLM({ systemPrompt, userPrompt });
  const parsed = JSON.parse(extractJsonBlock(llm.text));
  if (!Array.isArray(parsed.frames) || parsed.frames.length === 0) {
    throw new Error("La IA no devolvió escenas de storyboard válidas.");
  }

  const fallbackRefQuery = encodeURIComponent(
    `${video.title.replace(/VIDEO\s*\d+\s*-?/i, "").trim()} video comercial`
  ).replace(/%20/g, "+");
  const suggestedReferenceUrl =
    video.references && video.references.startsWith("http")
      ? video.references
      : typeof parsed.suggestedReferenceUrl === "string" &&
        parsed.suggestedReferenceUrl.startsWith("http")
        ? parsed.suggestedReferenceUrl
        : `https://www.tiktok.com/search?q=${fallbackRefQuery}`;

  const accents = ["#FACC15", "#7E4CA5", "#00D294", "#4C2371", "#C07EFF"];
  const rawFrames = parsed.frames.slice(0, 5);

  // Generate consistent professional Sketch-Art illustrations in parallel for every scene!
  const framesWithArt = await Promise.all(
    rawFrames.map(async (f: Record<string, unknown>, idx: number) => {
      const section = String(
        f.section || (idx === 0 ? "HOOK" : idx === rawFrames.length - 1 ? "CTA" : "CUERPO")
      );
      const title = String(f.title || `Escena ${idx + 1}`);
      const visualPrompt = String(f.visualPrompt || "");
      const cameraNote = String(f.cameraNote || "Plano Medio · 35mm");

      let imageUrl = "";
      if (assetId) {
        imageUrl = await generateStoryboardSketchImage({
          assetId,
          sceneIndex: idx,
          sceneTitle: title,
          visualPrompt,
          cameraNote,
          section,
        });
      }

      return {
        orderIndex: idx,
        sceneLabel: `ESCENA ${String(idx + 1).padStart(2, "0")}`,
        section,
        title,
        visualPrompt,
        visualType: String(f.visualType || "PRESENTER"),
        imageUrl,
        onScreenText: String(f.onScreenText || "").toUpperCase(),
        scriptText: String(f.scriptText || ""),
        durationSec: Number(f.durationSec || 4),
        cameraNote,
        accentColor: accents[idx % accents.length],
        notes: String(f.notes || ""),
      };
    })
  );

  return { frames: framesWithArt, suggestedReferenceUrl, aiUsed: true };
}

/**
 * 3. Real AI Metricool PDF / CSV Analyzer (STRICT — NO DUMMY FALLBACK)
 */
export async function analyzeMetricoolWithAI(params: {
  clientName: string;
  fileName: string;
  pdfBase64?: string;
  mimeType?: string;
  rawText?: string;
}): Promise<{
  summary: Record<string, string>;
  topInsights: string;
  aiUsed: true;
  provider: string;
}> {
  const systemPrompt = `Eres Estratega de Social Media & Performance en Cranealo.
Analiza el reporte REAL de Metricool adjunto y extrae métricas exactas y aprendizajes accionables para planificar el próximo mes de contenido. No inventes datos que no estén en el archivo.
Devuelve EXCLUSIVAMENTE un JSON válido:
{
  "summary": {
    "followersTotal": "...",
    "impressionsTotal": "...",
    "interactionsTotal": "...",
    "topChannel": "...",
    "topFormat": "...",
    "topPost": "..."
  },
  "topInsights": "Lista numerada de 5 aprendizajes concretos basados en los datos reales del reporte."
}`;

  const userPrompt = `Cliente: ${params.clientName}
Archivo subido: ${params.fileName}
${params.rawText ? `Contenido extraído:\n${params.rawText.slice(0, 8000)}` : "Analiza el documento PDF adjunto completo."}`;

  const llm = await callLLM({
    systemPrompt,
    userPrompt,
    pdfBase64: params.pdfBase64,
    mimeType: params.mimeType,
  });
  const parsed = JSON.parse(extractJsonBlock(llm.text));

  return {
    summary: parsed.summary || {},
    topInsights: String(parsed.topInsights || ""),
    aiUsed: true,
    provider: llm.provider,
  };
}




/**
 * 4. Real AI Graphic Content Grid Generator (STRICT — NO DUMMY FALLBACK)
 */
export async function generateGraphicGridWithAI(params: {
  clientName: string;
  monthLabel: string;
  horizonDays: number;
  targetCount: number;
  clientTopics: string;
  selectedEphemeris: EphemerisItem[];
  creativeNotes: string;
  metricoolInsights: string;
  brandGuidelines: string;
  driveHistoryContext: string;
}): Promise<{
  rows: GridRow[];
  objective: string;
  aiUsed: true;
  provider: string;
}> {
  const systemPrompt = `Eres Head of Content de Cranealo. Propón una parrilla orgánica estratégica respetando ESTRICTAMENTE el formato oficial de 11 columnas y el cliente exacto indicado (jamás menciones otra marca).
Mezcla los 3 pilares: (1) temas solicitados por el cliente, (2) efemérides seleccionadas del mes, y (3) propuestas creativas basadas en Metricool y evitando repetir ideas previas de Drive.
Devuelve EXCLUSIVAMENTE un JSON válido:
{
  "objective": "Objetivo estratégico del mes en 2-3 frases.",
  "rows": [
    {
      "n": 1,
      "fecha": "YYYY-MM-DD",
      "dia": "Martes",
      "pilar": "Nombre del pilar",
      "formato": "Post Estático | Carrusel | Video / Reel | Stories",
      "canales": "IG, FB, LI",
      "tema": "Titular concreto y atractivo",
      "copy": "Copy completo listo para publicar respetando las reglas de marca.",
      "hashtags": "#Tag1 #Tag2 #Tag3",
      "cta": "Llamado a la acción claro",
      "estado": "Pendiente"
    }
  ]
}`;

  const userPrompt = `Cliente: ${params.clientName}
Mes: ${params.monthLabel} | Horizonte: ${params.horizonDays} días | Cantidad exacta de piezas: ${params.targetCount}

APRENDIZAJES DE METRICOOL:
${params.metricoolInsights || "Sin informe previo."}

HISTORIAL EN GOOGLE DRIVE DEL CLIENTE:
${params.driveHistoryContext || "Sin historial previo."}

REGLAS Y FEEDBACK DEL CLIENTE A RESPETAR:
${params.brandGuidelines || "Tono profesional y cercano."}

PILAR 1 - QUÉ QUIERE COMUNICAR EL CLIENTE:
${params.clientTopics}

PILAR 2 - EFEMÉRIDES SELECCIONADAS:
${params.selectedEphemeris.map((e) => `- ${e.fecha}: ${e.evento} (${e.idea})`).join("\n")}

PILAR 3 - PROPUESTAS CREATIVAS CRANEALO:
${params.creativeNotes}`;

  const llm = await callLLM({ systemPrompt, userPrompt });
  const parsed = JSON.parse(extractJsonBlock(llm.text));
  if (!Array.isArray(parsed.rows) || parsed.rows.length === 0) {
    throw new Error("La IA no devolvió filas de parrilla válidas.");
  }

  return {
    objective: String(parsed.objective || ""),
    rows: parsed.rows.map((r: Partial<GridRow>, i: number) => ({
      n: i + 1,
      fecha: r.fecha || "2026-12-01",
      dia: r.dia || "Lunes",
      pilar: r.pilar || "Contenido Estratégico",
      formato: r.formato || "Post Estático",
      canales: r.canales || "IG, FB, LI",
      tema: r.tema || `Pieza #${i + 1}`,
      copy: r.copy || "",
      hashtags: r.hashtags || "",
      cta: r.cta || "",
      estado: "Pendiente",
    })),
    aiUsed: true,
    provider: llm.provider,
  };
}





/**
 * Formats all structured client profile fields into a rich context block
 * so every AI generation (scripts, storyboards, mixed grids) strictly honors
 * the client's industry, cadence, piece mix, focus, brand manual, and tone.
 */
export function buildClientProfilePromptBlock(project: {
  name?: string;
  clientName?: string;
  industry?: string;
  monthlyPieceCount?: number;
  defaultCadence?: string;
  pieceMix?: string;
  pieceQuantities?: string;
  strategicFocus?: string;
  brandManualUrl?: string;
  websiteUrl?: string;
  websiteContext?: string;
  brandContext?: string;
  brandGuidelines?: string;
}): string {
  const lines = [
    project.industry ? `Rubro / Industria: ${project.industry}` : "",
    project.defaultCadence
      ? `Frecuencia habitual de entregas: ${project.defaultCadence}`
      : "",
    project.monthlyPieceCount
      ? `Cantidad total de contenidos por entrega: ${project.monthlyPieceCount} piezas`
      : "",
    project.pieceMix ? `Tipos de piezas que produce el cliente: ${project.pieceMix}` : "",
    project.pieceQuantities
      ? `Cantidades exactas por tipo/periodo: ${project.pieceQuantities}`
      : "",
    project.strategicFocus
      ? `Enfoque estratégico y objetivos: ${project.strategicFocus}`
      : "",
    project.websiteUrl ? `Sitio web oficial del cliente: ${project.websiteUrl}` : "",
    project.brandManualUrl
      ? `Manual de Marca / Brandbook: ${project.brandManualUrl}`
      : "",
    project.brandContext
      ? `Contexto del cliente y oferta: ${project.brandContext}`
      : "",
    project.brandGuidelines
      ? `Tono de voz y lineamientos de marca: ${project.brandGuidelines}`
      : "",
    project.websiteContext
      ? `INFORMACIÓN EXTRAÍDA DEL SITIO WEB DEL CLIENTE:\n${project.websiteContext}`
      : "",
  ].filter(Boolean);

  return lines.join("\n");
}

/**
 * 4.5 Real AI Strategic Pillars Generator for the Content Creation Wizard
 * Replaces generic hardcoded defaults in Pilar 1 & Pilar 3 with hyper-tailored,
 * fresh ideas grounded in the client's full profile, website, Drive history, and Top 8 Metricool stats.
 */
export async function generateWizardPillarsWithAI(params: {
  clientName: string;
  monthLabel: string;
  cadence: string;
  targetCount: number;
  clientProfileBlock: string;
  metricoolInsights: string;
  driveHistoryContext: string;
  selectedEphemeris: EphemerisItem[];
}): Promise<{
  clientTopics: string;
  creativeNotes: string;
  videoTopics: string[];
  aiUsed: true;
  provider: string;
}> {
  const systemPrompt = `Eres el Director Creativo y Head of Content de la agencia Cranealo.
Vas a proponer los pilares estratégicos para iniciar la creación de contenido del mes de un cliente específico.
REGLAS ESTRICTAS:
1. PROHIBIDO usar frases genéricas como "Campaña principal del mes", "Lanzamiento / Producto estrella", "Servicio técnico y soporte" o "Recap con fotos reales del equipo".
2. Cada línea debe nombrar productos, servicios, soluciones, diferenciales o temáticas REALES de este cliente (tomadas de su perfil, sitio web oficial, carpeta de Drive y Top 8 de Metricool del mes anterior).
3. En PILAR 3 (Propuestas creativas de Cranealo), apóyate explícitamente en los formatos y ángulos que MEJOR funcionaron en las estadísticas Top 8 de Metricool del mes anterior, proponiendo ideas frescas, accionables y variadas.
4. Responde en español latinoamericano profesional.

Devuelve EXCLUSIVAMENTE un JSON válido:
{
  "clientTopics": [
    "Tema específico 1 del cliente para comunicar este mes (concreto y alineado a su oferta real)",
    "Tema específico 2...",
    "Tema específico 3...",
    "Tema específico 4..."
  ],
  "creativeNotes": "3 a 4 propuestas creativas concretas de Cranealo separadas por saltos de línea, explicando formato ganador (según Metricool), ángulo y ejecución visual.",
  "videoTopics": [
    "VIDEO 1 - TÍTULO ESPECÍFICO BASADO EN EL CLIENTE Y METRICOOL",
    "VIDEO 2 - TÍTULO ESPECÍFICO..."
  ]
}`;

  const userPrompt = `Cliente / Marca: ${params.clientName}
Mes a planificar: ${params.monthLabel} | Frecuencia: ${params.cadence} | Cantidad estimada de piezas: ${params.targetCount}

PERFIL COMPLETO + SITIO WEB DEL CLIENTE:
${params.clientProfileBlock || "Sin perfil detallado aún."}

ESTADÍSTICAS REALES DE METRICOOL (MES ANTERIOR — TOP 8):
${params.metricoolInsights || "Sin datos previos de Metricool conectados."}

HISTORIAL EN GOOGLE DRIVE DEL CLIENTE (para evitar repetir y mantener continuidad):
${params.driveHistoryContext || "Sin historial previo."}

EFEMÉRIDES DEL MES SELECCIONADAS:
${
  params.selectedEphemeris.length > 0
    ? params.selectedEphemeris.map((e) => `- ${e.fecha}: ${e.evento}`).join("\n")
    : "Ninguna seleccionada aún."
}`;

  const llm = await callLLM({ systemPrompt, userPrompt });
  const parsed = JSON.parse(extractJsonBlock(llm.text));

  const topicsArr: string[] = Array.isArray(parsed.clientTopics)
    ? parsed.clientTopics.map((t: unknown) => String(t).trim()).filter(Boolean)
    : typeof parsed.clientTopics === "string"
    ? parsed.clientTopics
        .split("\n")
        .map((s: string) => s.trim())
        .filter(Boolean)
    : [];

  const creativeNotes = Array.isArray(parsed.creativeNotes)
    ? parsed.creativeNotes.map((c: unknown) => String(c).trim()).filter(Boolean).join("\n")
    : String(parsed.creativeNotes || "").trim();

  const videoTopics: string[] = Array.isArray(parsed.videoTopics)
    ? parsed.videoTopics.map((v: unknown) => String(v).trim()).filter(Boolean)
    : [];

  return {
    clientTopics: topicsArr.join("\n"),
    creativeNotes,
    videoTopics,
    aiUsed: true,
    provider: llm.provider,
  };
}

/**
 * 5. Real AI Client Drive Context Analyzer
 * Reads folder structure + real Google Docs/Sheets/Slides excerpts from the client's
 * Drive folder and synthesizes a rich, structured agency client profile.
 */
export async function analyzeClientDriveContextWithAI(params: {
  clientName: string;
  contactName: string;
  existingContext?: string;
  existingGuidelines?: string;
  websiteContext?: string;
  driveKnowledge: {
    totalFilesScanned: number;
    folderNames: string[];
    fileNames: string[];
    brandManualUrl: string;
    excerpts: Array<{ name: string; mimeType: string; excerpt: string }>;
  };
}): Promise<{
  industry: string;
  monthlyPieceCount: number;
  defaultCadence: "MENSUAL" | "BISEMANAL" | "SEMANAL";
  pieceMix: string;
  strategicFocus: string;
  brandManualUrl: string;
  brandContext: string;
  brandGuidelines: string;
}> {
  const systemPrompt = `Eres el Director de Estrategia Digital de la agencia Cranealo.
Acabas de auditar la carpeta real de Google Drive de un cliente (subcarpetas, nombres de archivos, guiones en Google Docs, parrillas en Google Sheets y presentaciones).
Tu misión es extraer y estructurar un PERFIL COMPLETO DEL CLIENTE en español latinoamericano profesional para que toda futura creación de guiones, storyboards y parrillas de contenido sea 100% fiel a esta marca.

Devuelve EXCLUSIVAMENTE un JSON válido con esta estructura exacta:
{
  "industry": "Rubro o industria exacta del cliente (ej. Diagnóstico médico y equipos de laboratorio, Remodelaciones residenciales, etc.)",
  "monthlyPieceCount": 12,
  "defaultCadence": "MENSUAL",
  "pieceMix": "Solo los tipos de piezas sin números (ej. Reels / Videos, Carruseles, Posts Estáticos, Historias)",
  "strategicFocus": "Enfoque estratégico, pilares principales de contenido y objetivos comerciales detectados.",
  "brandManualUrl": "",
  "brandContext": "Resumen estratégico completo: productos/servicios clave, público objetivo, propuesta de valor, campañas recientes y temas recurrentes detectados en su Drive.",
  "brandGuidelines": "Tono de voz, estilo visual/comunicacional, CTAs habituales y reglas o cuidados de marca."
}
Nota: defaultCadence debe ser estrictamente "MENSUAL", "BISEMANAL" o "SEMANAL".`;

  const excerptsBlock =
    params.driveKnowledge.excerpts.length > 0
      ? params.driveKnowledge.excerpts
          .map((e, i) => `[ARCHIVO ${i + 1}: ${e.name}]\n${e.excerpt}`)
          .join("\n\n")
      : "No se encontraron Google Docs/Sheets con texto legible; infiere el máximo contexto útil desde la estructura de carpetas, nombres de archivos y contexto previo.";

  const userPrompt = `Cliente / Marca: ${params.clientName} (Contacto: ${params.contactName})
Contexto previo guardado: ${params.existingContext || "Ninguno"}
Lineamientos previos: ${params.existingGuidelines || "Ninguno"}
Manual de marca detectado en Drive: ${params.driveKnowledge.brandManualUrl || "No detectado"}

SUBCARPETAS EN DRIVE:
${params.driveKnowledge.folderNames.join(", ") || "Ninguna"}

ARCHIVOS RECIENTES EN DRIVE (${params.driveKnowledge.totalFilesScanned} totales):
${params.driveKnowledge.fileNames.join(", ") || "Ninguno"}

CONTENIDO REAL EXTRAÍDO DE DOCUMENTOS / PARRILLAS DEL CLIENTE:
${excerptsBlock}${
    params.websiteContext
      ? `\n\nINFORMACIÓN DEL SITIO WEB OFICIAL DEL CLIENTE:\n${params.websiteContext}`
      : ""
  }`;

  const llm = await callLLM({ systemPrompt, userPrompt });
  const parsed = JSON.parse(extractJsonBlock(llm.text));

  const rawCadence = String(parsed.defaultCadence || "MENSUAL").toUpperCase();
  const defaultCadence: "MENSUAL" | "BISEMANAL" | "SEMANAL" =
    rawCadence === "SEMANAL"
      ? "SEMANAL"
      : rawCadence === "BISEMANAL"
      ? "BISEMANAL"
      : "MENSUAL";

  return {
    industry: String(parsed.industry || ""),
    monthlyPieceCount: Math.max(1, Number(parsed.monthlyPieceCount || 12)),
    defaultCadence,
    pieceMix: String(parsed.pieceMix || ""),
    strategicFocus: String(parsed.strategicFocus || ""),
    brandManualUrl: String(
      params.driveKnowledge.brandManualUrl || parsed.brandManualUrl || ""
    ),
    brandContext: String(parsed.brandContext || ""),
    brandGuidelines: String(parsed.brandGuidelines || ""),
  };
}
